// Tiefe: schätzt für jede Stelle im Bild, wie nah sie ist. Daraus entsteht die Unschärfe im Porträtmodus.
// Modell: Depth Anything V2 Small, läuft auf dem Gerät und lädt erst, wenn es gebraucht wird.
import { auge } from './auge.js';
const url = p => new URL(p, document.baseURI).href, BYTES = 26952275;
export const tiefe = { ready: false, failed: false, part: 0 }; // part: geladener Anteil 0..1
let worker = null, loading = null, seq = 0, idle = 0; const jobs = new Map();
const call = (m, move = []) => new Promise((ok, no) => { const id = ++seq; jobs.set(id, { ok, no }); worker.postMessage({ id, ...m }, move); });
export function load(on) {
  clearTimeout(idle); return loading ??= (async () => {
    const r = await fetch(url('models/tiefe.onnx')); if (!r.ok) throw new Error('tiefe ' + r.status); const rd = r.body.getReader(), parts = []; let n = 0; for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; tiefe.part = Math.min(1, n / BYTES); on?.(tiefe.part); }
    const [net, wasm] = await Promise.all([new Blob(parts).arrayBuffer(), fetch(url('vendor/ort.wasm')).then(q => q.arrayBuffer())]); worker = new Worker(url('js/tiefe-worker.js'), { type: 'module' });
    worker.onmessage = ({ data: m }) => { const j = jobs.get(m.id); jobs.delete(m.id); m.err ? j?.no(new Error(m.err)) : j?.ok(m.out); }; worker.onerror = e => { for (const j of jobs.values()) j.no(new Error(e.message || 'Worker')); jobs.clear(); };
    await call({ net, wasm, threads: auge.cores || 1 }, [net, wasm]); tiefe.failed = false; return tiefe.ready = true;
  })().catch(e => { console.warn('Tiefe', e); worker?.terminate(); worker = loading = null; tiefe.failed = true; tiefe.ready = false; return false; });
}
// Wird der Porträtmodus eine Weile nicht gebraucht, gibt die App den Speicher wieder frei
export function rest() { clearTimeout(idle); idle = setTimeout(() => { if (jobs.size) return rest(); worker?.terminate(); worker = loading = null; tiefe.ready = false; }, 45000); }

const small = document.createElement('canvas'), sx = small.getContext('2d', { willReadFrequently: true }), edge = (d, p) => { const s = []; for (let i = 0; i < d.length; i += 7) s.push(d[i]); s.sort((a, b) => a - b); return s[Math.floor(p * (s.length - 1))]; };
// src: Canvas oder Bild. long: lange Kante für das Modell. last: voriges Livebild, damit es nicht flackert.
// Ergebnis: d = 0 (weit weg) bis 255 (nah), an den Seiten des ganzen Bildes ausgerichtet
export async function depth(src, long, last = null) {
  const W = src.naturalWidth || src.width, H = src.naturalHeight || src.height, k = long / Math.max(W, H), w = Math.max(8, Math.round(W * k / 14)) * 14, h = Math.max(8, Math.round(H * k / 14)) * 14;
  small.width = w; small.height = h; sx.imageSmoothingQuality = 'high'; sx.drawImage(src, 0, 0, w, h); const px = sx.getImageData(0, 0, w, h).data, r = await call({ px, w, h }, [px.buffer]);
  let lo = edge(r, .01), hi = edge(r, .995); if (last) { lo = last.lo + (lo - last.lo) * .3; hi = last.hi + (hi - last.hi) * .3; } const d = new Uint8Array(w * h), q = 255 / Math.max(1e-3, hi - lo); for (let i = 0; i < d.length; i++) d[i] = Math.max(0, Math.min(255, (r[i] - lo) * q)); return { w, h, d, lo, hi };
}
// Wie nah ist die Stelle x, y? Mitte der Werte in einem kleinen Feld, 0..1
export function at(t, x, y, r = .025) { const s = [], R = Math.max(1, Math.round(r * Math.min(t.w, t.h))), cx = Math.round(x * t.w), cy = Math.round(y * t.h); for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const a = cx + i, b = cy + j; if (a >= 0 && b >= 0 && a < t.w && b < t.h) s.push(t.d[b * t.w + a]); } s.sort((a, b) => a - b); return (s[s.length >> 1] ?? 128) / 255; }
// Ohne Vorgabe: das Nahe im mittleren Bereich, so wie man ein Motiv ins Bild setzt
export function guess(t) {
  let best = [.5, .5], top = -9; for (let j = 0; j < 9; j++) for (let i = 0; i < 9; i++) { const x = .22 + i * .07, y = .2 + j * .075, v = at(t, x, y) - 1.1 * ((x - .5) ** 2 + (y - .5) ** 2); if (v > top) { top = v; best = [x, y]; } } return best;
}
