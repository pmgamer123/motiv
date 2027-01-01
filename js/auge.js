// Das Auge: erkennt, was auf einem Bildausschnitt ist und ob sich ein Foto davon lohnt.
// Alles läuft auf dem Gerät. Modell: TinyCLIP, Wortschatz: tools/worte.txt.
import { pref } from './store.js';
const url = p => new URL(p, document.baseURI).href;
export const SIZE = 60.9e6; // Modell, Laufzeit und Wortschatz zusammen
export const GOOD = .52;    // ab hier gilt ein Ausschnitt als gutes Motiv

let worker = null, seq = 0, W = null, loading = null;
const jobs = new Map();
const call = (m, move = []) => new Promise((ok, no) => { const id = ++seq; jobs.set(id, { ok, no }); worker.postMessage({ id, ...m }, move); });
async function bytes(path, on) {
  const r = await fetch(url(path)); if (!r.ok) throw new Error(path + ' ' + r.status);
  const rd = r.body.getReader(), parts = [];
  for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); on?.(value.length); }
  return new Blob(parts).arrayBuffer();
}
export const auge = { ready: false, failed: false };
// Zwei Rechenkerne (das iPhone hat zwei schnelle) gibt es nur, wenn sw.js die Seite abschottet, also ab dem zweiten Start. Klappt das auf einem Gerät nicht, bleibt es bei einem.
const cores = () => self.crossOriginIsolated && pref.get('kerne', 0) < 3 ? 2 : 1;
async function boot(words, wasm, net, threads) {
  worker = new Worker(url('js/auge-worker.js'), { type: 'module' });
  worker.onmessage = ({ data: m }) => { const j = jobs.get(m.id); jobs.delete(m.id); m.err ? j?.no(new Error(m.err)) : j?.ok(m.out); };
  worker.onerror = e => { for (const j of jobs.values()) j.no(new Error(e.message || 'Worker')); jobs.clear(); };
  await call({ net, wasm, threads }, [net, wasm]); await call({ px: new Uint8ClampedArray(4 * 224 * 224) });
}
export function load(on) {
  return loading ??= (async () => {
    const get = on => Promise.all([bytes('models/worte.json', on), bytes('vendor/ort.wasm', on), bytes('models/auge.onnx', on)]), n = cores();
    let [words, wasm, net] = await get(on);
    const j = JSON.parse(new TextDecoder().decode(words)), b = atob(j.base64), N = j.worte.length, v = new Float32Array((N + 1) * 512);
    for (let i = 0; i < v.length; i++) v[i] = (b.charCodeAt(i) << 24 >> 24) * j.skala[i / 512 | 0];
    W = { list: j.worte, n: N, v };
    if (n > 1) { // Der Zähler fällt erst zurück, wenn es geklappt hat. Bricht es dreimal nacheinander ab, versucht sie es nicht mehr.
      pref.set('kerne', pref.get('kerne', 0) + 1);
      try { await Promise.race([boot(words, wasm, net, n), new Promise((_, no) => setTimeout(() => no(new Error('zu langsam')), 9000))]); pref.set('kerne', 0); auge.cores = n; return auge.ready = true; }
      catch (e) { console.warn('Auge mit ' + n + ' Kernen', e); worker.terminate(); jobs.clear(); pref.set('kerne', 3); [words, wasm, net] = await get(); }
    }
    await boot(words, wasm, net, 1); auge.cores = 1; return auge.ready = true;
  })().catch(e => { console.warn('Auge', e); auge.failed = true; loading = null; return false; });
}

const small = document.createElement('canvas'); small.width = small.height = 224;
const sx = small.getContext('2d', { willReadFrequently: true });
// Flaues oder dunkles Kamerabild etwas aufhellen, so wie es später das Foto auch wird. Echte Dunkelheit bleibt dunkel.
function lift(d) {
  const H = new Uint32Array(256); let n = 0, top = 255; for (let i = 0; i < d.length; i += 16) { H[Math.max(d[i], d[i + 1], d[i + 2])]++; n++; }
  for (let s = 0; top > 1 && (s += H[top]) < n * .02; top--); const k = Math.min(1.7, 240 / top); if (k > 1.04) for (let i = 0; i < d.length; i++) d[i] *= k; return d;
}
// r: Ausschnitt von src in Anteilen 0..1
export async function look(src, sw, sh, r = { x: 0, y: 0, w: 1, h: 1 }) {
  sx.imageSmoothingQuality = 'high'; sx.drawImage(src, r.x * sw, r.y * sh, r.w * sw, r.h * sh, 0, 0, 224, 224);
  const px = lift(sx.getImageData(0, 0, 224, 224).data); return judge(await call({ px }, [px.buffer]));
}
export const same = (a, b) => { let s = 0; for (let i = 0; i < 512; i++) s += a[i] * b[i]; return s; };
function judge(f) {
  const { list, n, v } = W, s = new Float32Array(n + 1); let top = -1e9;
  for (let i = 0; i <= n; i++) { let d = 0; for (let k = 0, o = i * 512; k < 512; k++) d += f[k] * v[o + k]; s[i] = d * 100; if (i < n) top = Math.max(top, s[i]); }
  let sum = 0; for (let i = 0; i < n; i++) sum += s[i] = Math.exp(s[i] - top);
  let worth = 0, dull = 0, a = -1, x = -1;
  for (let i = 0; i < n; i++) { const p = s[i] /= sum, w = list[i]; if (w.g === 'x') { dull += p; if (x < 0 || p > s[x]) x = i; } else { worth += p * w.w; if (a < 0 || p > s[a]) a = i; } }
  let b = -1; for (let i = 0; i < n; i++) if (list[i].g !== 'x' && list[i].r !== list[a].r && (b < 0 || s[i] > s[b])) b = i;
  const style = 1 / (1 + Math.exp(-(s[n] + .3) / .9));
  const sure = .76 + .24 * Math.min(1, s[a] / .5); // unsicher erkannt zählt weniger
  return { f, score: (worth * .7 + style * .3) * sure, style, worth, dull, word: list[a], index: a, all: s, p: s[a], also: s[b] > .1 ? list[b] : null, junk: list[x], pj: s[x] };
}

export const words = () => W.list;
const ART = { m: ['Der', 'den'], f: ['Die', 'die'], n: ['Das', 'das'], p: ['Die', 'die'] };
export const title = w => `${ART[w.g][0]} ${w.n}`;
export const aim = w => `${ART[w.g][1]} ${w.a || w.n}`;
export function why(j) { // Warum gibt das kein Foto?
  if (j.pj < .22 || j.pj < j.p * .6) return 'Hier ist gerade kein gutes Motiv.';
  return j.junk.n === 'Dunkelheit' ? 'Hier ist es zu dunkel.' : j.junk.n === 'Unschärfe' ? 'Ich sehe nur Unschärfe.' : `Hier ist nur ${j.junk.n}.`;
}
