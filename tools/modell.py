"""Baut models/blick.onnx mit blick.bin (Bildmodell, 8 Bit) und models/wissen.json (Wortschatz) neu.

Der Wortschatz muss neu gebaut werden, wenn sich tools/worte.txt oder tools/oberbegriffe.txt ändert. Aufruf:
  pip install torch onnx onnxruntime numpy pillow sentencepiece
  https://storage.googleapis.com/big_vision/siglip2/siglip2_b32_256.npz und .../big_vision/gemma_tokenizer.model laden
  python tools/modell.py siglip2_b32_256.npz gemma_tokenizer.model          nur der Wortschatz
  python tools/modell.py siglip2_b32_256.npz --bild ordner/mit/fotos        nur das Bildmodell (40 beliebige Fotos zum Einmessen)
"""
import base64, json, pathlib, sys, tempfile
import numpy as np, torch, torch.nn.functional as F
torch.set_grad_enabled(False)
HIER = pathlib.Path(__file__).parent
ZIEL = HIER.parent / 'models'
GUT = ['a beautiful, well composed photograph', 'an award-winning photo', 'a professional photo with a clear subject', 'a stunning photo shared on instagram', 'an interesting scene worth photographing', 'a scenic view']
SCHLECHT = ['a boring photo of nothing in particular', 'a bad, accidental photo', 'a photo of an empty wall or floor', 'a cluttered, messy snapshot', 'an ugly, poorly composed photo', 'a dull photo without a subject']
W, KOEPFE = 768, 12
fest = lambda a: torch.nn.Parameter(torch.as_tensor(np.array(a)).float().clone(), requires_grad=False)


class Norm(torch.nn.Module):
    def __init__(s, g, n):
        super().__init__(); s.w, s.b = fest(g(n + '/scale')), fest(g(n + '/bias'))

    def forward(s, x): return F.layer_norm(x, (W,), s.w, s.b, 1e-6)


class Linear(torch.nn.Module):
    """vor: Ausgleich vor der Rundung, siehe glaetten()"""
    def __init__(s, g, *namen, ein=W):
        super().__init__(); s.vor = torch.nn.Identity(); s.l = torch.nn.Linear(1, 1)
        s.l.weight = fest(np.concatenate([g(n + '/kernel').reshape(ein, -1) for n in namen], 1).T); s.l.bias = fest(np.concatenate([g(n + '/bias').reshape(-1) for n in namen]))

    def forward(s, x): return s.l(s.vor(x))


class Block(torch.nn.Module):
    def __init__(s, g):
        super().__init__(); a, m = 'MultiHeadDotProductAttention_0/', 'MlpBlock_0/Dense_'
        s.n1, s.n2, s.qkv = Norm(g, 'LayerNorm_0'), Norm(g, 'LayerNorm_1'), Linear(g, a + 'query', a + 'key', a + 'value')
        s.o, s.f, s.c = Linear(g, a + 'out'), Linear(g, m + '0'), Linear(g, m + '1', ein=4 * W)

    def forward(s, x):
        q, k, v = s.qkv(s.n1(x)).reshape(x.shape[0], -1, 3, KOEPFE, 64).permute(2, 0, 3, 1, 4)
        x = x + s.o(((q @ k.transpose(-1, -2) / 8.).softmax(-1) @ v).transpose(1, 2).reshape(x.shape[0], -1, W))
        return x + s.c(F.gelu(s.f(s.n2(x)), approximate='tanh'))


def bloecke(z, p): return torch.nn.ModuleList(Block(lambda n, i=i: z[p + n][i]) for i in range(12))


class Bild(torch.nn.Module):
    """felder: RGB 0..255, Form (1, n, 3072), platz: 0..63 für 8 x 8 Felder, 64..255 für 12 x 16 -> merkmal (1, 768), karte (1, n, 768)"""
    def __init__(s, z):
        super().__init__(); g = lambda n: z['params/img/' + n]; h = lambda n: g('MAPHead_0/' + n); a, m = 'MultiHeadDotProductAttention_0/', 'MlpBlock_0/Dense_'
        k = torch.tensor(g('embedding/kernel')); s.p = torch.nn.Linear(1, 1); s.p.weight = fest((k.reshape(3072, W) / 127.5).T); s.p.bias = fest(torch.tensor(g('embedding/bias')) - k.sum((0, 1, 2)))
        p = torch.tensor(g('pos_embedding')); breit = F.interpolate(p.reshape(1, 8, 8, W).permute(0, 3, 1, 2), (16, 12), mode='bicubic', align_corners=False, antialias=True).flatten(2).transpose(1, 2); s.lagen = fest(torch.cat([p[0], breit[0]]))
        s.b, s.n = bloecke(z, 'params/img/Transformer/encoderblock/'), Norm(g, 'Transformer/encoder_norm')
        frage = Linear(h, a + 'query'); s.frage = fest(frage(torch.tensor(h('probe'))).reshape(1, 1, KOEPFE, 64).transpose(1, 2))
        s.k, s.v, s.o, s.hn, s.f, s.c = Linear(h, a + 'key'), Linear(h, a + 'value'), Linear(h, a + 'out'), Norm(h, 'LayerNorm_0'), Linear(h, m + '0'), Linear(h, m + '1', ein=4 * W)

    def forward(s, x, platz):
        x = s.p(x) + s.lagen[platz.long()]
        for b in s.b: x = b(x)
        x = s.n(x); k, v = (l(x).reshape(1, -1, KOEPFE, 64).transpose(1, 2) for l in (s.k, s.v))
        y = s.o(((s.frage @ k.transpose(-1, -2) / 8.).softmax(-1) @ v).transpose(1, 2).reshape(1, 1, W))
        y = (y + s.c(F.gelu(s.f(s.hn(y)), approximate='tanh')))[:, 0]; return y / y.norm(dim=-1, keepdim=True), x


def felder(bild, b, h):  # Pillow-Bild -> Felder in der Reihenfolge Zeile, Spalte, Farbe
    x = np.asarray(bild.convert('RGB').resize((b * 32, h * 32), 2)).astype('f4'); return torch.from_numpy(x.reshape(h, 32, b, 32, 3).transpose(0, 2, 1, 3, 4).reshape(1, b * h, 3072))


class Teilen(torch.nn.Module):
    def __init__(s, v): super().__init__(); s.r = fest(1 / v)
    def forward(s, x): return x * s.r


def glaetten(m, proben, staerke=.5):
    """Einzelne Kanäle haben riesige Werte, gerundet bliebe vom Rest nichts übrig. Darum wandert ein Teil davon in die Gewichte (SmoothQuant)."""
    L = [l for b in m.b for l in (b.qkv, b.o, b.f, b.c)] + [m.k, m.v, m.o, m.f, m.c]; gross = {l: torch.zeros(l.l.weight.shape[1]) for l in L}
    H = [l.register_forward_hook(lambda l, e, a: gross.__setitem__(l, torch.maximum(gross[l], e[0].abs().reshape(-1, e[0].shape[-1]).amax(0)))) for l in L]
    for p in proben: m(*p)
    for h in H: h.remove()
    for l in L:
        s = gross[l].clamp(min=1e-4) ** staerke / l.l.weight.abs().amax(0).clamp(min=1e-4) ** (1 - staerke); s = s / s.log().mean().exp(); l.l.weight.data *= s; l.vor = Teilen(s)
    for n, l in [(b.n1, b.qkv) for b in m.b] + [(b.n2, b.f) for b in m.b] + [(m.hn, m.f)]:  # hinter einer Normierung steckt der Ausgleich gleich in ihr
        n.w.data *= l.vor.r; n.b.data *= l.vor.r; l.vor = torch.nn.Identity()


def modell(z, ordner):
    import onnx, onnxruntime as ort
    from PIL import Image
    from onnx import helper, numpy_helper as nh
    from onnxruntime.quantization import QuantType, quantize_dynamic
    F_ = [Image.open(f) for f in sorted(pathlib.Path(ordner).glob('*.jp*g'))[:40]]; klein, breit = torch.arange(64, dtype=torch.int32), torch.arange(64, 256, dtype=torch.int32); m = Bild(z).eval(); vorher = [m(felder(f, 8, 8), klein)[0] for f in F_[:12]]
    glaetten(m, [(felder(f, 8, 8), klein) for f in F_] + [(felder(f, 12, 16), breit) for f in F_[:12]]); t = pathlib.Path(tempfile.mkdtemp())
    torch.onnx.export(m, (felder(F_[0], 8, 8), klein), str(t / 'a.onnx'), input_names=['felder', 'platz'], output_names=['merkmal', 'karte'], dynamic_axes={'felder': {1: 'n'}, 'platz': {0: 'n'}, 'karte': {1: 'n'}}, opset_version=17, dynamo=False)
    o = ort.SessionOptions(); o.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_BASIC; o.optimized_model_filepath = str(t / 'b.onnx'); ort.InferenceSession(str(t / 'a.onnx'), o, providers=['CPUExecutionProvider'])
    erste = next(n.name for n in onnx.load(str(t / 'b.onnx')).graph.node if n.op_type == 'MatMul')
    quantize_dynamic(t / 'b.onnx', t / 'c.onnx', weight_type=QuantType.QInt8, per_channel=True, op_types_to_quantize=['MatMul', 'Gemm'], nodes_to_exclude=[erste])
    # Erste Schicht: nur die Gewichte in 8 Bit, gerechnet wird genau. Sonst leidet die Trefferquote.
    M = onnx.load(str(t / 'c.onnx')); g = M.graph; n = next(x for x in g.node if x.name == erste); w = n.input[1]; i = next(x for x in g.initializer if x.name == w); a = nh.to_array(i); s = (np.abs(a).max(0) / 127).astype('f4')
    g.initializer.remove(i); g.initializer.extend([nh.from_array(np.round(a / s).astype('i1'), w + '_q'), nh.from_array(s, w + '_s'), nh.from_array(np.zeros(len(s), 'i1'), w + '_z')])
    g.node.insert(list(g.node).index(n), helper.make_node('DequantizeLinear', [w + '_q', w + '_s', w + '_z'], [w], axis=1)); onnx.checker.check_model(M)
    # Die Werte kommen in eine eigene Datei, das spart beim Laden auf dem Handy rund 100 MB Arbeitsspeicher
    (ZIEL / 'blick.bin').unlink(missing_ok=True); onnx.save(M, str(ZIEL / 'blick.onnx'), save_as_external_data=True, all_tensors_to_one_file=True, location='blick.bin', size_threshold=1024); (ZIEL / 'blick.bin').chmod(0o644)
    S = ort.InferenceSession(str(ZIEL / 'blick.onnx')); u = [float((torch.from_numpy(S.run(['merkmal'], {'felder': felder(f, 8, 8).numpy(), 'platz': klein.numpy()})[0]) * v).sum()) for f, v in zip(F_, vorher)]
    print('blick.bin', round((ZIEL / 'blick.bin').stat().st_size / 1e6, 1), 'MB, Übereinstimmung mit dem Original', round(float(np.mean(u)), 3), 'mindestens', round(min(u), 3))


def worte(z, tokenizer):
    import sentencepiece
    sp = sentencepiece.SentencePieceProcessor(tokenizer); g = lambda n: z['params/txt/' + n]; tok, pos, B, ende = torch.tensor(g('Embed_0/embedding')), torch.tensor(g('pos_embedding')), bloecke(z, 'params/txt/Encoder_0/encoderblock/'), Norm(g, 'Encoder_0/encoder_norm'); kopf = Linear(g, 'head')
    def text(L):
        o = []
        for i in range(0, len(L), 64):
            T = torch.zeros(len(L[i:i + 64]), 64, dtype=torch.long)
            for j, s in enumerate(L[i:i + 64]): u = sp.encode(s.lower())[:63] + [1]; T[j, :len(u)] = torch.tensor(u)
            x = tok[T] + pos
            for b in B: x = b(x)
            o.append(F.normalize(kopf(ende(x)[:, -1]), dim=-1))
        return torch.cat(o)
    zeilen, rubrik = [], ''
    for l in (HIER / 'worte.txt').read_text('utf8').splitlines():
        if l.startswith('#'): rubrik = l[1:].strip()
        elif l.strip(): zeilen.append((rubrik, *(l.split('|') + ['0'])[:5]))
    saetze = [[f'a photo of {e.strip()}.' for e in l[4].split(';')] for l in zeilen]; e = text([s for L in saetze for s in L] + GUT + SCHLECHT); v, k = [], 0
    for L in saetze: v.append(F.normalize(e[k:k + len(L)].mean(0), dim=0)); k += len(L)
    guete = e[k:k + len(GUT)].mean(0) - e[k + len(GUT):].mean(0); m = torch.stack(v + [guete]).numpy(); s = np.abs(m).max(1, keepdims=True) / 127; q = np.round(m / s).astype('i1')
    namen, rubriken = [l[2] for l in zeilen], list(dict.fromkeys(l[0] for l in zeilen)); ober = {x: a for l in (HIER / 'oberbegriffe.txt').read_text('utf8').splitlines() if l and l[0] != '#' for a, b in [l.split(': ')] for x in b.split(', ')}
    liste = [{'g': l[1], 'n': l[2], **({'a': l[3]} if l[3] else {}), 'r': rubriken.index(l[0]), 'w': float(l[5]), **({'o': namen.index(ober[l[2]])} if l[2] in ober else {})} for l in zeilen]
    (ZIEL / 'wissen.json').write_text(json.dumps({'rubriken': rubriken, 'worte': liste, 'skala': [round(float(x), 8) for x in s[:, 0]], 'base64': base64.b64encode(q.tobytes()).decode()}, ensure_ascii=False, separators=(',', ':')), 'utf8'); print(len(liste), 'Worte')


if __name__ == '__main__':
    z = np.load(sys.argv[1]); z = {k: z[k] for k in z.files if k.startswith('params/' + ('img' if sys.argv[2] == '--bild' else 'txt'))}
    modell(z, sys.argv[3]) if sys.argv[2] == '--bild' else worte(z, sys.argv[2])
