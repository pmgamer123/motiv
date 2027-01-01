// Sehen: Modelle laden (laufen komplett im Browser) und das Kamerabild analysieren.
const DE = { person: 'Person', bicycle: 'Fahrrad', car: 'Auto', motorcycle: 'Motorrad', airplane: 'Flugzeug', bus: 'Bus', train: 'Zug', truck: 'Laster', boat: 'Boot', 'traffic light': 'Ampel', 'fire hydrant': 'Hydrant', 'stop sign': 'Stoppschild', bench: 'Bank', bird: 'Vogel', cat: 'Katze', dog: 'Hund', horse: 'Pferd', sheep: 'Schaf', cow: 'Kuh', elephant: 'Elefant', bear: 'Bär', zebra: 'Zebra', giraffe: 'Giraffe', backpack: 'Rucksack', umbrella: 'Schirm', handbag: 'Tasche', tie: 'Krawatte', suitcase: 'Koffer', frisbee: 'Frisbee', skis: 'Ski', snowboard: 'Snowboard', 'sports ball': 'Ball', kite: 'Drachen', skateboard: 'Skateboard', surfboard: 'Surfbrett', bottle: 'Flasche', 'wine glass': 'Weinglas', cup: 'Tasse', fork: 'Gabel', knife: 'Messer', spoon: 'Löffel', bowl: 'Schale', banana: 'Banane', apple: 'Apfel', sandwich: 'Sandwich', orange: 'Orange', broccoli: 'Brokkoli', carrot: 'Karotte', 'hot dog': 'Hotdog', pizza: 'Pizza', donut: 'Donut', cake: 'Kuchen', chair: 'Stuhl', couch: 'Sofa', 'potted plant': 'Pflanze', bed: 'Bett', 'dining table': 'Tisch', toilet: 'Toilette', tv: 'Bildschirm', laptop: 'Laptop', mouse: 'Maus', remote: 'Fernbedienung', keyboard: 'Tastatur', 'cell phone': 'Handy', microwave: 'Mikrowelle', oven: 'Ofen', sink: 'Waschbecken', refrigerator: 'Kühlschrank', book: 'Buch', clock: 'Uhr', vase: 'Vase', scissors: 'Schere', 'teddy bear': 'Teddy', 'hair drier': 'Föhn', toothbrush: 'Zahnbürste' };
const DULL = new Set(['dining table', 'chair', 'tv', 'bed', 'couch', 'sink', 'toilet']); // eher Umgebung als Motiv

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
    this.face = this.objects = this.pose = null; this.failed = {}; this.loading = {}; this.ts = 0;
    this.small = document.createElement('canvas'); this.ctx = this.small.getContext('2d', { willReadFrequently: true });
  }
  async lib() {
    return this._lib ??= import(url('vendor/vision_bundle.mjs')).then(m => ({
      m, files: { wasmLoaderPath: url('vendor/vision_wasm_internal.js'), wasmBinaryPath: url('vendor/vision_wasm_internal.wasm') },
    }));
  }
  // what: 'face' | 'objects' | 'pose'
  load(what, onBytes) {
    return this.loading[what] ??= (async () => {
      const spec = {
        face: ['models/face.json', 'FaceLandmarker', { numFaces: 4, outputFaceBlendshapes: true, minFaceDetectionConfidence: 0.5 }],
        objects: ['models/objects.json', 'ObjectDetector', { scoreThreshold: 0.35, maxResults: 8 }],
        pose: ['models/pose.json', 'PoseLandmarker', { numPoses: 1 }],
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
      const i = (y * step * W + x * step) * 4, v = (d[i] * .299 + d[i + 1] * .587 + d[i + 2] * .114) / 255;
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
  detectPose() {
    if (!this.pose) return null;
    return this.pose.detectForVideo(this.small, this.stamp()).landmarks[0] || null;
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

// Kleiner Verfolger: hält einen gewählten Bildteil fest, auch wenn das Handy sich bewegt
export class Tracker {
  constructor(st, box) { this.box = { ...box }; this.lost = 0; this.learn(st, 1); }
  sample(st, b) { const n = 18, o = new Float32Array(n * n); let m = 0; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = Math.min(st.w - 1, Math.max(0, Math.round((b.x + b.w * (i + .5) / n) * st.w - .5))), y = Math.min(st.h - 1, Math.max(0, Math.round((b.y + b.h * (j + .5) / n) * st.h - .5))); m += o[j * n + i] = st.g[y * st.w + x]; } m /= o.length; for (let i = 0; i < o.length; i++) o[i] -= m; return o; }
  learn(st, k) { const s = this.sample(st, this.box); this.t = this.t ? this.t.map((v, i) => v * (1 - k) + s[i] * k) : s; }
  step(st) {
    let best = { c: 1e9 }; const B = this.box;
    for (const z of [.96, 1, 1.04]) for (let dy = -7; dy <= 7; dy++) for (let dx = -7; dx <= 7; dx++) {
      const w = B.w * z, h = B.h * z, b = { x: B.x + dx / st.w + (B.w - w) / 2, y: B.y + dy / st.h + (B.h - h) / 2, w, h };
      if (b.x < -b.w * .4 || b.y < -b.h * .4 || b.x + b.w > 1 + b.w * .4 || b.y + b.h > 1 + b.h * .4) continue;
      const s = this.sample(st, b); let c = 0; for (let i = 0; i < s.length; i += 2) c += Math.abs(s[i] - this.t[i]);
      c = c / (s.length / 2) + (Math.abs(dx) + Math.abs(dy)) * .0004 + (z !== 1 ? .0015 : 0);
      if (c < best.c) best = { c, b };
    }
    if (best.c < .11) { this.box = best.b; this.lost = 0; if (best.c < .06) this.learn(st, .06); } else this.lost++;
    return this.lost < 10;
  }
}
