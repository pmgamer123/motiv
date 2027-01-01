// Das Auge: erkennt, was auf einem Bildausschnitt ist, wo es liegt und ob sich ein Foto davon lohnt.
// Alles läuft auf dem Gerät. Modell: SigLIP 2, dazu ein eigener Rahmenfinder. Wortschatz: tools/worte.txt.
import { pref } from './store.js';
import { iou } from './compose.js';
const url = p => new URL(p, document.baseURI).href, DIM = 768;
export const SIZE = 113.2e6; // Modelle, Laufzeit und Wortschatz zusammen
export const GOOD = .52;     // ab hier gilt ein Ausschnitt als gutes Motiv

let worker = null, seq = 0, W = null, loading = null;
const jobs = new Map(); let waited = 0;
const call = (m, move = []) => new Promise((ok, no) => { if (!worker) return no(new Error('Auge ruht')); const id = ++seq; jobs.set(id, { ok, no }); worker.postMessage({ id, ...m }, move); });
// Wird der Speicher knapp, beendet das Handy manchmal das Auge, ohne etwas zu sagen. Bleibt eine Antwort lange aus, startet es neu. Gezählt wird nur, solange die App zu sehen ist.
const LATE = 12; function dead(why) { if (!auge.ready) return; console.warn('Auge startet neu:', why); auge.ready = false; const W = [...jobs.values()]; jobs.clear(); worker?.terminate(); worker = loading = null; waited = 0; for (const j of W) j.no(new Error(why)); auge.lost?.(); }
setInterval(() => { if (!document.hidden && auge.ready) waited = jobs.size ? waited + 1 : 0; if (waited > LATE) dead('keine Antwort'); }, 1000);
// Lädt in einen einzigen Speicherblock, damit das große Modell nicht mehrfach im Speicher liegt
async function bytes(path, on) {
  const r = await fetch(url(path)); if (!r.ok) throw new Error(path + ' ' + r.status);
  const rd = r.body.getReader(); let b = new Uint8Array((!r.headers.get('content-encoding') && +r.headers.get('content-length')) || 1 << 20), n = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; if (n + value.length > b.length) { const c = new Uint8Array(Math.max(n + value.length, b.length * 1.5 | 0)); c.set(b.subarray(0, n)); b = c; } b.set(value, n); n += value.length; on?.(value.length); }
  return n === b.length ? b.buffer : b.slice(0, n).buffer;
}
export const auge = { ready: false, failed: false };
// Zwei Rechenkerne (das iPhone hat zwei schnelle) gibt es nur, wenn sw.js die Seite abschottet, also ab dem zweiten Start. Klappt das auf einem Gerät nicht, bleibt es bei einem.
const cores = () => self.crossOriginIsolated && pref.get('kerne', 0) < 3 ? 2 : 1;
async function boot([, wasm, net, bulk, frames], threads) {
  worker = new Worker(url('js/auge-worker.js'), { type: 'module' });
  worker.onmessage = ({ data: m }) => { waited = 0; const j = jobs.get(m.id); jobs.delete(m.id); m.err ? j?.no(new Error(m.err)) : j?.ok(m.out); };
  worker.onerror = e => { const t = e.message || 'Worker'; if (auge.ready) return dead(t); for (const j of jobs.values()) j.no(new Error(t)); jobs.clear(); };
  await call({ net, bulk, wasm, frames, threads }, [net, bulk, wasm, frames]); await call({ px: new Uint8ClampedArray(4 * 65536), w: 256, h: 256 });
}
export function load(on) {
  return loading ??= (async () => {
    const get = on => Promise.all(['models/wissen.json', 'vendor/ort.wasm', 'models/blick.onnx', 'models/blick.bin', 'models/rahmen.onnx'].map(p => bytes(p, on))), n = cores(); let all = await get(on);
    const j = JSON.parse(new TextDecoder().decode(all[0])), b = atob(j.base64), N = j.worte.length, v = new Float32Array((N + 1) * DIM);
    for (let i = 0; i < v.length; i++) v[i] = (b.charCodeAt(i) << 24 >> 24) * j.skala[i / DIM | 0];
    const kin = j.worte.map(() => null); j.worte.forEach((w, i) => { if (w.o !== undefined) (kin[w.o] ??= []).push(i); }); W = { list: j.worte, n: N, v, kin };
    if (n > 1) { // Der Zähler fällt erst zurück, wenn es geklappt hat. Bricht es dreimal nacheinander ab, versucht sie es nicht mehr.
      pref.set('kerne', pref.get('kerne', 0) + 1);
      try { await Promise.race([boot(all, n), new Promise((_, no) => setTimeout(() => no(new Error('zu langsam')), 15000))]); pref.set('kerne', 0); auge.cores = n; return auge.ready = true; }
      catch (e) { console.warn('Auge mit ' + n + ' Kernen', e); worker.terminate(); jobs.clear(); pref.set('kerne', 3); all = await get(); }
    }
    await boot(all, 1); auge.cores = 1; return auge.ready = true;
  })().catch(e => { console.warn('Auge', e); auge.failed = true; loading = null; return false; });
}

const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; return x; };
const small = canvas(256, 256), wide = canvas(384, 512);
// Flaues oder dunkles Kamerabild etwas aufhellen, so wie es später das Foto auch wird. Echte Dunkelheit bleibt dunkel.
function lift(d) {
  const H = new Uint32Array(256); let n = 0, top = 255; for (let i = 0; i < d.length; i += 16) { H[Math.max(d[i], d[i + 1], d[i + 2])]++; n++; }
  for (let s = 0; top > 1 && (s += H[top]) < n * .02; top--); const k = Math.min(1.7, 240 / top); if (k > 1.04) for (let i = 0; i < d.length; i++) d[i] *= k; return d;
}
// r: Ausschnitt von src in Anteilen 0..1
export async function look(src, sw, sh, r = { x: 0, y: 0, w: 1, h: 1 }) {
  small.drawImage(src, r.x * sw, r.y * sh, r.w * sw, r.h * sh, 0, 0, 256, 256);
  const px = lift(small.getImageData(0, 0, 256, 256).data); return judge((await call({ px, w: 256, h: 256 }, [px.buffer])).f);
}
// Das ganze Bild auf einmal: was es zeigt und Rahmen um alles, was ein Motiv sein kann (das Sicherste zuerst)
export async function survey(src, sw, sh) {
  const A = sw / sh, ih = Math.min(1, 1.02 / A), iw = Math.min(1, A / .55), x0 = (1 - iw) / 2, y0 = (1 - ih) / 2; // sehr breite und sehr schmale Bilder bekommen einen Rand, statt verzerrt zu werden
  wide.fillStyle = '#808080'; wide.fillRect(0, 0, 384, 512); wide.drawImage(src, 0, 0, sw, sh, x0 * 384, y0 * 512, iw * 384, ih * 512);
  const px = lift(wide.getImageData(0, 0, 384, 512).data), { f, s, b } = await call({ px, w: 384, h: 512 }, [px.buffer]), boxes = [], lim = v => Math.min(1, Math.max(0, v));
  for (const i of [...s.keys()].sort((p, q) => s[q] - s[p])) {
    if (s[i] < .1 || boxes.length > 9) break; const l = lim((b[i * 4] - x0) / iw), t = lim((b[i * 4 + 1] - y0) / ih), r = lim((b[i * 4 + 2] - x0) / iw), u = lim((b[i * 4 + 3] - y0) / ih), box = { x: l, y: t, w: r - l, h: u - t, s: s[i] };
    if (box.w > .03 && box.h > .03 && !boxes.some(o => iou(o, box) > .55)) boxes.push(box);
  }
  return { j: judge(f), boxes };
}
export const same = (a, b) => { let s = 0; for (let i = 0; i < DIM; i++) s += a[i] * b[i]; return s; };
function judge(f) {
  const { list, n, v } = W, s = new Float32Array(n + 1); let top = -1e9;
  for (let i = 0; i <= n; i++) { let d = 0; for (let k = 0, o = i * DIM; k < DIM; k++) d += f[k] * v[o + k]; s[i] = d * 112; if (i < n) top = Math.max(top, s[i]); }
  let sum = 0; for (let i = 0; i < n; i++) sum += s[i] = Math.exp(s[i] - top);
  let worth = 0, dull = 0, a = -1, x = -1;
  for (let i = 0; i < n; i++) { const p = s[i] /= sum, w = list[i]; if (w.g === 'x') { dull += p; if (x < 0 || p > s[x]) x = i; } else { worth += p * w.w; if (a < 0 || p > s[a]) a = i; } }
  let b = -1; for (let i = 0; i < n; i++) if (list[i].g !== 'x' && list[i].r !== list[a].r && (b < 0 || s[i] > s[b])) b = i;
  const style = 1 / (1 + Math.exp(-(s[n] / 1.12 + 1.5) / .9)), sure = .76 + .24 * Math.min(1, group(s, a).p / .5); // unsicher erkannt zählt weniger
  return { f, score: (worth * .7 + style * .3) * sure, style, worth, dull, word: list[a], index: a, all: s, p: s[a], also: s[b] > .2 ? list[b] : null, junk: list[x], pj: s[x] };
}
// Ist unklar, welcher Vogel es ist, heißt es „Der Vogel“. Lieber richtig und allgemein als genau und falsch.
export function group(all, i) {
  const { list, kin } = W, o = list[i].o ?? (kin[i] ? i : -1); if (o < 0) return { i, p: all[i] };
  const p = all[o] + kin[o].reduce((a, k) => a + all[k], 0); return all[i] > .42 || all[i] > p * .62 ? { i, p } : { i: o, p };
}

group.of = i => W.list[i].o ?? i; // zu welchem Oberbegriff gehört das Wort?
export const words = () => W.list;
const ART = { m: ['Der', 'den'], f: ['Die', 'die'], n: ['Das', 'das'], p: ['Die', 'die'] };
export const title = w => `${ART[w.g][0]} ${w.n}`;
export const aim = w => `${ART[w.g][1]} ${w.a || w.n}`;
export function why(j) { // Warum gibt das kein Foto?
  if (j.pj < .22 || j.pj < j.p * .6) return 'Hier ist gerade kein gutes Motiv.';
  return j.junk.n === 'Dunkelheit' ? 'Hier ist es zu dunkel.' : j.junk.n === 'Unschärfe' ? 'Ich sehe nur Unschärfe.' : `Hier ist nur ${j.junk.n}.`;
}
