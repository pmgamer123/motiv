// Sehen: Modelle laden (laufen komplett im Browser) und das Kamerabild analysieren.
const DE = { person: 'Person', bicycle: 'Fahrrad', car: 'Auto', motorcycle: 'Motorrad', airplane: 'Flugzeug', bus: 'Bus', train: 'Zug', truck: 'Laster', boat: 'Boot', 'traffic light': 'Ampel', 'fire hydrant': 'Hydrant', 'stop sign': 'Stoppschild', bench: 'Bank', bird: 'Vogel', cat: 'Katze', dog: 'Hund', horse: 'Pferd', sheep: 'Schaf', cow: 'Kuh', elephant: 'Elefant', bear: 'Bär', zebra: 'Zebra', giraffe: 'Giraffe', backpack: 'Rucksack', umbrella: 'Schirm', handbag: 'Tasche', tie: 'Krawatte', suitcase: 'Koffer', frisbee: 'Frisbee', skis: 'Ski', snowboard: 'Snowboard', 'sports ball': 'Ball', kite: 'Drachen', skateboard: 'Skateboard', surfboard: 'Surfbrett', bottle: 'Flasche', 'wine glass': 'Weinglas', cup: 'Tasse', fork: 'Gabel', knife: 'Messer', spoon: 'Löffel', bowl: 'Schale', banana: 'Banane', apple: 'Apfel', sandwich: 'Sandwich', orange: 'Orange', broccoli: 'Brokkoli', carrot: 'Karotte', 'hot dog': 'Hotdog', pizza: 'Pizza', donut: 'Donut', cake: 'Kuchen', chair: 'Stuhl', couch: 'Sofa', 'potted plant': 'Pflanze', bed: 'Bett', 'dining table': 'Tisch', toilet: 'Toilette', tv: 'Bildschirm', laptop: 'Laptop', mouse: 'Maus', remote: 'Fernbedienung', keyboard: 'Tastatur', 'cell phone': 'Handy', microwave: 'Mikrowelle', oven: 'Ofen', sink: 'Waschbecken', refrigerator: 'Kühlschrank', book: 'Buch', clock: 'Uhr', vase: 'Vase', scissors: 'Schere', 'teddy bear': 'Teddy', 'hair drier': 'Föhn', toothbrush: 'Zahnbürste' };
const DULL = new Set(['dining table', 'chair', 'tv', 'bed', 'couch', 'sink', 'toilet', 'spoon', 'fork', 'knife']); // eher Umgebung als Motiv

const url = p => new URL(p, document.baseURI).href;

async function loadJson(path, onBytes) {
  const r = await fetch(url(path));
  if (!r.ok) throw new Error(path + ' ' + r.status);
  if (!r.body) return r.json();
  const rd = r.body.getReader(), parts = [];
  for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); onBytes?.(value.length); }
  return JSON.parse(await new Blob(parts).text());
}
function unb64(s) {
  if (Uint8Array.fromBase64) return Uint8Array.fromBase64(s);
  const b = atob(s), u = new Uint8Array(b.length);
  for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
  return u;
}
// MediaPipe erwartet mehrere Teilmodelle gebündelt (unkomprimiertes Zip, 4-Byte-Raster)
function bundle(files) {
  const T = new Int32Array(256).map((_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? -306674912 ^ (n >>> 1) : n >>> 1; return n; });
  const crc = u => { let c = -1; for (let i = 0; i < u.length; i++) c = T[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
  const te = new TextEncoder(), chunks = [], dir = []; let off = 0;
  const push = u => { chunks.push(u); off += u.length; };
  for (const f of files) {
    const n = te.encode(f.name), c = crc(f.data), at = off, pad = (4 - (off + 30 + n.length) % 4) % 4;
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint32(14, c, true); h.setUint32(18, f.data.length, true); h.setUint32(22, f.data.length, true); h.setUint16(26, n.length, true); h.setUint16(28, pad, true);
    push(new Uint8Array(h.buffer)); push(n); push(new Uint8Array(pad)); push(f.data);
    const d = new DataView(new ArrayBuffer(46));
    d.setUint32(0, 0x02014b50, true); d.setUint16(4, 20, true); d.setUint16(6, 20, true); d.setUint32(16, c, true); d.setUint32(20, f.data.length, true); d.setUint32(24, f.data.length, true); d.setUint16(28, n.length, true); d.setUint32(42, at, true);
    dir.push(new Uint8Array(d.buffer), n);
  }
  const start = off; dir.forEach(push);
  const e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, off - start, true); e.setUint32(16, start, true);
  push(new Uint8Array(e.buffer));
  const u = new Uint8Array(off); let p = 0; for (const c of chunks) { u.set(c, p); p += c.length; }
  return u;
}

export class Eyes {
  constructor() {
    this.face = this.objects = null; this.failed = {}; this.loading = {}; this.ts = 0;
    this.small = document.createElement('canvas'); this.ctx = this.small.getContext('2d', { willReadFrequently: true });
  }
  async lib() {
    return this._lib ??= import(url('vendor/vision_bundle.mjs')).then(m => ({
      m, files: { wasmLoaderPath: url('vendor/vision_wasm_internal.js'), wasmBinaryPath: url('vendor/vision_wasm_internal.wasm') },
    }));
  }
  // what: 'face' | 'objects'
  load(what, onBytes) {
    return this.loading[what] ??= (async () => {
      const spec = {
        face: ['models/face.json', 'FaceLandmarker', { numFaces: 4, outputFaceBlendshapes: true, minFaceDetectionConfidence: 0.5 }],
        objects: ['models/objects.json', 'ObjectDetector', { scoreThreshold: 0.35, maxResults: 8 }],
      }[what];
      const [{ m, files }, j] = await Promise.all([this.lib(), loadJson(spec[0], onBytes)]);
      const parts = j.files.map(f => ({ name: f.name, data: unb64(f.base64) }));
      const buf = parts.length === 1 ? parts[0].data : bundle(parts);
      const make = () => m[spec[1]].createFromOptions(files, { baseOptions: { modelAssetBuffer: buf, delegate: 'CPU' }, runningMode: 'VIDEO', ...spec[2] });
      // nacheinander starten, damit das Handy nicht ins Stocken kommt
      this._q = (this._q || Promise.resolve()).catch(() => { }).then(make);
      this[what] = await this._q;
      return true;
    })().catch(e => { console.warn('Modell ' + what, e); this.failed[what] = true; return false; });
  }
  stamp() { return this.ts = Math.max(this.ts + 1, performance.now()); }

  grab(src, sw, sh, W = 320) {
    const H = Math.round(W * sh / sw); const c = this.small;
    if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
    this.ctx.drawImage(src, 0, 0, W, H); return c;
  }
  // Grauwerte, Schärfe, Helligkeit, Ruhe
  stats(prev, dt = 120) {
    const { width: W, height: H } = this.small, d = this.ctx.getImageData(0, 0, W, H).data;
    const step = 4, w = W / step | 0, h = H / step | 0, g = new Float32Array(w * h);
    let sum = 0, clipLo = 0, clipHi = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let v = 0; for (let j = 0; j < step; j++) for (let k = 0, i = ((y * step + j) * W + x * step) * 4; k < step; k++, i += 4) v += d[i] * .299 + d[i + 1] * .587 + d[i + 2] * .114;
      v /= 255 * step * step;
      g[y * w + x] = v; sum += v; if (v < .04) clipLo++; if (v > .97) clipHi++;
    }
    let lap = 0, n = 0;
    for (let y = 2; y < H - 2; y += 2) for (let x = 2; x < W - 2; x += 2) {
      const i = (y * W + x) * 4 + 1, l = 4 * d[i] - d[i - 4] - d[i + 4] - d[i - W * 4] - d[i + W * 4]; lap += l * l; n++;
    }
    let diff = 0;
    if (prev && prev.g.length === g.length) { for (let i = 0; i < g.length; i++) diff += Math.abs(g[i] - prev.g[i]); diff /= g.length; } else diff = .05;
    return { g, w, h, rgba: d, W, H, mean: sum / g.length, clipLo: clipLo / g.length, clipHi: clipHi / g.length, sharp: Math.sqrt(lap / n), steady: Math.max(0, 1 - diff * Math.min(1, 120 / dt) / .095) };
  }
  detectFaces() {
    if (!this.face) return null;
    const r = this.face.detectForVideo(this.small, this.stamp());
    return r.faceLandmarks.map((p, i) => {
      let x0 = 1, y0 = 1, x1 = 0, y1 = 0;
      for (const q of p) { x0 = Math.min(x0, q.x); y0 = Math.min(y0, q.y); x1 = Math.max(x1, q.x); y1 = Math.max(y1, q.y); }
      const bs = Object.fromEntries((r.faceBlendshapes[i]?.categories || []).map(c => [c.categoryName, c.score]));
      const mid = (p[234].x + p[454].x) / 2, half = Math.abs(p[454].x - p[234].x) / 2 || 1;
      const hh = y1 - y0; y0 -= hh * .18; // Haaransatz dazunehmen
      return { box: { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }, eye: { x: (p[33].x + p[263].x) / 2, y: (p[33].y + p[263].y) / 2 }, yaw: (p[1].x - mid) / half, blink: ((bs.eyeBlinkLeft || 0) + (bs.eyeBlinkRight || 0)) / 2, smile: ((bs.mouthSmileLeft || 0) + (bs.mouthSmileRight || 0)) / 2 };
    });
  }
  detectObjects() {
    if (!this.objects) return null;
    const { width: W, height: H } = this.small;
    return this.objects.detectForVideo(this.small, this.stamp()).detections.map(d => {
      const b = d.boundingBox, c = d.categories[0], x = Math.max(0, b.originX / W), y = Math.max(0, b.originY / H);
      return { name: c.categoryName, label: DE[c.categoryName] || 'Motiv', person: c.categoryName === 'person', score: c.score, dull: DULL.has(c.categoryName), box: { x, y, w: Math.min(1, (b.originX + b.width) / W) - x, h: Math.min(1, (b.originY + b.height) / H) - y } };
    });
  }
}

// Welche Bildteile ziehen den Blick an? Farb- und Helligkeitskontrast gegen die Umgebung.
export function saliency(st) {
  const { rgba: d, W, H } = st, sw = 32, sh = Math.max(16, Math.round(32 * H / W)), N = sw * sh;
  const ch = [new Float32Array(N), new Float32Array(N), new Float32Array(N)];
  for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) {
    let r = 0, g = 0, b = 0, n = 0;
    for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) { const i = (Math.min(H - 1, ((y + j / 4) / sh * H) | 0) * W + Math.min(W - 1, ((x + k / 4) / sw * W) | 0)) * 4; r += d[i]; g += d[i + 1]; b += d[i + 2]; n++; }
    r /= n * 255; g /= n * 255; b /= n * 255; const i = y * sw + x;
    ch[0][i] = (r + g + b) / 3; ch[1][i] = r - g; ch[2][i] = b - (r + g) / 2;
  }
  const blur = (a, R) => { const t = new Float32Array(N), o = new Float32Array(N); for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) { let s = 0, n = 0; for (let k = -R; k <= R; k++) { const q = x + k; if (q >= 0 && q < sw) { s += a[y * sw + q]; n++; } } t[y * sw + x] = s / n; } for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) { let s = 0, n = 0; for (let k = -R; k <= R; k++) { const q = y + k; if (q >= 0 && q < sh) { s += t[q * sw + x]; n++; } } o[y * sw + x] = s / n; } return o; };
  const s = new Float32Array(N);
  ch.forEach((c, k) => { const near = blur(c, 1); for (const R of [5, 9]) { const far = blur(c, R); for (let i = 0; i < N; i++) s[i] += Math.abs(near[i] - far[i]) * (k ? 1.4 : 1); } });
  let sum = 0;
  for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) { const u = (x + .5) / sw - .5, v = (y + .5) / sh - .5, i = y * sw + x; s[i] = s[i] ** 1.5 * (1 - 1.1 * (u * u + v * v)); sum += s[i]; }
  let mx = 0; for (let i = 0; i < N; i++) { s[i] /= sum || 1; mx = Math.max(mx, s[i]); }
  // Schwerpunkt und Ausdehnung der stärksten Zone
  const top = mx * .45; let cx = 0, cy = 0, w = 0, xx = 0, yy = 0;
  for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) { const v = s[y * sw + x]; if (v > top) { cx += v * (x + .5) / sw; cy += v * (y + .5) / sh; w += v; } }
  cx /= w || 1; cy /= w || 1;
  for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) { const v = s[y * sw + x]; if (v > top) { xx += v * ((x + .5) / sw - cx) ** 2; yy += v * ((y + .5) / sh - cy) ** 2; } }
  const ex = Math.min(.45, Math.sqrt(xx / (w || 1)) * 1.8 + .06), ey = Math.min(.45, Math.sqrt(yy / (w || 1)) * 1.8 + .06);
  const box = { x: Math.max(0, cx - ex), y: Math.max(0, cy - ey) }; box.w = Math.min(1, cx + ex) - box.x; box.h = Math.min(1, cy + ey) - box.y;
  const flat = sum / N < .0004; // leere Wand, Himmel, Hand vor der Linse
  return { sal: s, sw, sh, area: flat ? null : { box, focus: { x: cx, y: cy } } };
}

// Horizont: stärkste durchgehende waagrechte Kante, auch leicht gekippt
export function horizon(st) {
  const { g, w, h } = st; let best = null, total = 0, cnt = 0;
  for (let a = -10; a <= 10; a++) {
    const k = Math.tan(a * Math.PI / 180);
    for (let y = Math.round(h * .12); y < h * .9; y++) {
      let s = 0, n = 0;
      for (let x = 0; x < w; x++) { const q = Math.round(y + (x - w / 2) * k); if (q < 2 || q >= h - 2) continue; s += g[(q + 1) * w + x] + g[(q + 2) * w + x] - g[(q - 1) * w + x] - g[(q - 2) * w + x]; n++; }
      if (n < w * .9) continue; s = Math.abs(s / n); total += s; cnt++;
      if (!best || s > best.s) best = { s, y: y / h, tilt: a };
    }
  }
  if (!best) return null;
  const r = best.s / (total / cnt + .01);
  return { y: best.y, tilt: best.tilt, conf: Math.min(1, Math.max(0, (r - 3) / 6)) * Math.min(1, best.s / .25) };
}

// Verfolger: hält einen Bildteil fest, auch wenn das Handy sich bewegt, und findet ihn wieder.
// Verglichen wird ein Raster aus 20 x 20 Helligkeiten samt etwas Umgebung (Korrelation, unabhängig von der Belichtung).
const N = 20, ROOM = 1.3, half = st => st.half ??= (() => { const w = st.w >> 1, h = st.h >> 1, g = new Float32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * 2 * st.w + x * 2; g[y * w + x] = (st.g[i] + st.g[i + 1] + st.g[i + st.w] + st.g[i + st.w + 1]) / 4; } return { g, w, h }; })();
export class Tracker {
  constructor(st, box) { this.box = { ...box }; this.lost = 0; this.vx = this.vy = 0; this.t = this.sample(st, box); }
  // Kaum Zeichnung (leere Wand, Dunkelheit): daran lässt sich nichts festhalten
  get contrast() { let n = 0, a = 0, b = 0; for (const v of this.t) if (v === v) { n++; a += v; b += v * v; } return n ? b / n - (a / n) ** 2 : 0; }
  // Werte außerhalb des Bilds sind NaN und zählen nicht mit
  sample(st, b) {
    const s = b.w * ROOM * st.w / N > 2.4 ? half(st) : st, o = new Float32Array(N * N), dx = b.w * ROOM / N * s.w, dy = b.h * ROOM / N * s.h, x0 = (b.x - b.w * (ROOM - 1) / 2) * s.w + dx / 2 - .5, y0 = (b.y - b.h * (ROOM - 1) / 2) * s.h + dy / 2 - .5;
    for (let j = 0, i = 0; j < N; j++) for (let k = 0; k < N; k++, i++) {
      const x = x0 + k * dx, y = y0 + j * dy; if (x < 0 || y < 0 || x > s.w - 1 || y > s.h - 1) { o[i] = NaN; continue; }
      const a = Math.min(s.w - 2, x | 0), c = Math.min(s.h - 2, y | 0), u = x - a, v = y - c, q = c * s.w + a; o[i] = (s.g[q] * (1 - u) + s.g[q + 1] * u) * (1 - v) + (s.g[q + s.w] * (1 - u) + s.g[q + s.w + 1] * u) * v;
    }
    return o;
  }
  match(st, b) { // -1 bis 1
    const a = this.t, o = this.sample(st, b); let n = 0, sa = 0, so = 0, aa = 0, oo = 0, ao = 0;
    for (let i = 0; i < a.length; i++) { const p = a[i], q = o[i]; if (p !== p || q !== q) continue; n++; sa += p; so += q; aa += p * p; oo += q * q; ao += p * q; }
    if (n < N * N * .34) return -1; const va = aa - sa * sa / n, vo = oo - so * so / n; return (ao - sa * so / n) / Math.sqrt(va * vo + 1e-6);
  }
  at(b, dx, dy, z = 1) { return { x: b.x + dx + b.w * (1 - z) / 2, y: b.y + dy + b.h * (1 - z) / 2, w: b.w * z, h: b.h * z }; }
  fine(st, b, c, sx, sy) { // genauer als ein Rasterpunkt, dazu leichte Größenänderung
    for (const s of [.5, .25]) { let go = true; for (let i = 0; go && i < 4; i++) { go = false; for (const [u, v, z] of [[s, 0, 1], [-s, 0, 1], [0, s, 1], [0, -s, 1], [0, 0, 1 + s * .04], [0, 0, 1 - s * .04]]) { const q = this.at(b, u * sx, v * sy, z), m = this.match(st, q); if (m > c + 1e-4) { c = m; b = q; go = true; } } } }
    return { b, c };
  }
  // Im ganzen Bild (oder im Umkreis range) neu suchen
  find(st, range = 1, min = .5) {
    const sx = 1 / st.w, sy = 1 / st.h, B = this.box, S = Math.max(2, Math.round(B.w * st.w / 14)); let best = { c: -1 };
    for (const z of [1, .92, 1.08]) for (let y = -range; y <= range; y += S * sy) for (let x = -range; x <= range; x += S * sx) { const b = this.at(B, x, y, z), mx = b.x + b.w / 2, my = b.y + b.h / 2; if (mx < 0 || my < 0 || mx > 1 || my > 1) continue; const c = this.match(st, b) - .05 * Math.hypot(x, y); if (c > best.c) best = { c, b }; }
    if (!best.b) return false; let { b } = best, c = this.match(st, b); for (let s = S / 2; s >= 1; s /= 2) for (const u of [-s, 0, s]) for (const v of [-s, 0, s]) { const q = this.at(best.b, u * sx, v * sy), m = this.match(st, q); if (m > c) { c = m; b = q; } }
    const f = this.fine(st, b, c, sx, sy); if (f.c < min) return false; this.box = f.b; this.lost = this.vx = this.vy = 0; return true;
  }
  step(st) {
    const sx = 1 / st.w, sy = 1 / st.h, P = this.at(this.box, this.vx, this.vy); let best = { c: -1, b: P };
    for (let y = -6; y <= 6; y += 2) for (let x = -6; x <= 6; x += 2) { const b = this.at(P, x * sx, y * sy), c = this.match(st, b) - (x * x + y * y) * .0006; if (c > best.c) best = { c, b }; }
    const q = best.b; for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) { const b = this.at(q, x * sx, y * sy), c = this.match(st, b); if (c > best.c) best = { c, b }; }
    const f = this.fine(st, best.b, this.match(st, best.b), sx, sy); this.q = f.c;
    if (f.c > .55) { this.vx = (f.b.x + f.b.w / 2 - this.box.x - this.box.w / 2) * .7; this.vy = (f.b.y + f.b.h / 2 - this.box.y - this.box.h / 2) * .7; this.box = f.b; this.lost = 0; if (f.c > .8) { const s = this.sample(st, f.b); for (let i = 0; i < s.length; i++) this.t[i] = this.t[i] !== this.t[i] ? s[i] : s[i] !== s[i] ? this.t[i] : this.t[i] * .92 + s[i] * .08; } return true; }
    this.vx = this.vy = 0; return ++this.lost < 30 && (this.lost % 5 || this.find(st, .5, .6) || true);
  }
}
