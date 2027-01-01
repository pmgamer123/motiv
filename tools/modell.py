"""Baut models/auge.onnx (Bildmodell, 8 Bit) und models/worte.json (Wortschatz) neu.

Nur nötig, wenn sich tools/worte.txt ändert. Aufruf:
  pip install torch onnx onnxruntime numpy ftfy regex
  git clone https://github.com/microsoft/Cream
  Gewichte TinyCLIP-auto-ViT-45M-32-Text-18M-LAIONYFCC400M.pt von github.com/wkcn/TinyCLIP-model-zoo laden
  python tools/modell.py Cream/TinyCLIP gewichte.pt [--nur-worte]
"""
import base64, importlib.util, json, pathlib, sys
import numpy as np, torch, torch.nn.functional as F

HIER = pathlib.Path(__file__).parent
ZIEL = HIER.parent / 'models'
GUT = ['a beautiful, well composed photograph', 'an award-winning photo', 'a professional photo with a clear subject', 'a stunning photo shared on instagram', 'an interesting scene worth photographing', 'a scenic view']
SCHLECHT = ['a boring photo of nothing in particular', 'a bad, accidental photo', 'a photo of an empty wall or floor', 'a cluttered, messy snapshot', 'an ugly, poorly composed photo', 'a dull photo without a subject']
SATZ = ['{}', 'a photo of {}', 'a snapshot of {}', 'a phone photo showing {}']


def lin(sd, n):
    m = torch.nn.Linear(1, 1, bias=n + '.bias' in sd)
    m.weight = torch.nn.Parameter(sd[n + '.weight'].float(), requires_grad=False)
    if m.bias is not None: m.bias = torch.nn.Parameter(sd[n + '.bias'].float(), requires_grad=False)
    return m


class Norm(torch.nn.Module):
    def __init__(s, sd, n):
        super().__init__()
        s.w, s.b = (torch.nn.Parameter(sd[n + k].float(), requires_grad=False) for k in ('.weight', '.bias'))

    def forward(s, x): return F.layer_norm(x, (s.w.shape[0],), s.w, s.b)


class Block(torch.nn.Module):
    # Das gekürzte Modell hat Blöcke, denen Attention oder MLP fehlt
    def __init__(s, sd, p):
        super().__init__()
        s.att, s.mlp = p + 'attn.in_proj_weight' in sd, p + 'mlp.c_fc.weight' in sd
        if s.att:
            s.n1, s.out = Norm(sd, p + 'ln_1'), lin(sd, p + 'attn.out_proj')
            s.qkv = lin({'x.weight': sd[p + 'attn.in_proj_weight'], 'x.bias': sd[p + 'attn.in_proj_bias']}, 'x')
            s.d = s.out.weight.shape[1]
        if s.mlp: s.n2, s.fc, s.proj = Norm(sd, p + 'ln_2'), lin(sd, p + 'mlp.c_fc'), lin(sd, p + 'mlp.c_proj')

    def forward(s, x, mask=None):
        if s.att:
            b, n = x.shape[:2]
            q, k, v = s.qkv(s.n1(x)).reshape(b, n, 3, s.d // 64, 64).permute(2, 0, 3, 1, 4)
            a = (q @ k.transpose(-1, -2)) / 8.
            x = x + s.out(((a if mask is None else a + mask).softmax(-1) @ v).transpose(1, 2).reshape(b, n, s.d))
        return x + s.proj(F.gelu(s.fc(s.n2(x)))) if s.mlp else x


def blocks(sd):
    return torch.nn.ModuleList(Block(sd, f'transformer.resblocks.{i}.') for i in sorted({int(k.split('.')[2]) for k in sd if k.startswith('transformer.resblocks')}))


class Bild(torch.nn.Module):
    """RGB 0..255, Form (1, 3, 224, 224) -> 512 Merkmale, Länge 1"""
    def __init__(s, sd):
        super().__init__()
        s.w = sd['class_embedding'].shape[0]
        s.cls, s.pos, s.out = (torch.nn.Parameter(sd[k].float(), requires_grad=False) for k in ('class_embedding', 'positional_embedding', 'proj'))
        s.patch = lin({'x.weight': sd['conv1.weight'].reshape(s.w, 3072)}, 'x')
        s.pre, s.post, s.blocks = Norm(sd, 'ln_pre'), Norm(sd, 'ln_post'), blocks(sd)
        s.register_buffer('m', torch.tensor([122.7709, 116.7460, 104.0937]).view(3, 1, 1))
        s.register_buffer('d', torch.tensor([68.5005, 66.6322, 70.3231]).view(3, 1, 1))

    def forward(s, x):
        x = ((x - s.m) / s.d).reshape(1, 3, 7, 32, 7, 32).permute(0, 2, 4, 1, 3, 5).reshape(1, 49, 3072)
        x = s.pre(torch.cat([s.cls.view(1, 1, -1), s.patch(x)], 1) + s.pos)
        for b in s.blocks: x = b(x)
        x = s.post(x[:, 0]) @ s.out
        return x / x.norm(dim=-1, keepdim=True)


class Text(torch.nn.Module):
    def __init__(s, sd):
        super().__init__()
        s.tok, s.pos, s.out = (sd[k].float() for k in ('token_embedding.weight', 'positional_embedding', 'text_projection'))
        s.end, s.blocks, s.mask = Norm(sd, 'ln_final'), blocks(sd), torch.full((77, 77), float('-inf')).triu(1)

    def forward(s, t):
        x = s.tok[t] + s.pos
        for b in s.blocks: x = b(x, s.mask)
        x = s.end(x)[torch.arange(len(t)), t.argmax(-1)] @ s.out
        return x / x.norm(dim=-1, keepdim=True)


def worte(text, tokenize):
    zeilen, rubrik = [], ''
    for z in (HIER / 'worte.txt').read_text('utf8').splitlines():
        if z.startswith('#'): rubrik = z[1:].strip()
        elif z.strip(): zeilen.append((rubrik, *(z.split('|') + ['0'])[:5]))
    gruppen = [[s.format(e.strip()) for e in z[4].split(';') for s in SATZ] for z in zeilen] + [[a] for a in GUT + SCHLECHT]
    alle = [s for g in gruppen for s in g]
    with torch.no_grad(): e = torch.cat([text(tokenize(alle[i:i + 64])) for i in range(0, len(alle), 64)])
    v, k = [], 0
    for g in gruppen:
        m = e[k:k + len(g)].mean(0); v.append(m / m.norm()); k += len(g)
    v = torch.stack(v).numpy(); n = len(zeilen)
    guete = v[n:n + len(GUT)].mean(0) - v[n + len(GUT):].mean(0)
    m = np.concatenate([v[:n], guete[None]]); s = np.abs(m).max(1, keepdims=True) / 127
    q = np.round(m / s).astype('i1')
    rubriken = list(dict.fromkeys(z[0] for z in zeilen))
    liste = [{'g': z[1], 'n': z[2], **({'a': z[3]} if z[3] else {}), 'r': rubriken.index(z[0]), 'w': float(z[5])} for z in zeilen]
    (ZIEL / 'worte.json').write_text(json.dumps({'rubriken': rubriken, 'worte': liste, 'skala': [round(float(x), 7) for x in s[:, 0]], 'base64': base64.b64encode(q.tobytes()).decode()}, ensure_ascii=False, separators=(',', ':')), 'utf8')
    print(n, 'Worte, kleinste Übereinstimmung nach dem Runden', float(((q * s * m).sum(1) / np.linalg.norm(q * s, axis=1) / np.linalg.norm(m, axis=1)).min()))


def modell(bild):
    import onnx, onnxruntime as ort, tempfile
    from onnx import helper, numpy_helper as nh
    from onnxruntime.quantization import QuantType, quantize_dynamic
    t = pathlib.Path(tempfile.mkdtemp())
    torch.onnx.export(bild, torch.rand(1, 3, 224, 224) * 255, str(t / 'a.onnx'), input_names=['bild'], output_names=['merkmal'], opset_version=17, dynamo=False)
    o = ort.SessionOptions(); o.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_BASIC; o.optimized_model_filepath = str(t / 'b.onnx')
    ort.InferenceSession(str(t / 'a.onnx'), o, providers=['CPUExecutionProvider'])
    erste = next(n.name for n in onnx.load(str(t / 'b.onnx')).graph.node if n.op_type == 'MatMul')
    quantize_dynamic(t / 'b.onnx', t / 'c.onnx', weight_type=QuantType.QInt8, per_channel=True, op_types_to_quantize=['MatMul', 'Gemm'], nodes_to_exclude=[erste])
    # Erste Schicht: nur die Gewichte in 8 Bit, gerechnet wird genau. Sonst leidet die Trefferquote.
    m = onnx.load(str(t / 'c.onnx')); g = m.graph; n = next(x for x in g.node if x.name == erste); w = n.input[1]
    i = next(x for x in g.initializer if x.name == w); a = nh.to_array(i); s = (np.abs(a).max(0) / 127).astype('f4')
    g.initializer.remove(i)
    g.initializer.extend([nh.from_array(np.round(a / s).astype('i1'), w + '_q'), nh.from_array(s, w + '_s'), nh.from_array(np.zeros(len(s), 'i1'), w + '_z')])
    g.node.insert(list(g.node).index(n), helper.make_node('DequantizeLinear', [w + '_q', w + '_s', w + '_z'], [w], axis=1))
    onnx.checker.check_model(m); onnx.save(m, str(ZIEL / 'auge.onnx'))
    print('auge.onnx', round((ZIEL / 'auge.onnx').stat().st_size / 1e6, 1), 'MB')


if __name__ == '__main__':
    cream, gewichte = sys.argv[1:3]
    spec = importlib.util.spec_from_file_location('tokenizer', f'{cream}/src/open_clip/tokenizer.py'); tk = importlib.util.module_from_spec(spec); spec.loader.exec_module(tk)
    sd = torch.load(gewichte, map_location='cpu', weights_only=True)['state_dict']
    teil = lambda a: {k.split(a, 1)[1]: v for k, v in sd.items() if a in k}
    worte(Text(teil('text_encoder_without_ddp.')).eval(), tk.tokenize)
    if '--nur-worte' not in sys.argv: modell(Bild(teil('visual.')).eval())
