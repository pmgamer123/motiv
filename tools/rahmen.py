"""Trainiert den Rahmenfinder models/rahmen.onnx: Er sieht die Karte des Bildmodells (12 x 16 Felder) und sagt je Feld, ob dort ein Motiv ist und wo seine vier Kanten liegen.

Gelernt wird mit rund 14000 Fotos aus dem Prüfsatz von Open Images V5, auf denen Menschen Rahmen gezogen haben. Aufruf, in einem leeren Ordner:
  pip install torch onnx onnxruntime numpy pillow
  https://storage.googleapis.com/openimages/v5/validation-annotations-bbox.csv und .../v5/class-descriptions-boxable.csv laden
  python .../tools/rahmen.py laden        Fotos holen, im Format des Suchers zuschneiden (etwa 5 Minuten)
  python .../tools/rahmen.py merkmale     mit models/blick.onnx ansehen (etwa 20 Minuten)
  python .../tools/rahmen.py lernen       trainieren und umwandeln (etwa 25 Minuten)
"""
import collections, concurrent.futures as cf, csv, io, json, os, pathlib, random, sys, urllib.request
import numpy as np
MODELLE = pathlib.Path(__file__).parent.parent / 'models'
# Teile von etwas anderem. Ein Foto zeigt das Auto, nicht das Rad.
TEIL = {'Clothing', 'Footwear', 'Wheel', 'Tire', 'Bicycle wheel', 'Window', 'Door', 'Door handle', 'Land vehicle', 'Vehicle', 'Sports uniform', 'Vehicle registration plate', 'Wall', 'Plant', 'Street light', 'Jeans', 'Suit', 'Tie', 'Shirt', 'Dress', 'Trousers', 'Shorts', 'Jacket', 'Coat', 'Swimwear', 'Sports equipment', 'Furniture', 'Glasses', 'Sunglasses', 'Goggles', 'Hat', 'Helmet', 'Bicycle helmet', 'Football helmet', 'Fashion accessory', 'High heels', 'Boot', 'Sandal', 'Glove', 'Belt', 'Scarf', 'Miniskirt', 'Skirt', 'Sock', 'Earrings', 'Necklace', 'Handle', 'Picture frame', 'Shelf', 'Drawer', 'Cabinetry', 'Countertop', 'Desk', 'Table', 'Chair', 'Building'}
GROSS = {'Building', 'Glasses', 'Sunglasses', 'Hat', 'Chair', 'Table', 'High heels', 'Boot', 'Sandal', 'Picture frame', 'Helmet', 'Street light', 'Plant', 'Land vehicle', 'Vehicle', 'Footwear'}  # zählen, wenn sie groß im Bild sind
HINTEN = {'Tree', 'Building', 'House', 'Table', 'Furniture', 'Window', 'Stairs', 'Office building', 'Swimming pool'}  # groß im Bild meist nur Hintergrund
teil = lambda n: n in TEIL or (n.startswith('Human ') and n != 'Human body')
gut = lambda b: (not teil(b[0]) and .02 < (b[3] - b[1]) * (b[4] - b[2]) < .92) or (b[0] in GROSS and .12 < (b[3] - b[1]) * (b[4] - b[2]) < .92)


def laden():
    from PIL import Image
    os.makedirs('fotos', exist_ok=True); name = {r[0]: r[1] for r in csv.reader(open('class-descriptions-boxable.csv'))}; B = collections.defaultdict(list)
    for r in csv.DictReader(open('validation-annotations-bbox.csv')):
        if r['IsInside'] != '1': B[r['ImageID']].append((name[r['LabelName']], *(float(r[k]) for k in ('XMin', 'YMin', 'XMax', 'YMax')), int(r['IsGroupOf'])))
    random.seed(1); I = [i for i, L in B.items() if any(map(gut, L))]; random.shuffle(I); wenig = lambda i: sum(map(gut, B[i])) <= 4
    # Die eine Hälfte um das größte Motiv herum, die andere weit weg und um ein beliebiges. So lernt er große und kleine.
    nah = [i for i in I if wenig(i)][:5600] + [i for i in I if not wenig(i)][:1400]; gross = lambda i: max((b[3] - b[1]) * (b[4] - b[2]) for b in B[i] if gut(b)); weit = {i for i in set(I) - set(nah) if gross(i) < .4}; I = nah + sorted(weit); R = random.Random(2); Q = {i: [R.random() for _ in range(4)] for i in I}
    def hol(i):
        try:
            im = Image.open(io.BytesIO(urllib.request.urlopen(f'https://open-images-dataset.s3.amazonaws.com/validation/{i}.jpg', timeout=25).read())).convert('RGB')
            W, H = im.size; a, b, c, f = Q[i]; w = min(W, H * .75) * (1 if a < (.85 if i in weit else .6) else .7 + .3 * b); h = w / .75; L = list(filter(gut, B[i])); g = L[int(a * 997) % len(L)] if i in weit else max(L, key=lambda x: (x[3] - x[1]) * (x[4] - x[2]))
            x0 = min(max(0, (g[1] + g[3]) / 2 * W + (c - .5) * w * .5 - w / 2), W - w); y0 = min(max(0, (g[2] + g[4]) / 2 * H + (b - .5) * h * .3 - h / 2), H - h); o = []
            for x in B[i]:
                v = [(x[1] * W - x0) / w, (x[2] * H - y0) / h, (x[3] * W - x0) / w, (x[4] * H - y0) / h]; q = [min(1, max(0, t)) for t in v]; A = (q[2] - q[0]) * (q[3] - q[1])
                if A <= .008: continue
                if f < .5: q[0], q[2] = 1 - q[2], 1 - q[0]
                o.append([x[0], *q, A / ((v[2] - v[0]) * (v[3] - v[1]) + 1e-9), int(not teil(x[0]) or (x[0] in GROSS and A > .12)), x[5]])
            im = im.crop((int(x0), int(y0), int(x0 + w), int(y0 + h))).resize((384, 512), Image.LANCZOS); (im.transpose(Image.FLIP_LEFT_RIGHT) if f < .5 else im).save(f'fotos/{i}.jpg', quality=93); return i, o
        except Exception: return i, None
    with cf.ThreadPoolExecutor(16) as e: O = {i: o for i, o in e.map(hol, I) if o}
    json.dump(O, open('rahmen.json', 'w')); print(len(O), 'Fotos')


def merkmale():
    import onnxruntime as ort
    from PIL import Image
    L = sorted(json.load(open('rahmen.json'))); S = ort.InferenceSession(str(MODELLE / 'blick.onnx'), providers=['CPUExecutionProvider']); M = np.lib.format.open_memmap('karten.npy', mode='w+', dtype='f2', shape=(len(L), 192, 768))
    for k, i in enumerate(L):
        x = np.asarray(Image.open(f'fotos/{i}.jpg')).astype('f4').reshape(16, 32, 12, 32, 3).transpose(0, 2, 1, 3, 4).reshape(1, 192, 3072); M[k] = S.run(['karte'], {'felder': x, 'platz': np.arange(64, 256, dtype='i4')})[0][0]


def lernen(d=128, n=2, runden=15):
    import onnxruntime as ort, torch, torch.nn.functional as F
    B, H = 12, 16; C = torch.stack([((torch.arange(B) + .5) / B).repeat(H), ((torch.arange(H) + .5) / H).repeat_interleave(B)], 1)
    class Schicht(torch.nn.Module):
        def __init__(s): super().__init__(); s.n1, s.n2, s.qkv, s.o, s.f, s.c = torch.nn.LayerNorm(d), torch.nn.LayerNorm(d), torch.nn.Linear(d, 3 * d), torch.nn.Linear(d, d), torch.nn.Linear(d, 2 * d), torch.nn.Linear(2 * d, d)
        def forward(s, x):
            q, k, v = s.qkv(s.n1(x)).reshape(-1, B * H, 3, d // 32, 32).permute(2, 0, 3, 1, 4)
            x = x + s.o(((q @ k.transpose(-1, -2) / 32 ** .5).softmax(-1) @ v).transpose(1, 2).reshape(-1, B * H, d)); return x + s.c(F.gelu(s.f(s.n2(x))))
    class Kopf(torch.nn.Module):
        def __init__(s): super().__init__(); s.nx, s.weg, s.i, s.pos, s.b, s.n, s.o = torch.nn.LayerNorm(768), torch.nn.Dropout(.2), torch.nn.Linear(768, d), torch.nn.Parameter(torch.randn(1, B * H, d) * .02), torch.nn.ModuleList(Schicht() for _ in range(n)), torch.nn.LayerNorm(d), torch.nn.Linear(d, 5)
        def forward(s, x):
            x = s.i(s.weg(s.nx(x))) + s.pos
            for b in s.b: x = b(x)
            y = s.o(s.n(x)); e = torch.sigmoid(y[..., 1:]); return y[..., 0], torch.cat([C - e[..., :2], C + e[..., 2:]], -1)
    class Fertig(torch.nn.Module):
        def __init__(s, k): super().__init__(); s.k = k
        def forward(s, x): t, r = s.k(x); return torch.sigmoid(t[0]), r[0]
    def treffer(a, b):  # Überdeckung und Überdeckung mit Strafe für Abstand (GIoU)
        i = (torch.minimum(a[:, 2:], b[:, 2:]) - torch.maximum(a[:, :2], b[:, :2])).clamp(min=0).prod(-1); u = (a[:, 2:] - a[:, :2]).prod(-1) + (b[:, 2:] - b[:, :2]).prod(-1) - i + 1e-6
        e = (torch.maximum(a[:, 2:], b[:, 2:]) - torch.minimum(a[:, :2], b[:, :2])).prod(-1) + 1e-6; return i / u, i / u - (e - u) / e
    def ziel(o):  # je Feld: 1 Motiv, 0 nichts, -1 egal
        A = lambda b: (b[3] - b[1]) * (b[4] - b[2]); drin = lambda b: (C[:, 0] > b[1]) & (C[:, 0] < b[3]) & (C[:, 1] > b[2]) & (C[:, 1] < b[4]); k, R = torch.zeros(B * H), torch.zeros(B * H, 4)
        # Wiese, Waldrand und Menschenmenge sind nur dann das Motiv, wenn sonst nichts da ist
        natur = lambda b: b[0] == 'Plant' or b[0] in HINTEN; L = [b for b in o if b[6] and b[5] > .3]; hinten = [b for b in L if b[0] == 'Plant' or b[7] or (b[0] in HINTEN and A(b) > .6)]
        vorn = [b for b in L if b not in hinten] or [b for b in hinten if not natur(b)] or [b for b in hinten if b[0] != 'Plant'] or hinten
        for b in o:
            if not (b in hinten and b not in vorn and natur(b)) and (b[6] or A(b) > .03): k[drin(b)] = -1
        for b in sorted(vorn, key=lambda b: -A(b)):
            m = ((C[:, 0] - (b[1] + b[3]) / 2).abs() < max((b[3] - b[1]) * .3, .5 / B)) & ((C[:, 1] - (b[2] + b[4]) / 2).abs() < max((b[4] - b[2]) * .3, .5 / H)); k[m] = 1; R[m] = torch.tensor(b[1:5], dtype=torch.float32)
        return k, R
    J = json.load(open('rahmen.json')); X = np.load('karten.npy', mmap_mode='r'); K, R = map(torch.stack, zip(*(ziel(J[i]) for i in sorted(J)))); torch.manual_seed(0); m = Kopf(); N, bs = len(K), 64
    opt = torch.optim.AdamW(m.parameters(), 2e-3, weight_decay=.05); plan = torch.optim.lr_scheduler.OneCycleLR(opt, 2e-3, N // bs * runden, pct_start=.1)
    for r in range(runden):
        P, summe = torch.randperm(N), 0.
        for a in range(0, N - bs + 1, bs):
            q = P[a:a + bs].sort().values; s, b = m(torch.from_numpy(X[q.numpy()].astype('f4'))); p = K[q] == 1; v, g = treffer(b[p], R[q][p]); y = torch.zeros_like(s); y[p] = v.detach(); w = torch.where(p, y, torch.sigmoid(s.detach()) ** 2 * .75); w[K[q] == -1] = 0; t = y.sum().clamp(min=1)
            l = (F.binary_cross_entropy_with_logits(s, y, reduction='none') * w).sum() / t + ((1 - g) * y[p]).sum() / t * 2; opt.zero_grad(); l.backward(); torch.nn.utils.clip_grad_norm_(m.parameters(), 1.); opt.step(); plan.step(); summe += float(l.detach())
        print(r + 1, round(summe / (N // bs), 3), flush=True)
    torch.onnx.export(Fertig(m.eval()), torch.zeros(1, B * H, 768), 'kopf.onnx', input_names=['karte'], output_names=['treffer', 'rahmen'], opset_version=17, dynamo=False)
    o = ort.SessionOptions(); o.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_BASIC; o.optimized_model_filepath = str(MODELLE / 'rahmen.onnx'); ort.InferenceSession('kopf.onnx', o, providers=['CPUExecutionProvider'])


if __name__ == '__main__': {'laden': laden, 'merkmale': merkmale, 'lernen': lernen}[sys.argv[1]]()
