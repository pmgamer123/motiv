// Aufnahmen in die Fotos-App des Handys bringen. Eine Web-App darf dort nicht selbst hineinschreiben.
// Auf dem iPhone geht es über das Teilen-Fenster („Bild sichern“), alle neuen Aufnahmen auf einmal. Auf Android landen sie als Download direkt in der Galerie.
import { load, shared, mount, toBlob } from './film.js';
import { el, sheet, toast } from './ui.js';
import * as store from './store.js';

export const DIRECT = /Android/.test(navigator.userAgent), MANY = 30; // so viele auf einmal, mehr macht das Teilen-Fenster nicht zuverlässig mit
const isVideo = s => s.kind === 'video', wait = ms => new Promise(r => setTimeout(r, ms)), two = n => String(n).padStart(2, '0');
const parts = ts => { const d = new Date(ts); return [d.getFullYear(), ...[d.getMonth() + 1, d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds()].map(two)]; };
const name = (s, type) => { const [y, m, d, h, i, c] = parts(s.ts); return `Motiv_${y}-${m}-${d}_${h}${i}${c}_${s.id.slice(-4)}.${/mp4/.test(type) ? 'mp4' : /webm/.test(type) ? 'webm' : 'jpg'}`; };

/* ---------- Aufnahmezeit in die Datei schreiben, damit das Foto in der Galerie am richtigen Tag steht ---------- */
function exif(ts) {
  const [y, m, d, h, i, c] = parts(ts), when = `${y}:${m}:${d} ${h}:${i}:${c}`, o = -new Date(ts).getTimezoneOffset(), zone = `${o < 0 ? '-' : '+'}${two(Math.floor(Math.abs(o) / 60))}:${two(Math.abs(o) % 60)}`;
  const A = [[0x0131, 'Motiv'], [0x0132, when], [0x8769, 0]], B = [[0x9003, when], [0x9004, when], [0x9010, zone], [0x9011, zone], [0x9012, zone]], size = L => 2 + L.length * 12 + 4, off = { a: 8, b: 8 + size(A) }; let data = off.b + size(B);
  const u = new Uint8Array(400), v = new DataView(u.buffer), base = 10; u.set([0xff, 0xe1, 0, 0, 69, 120, 105, 102, 0, 0, 77, 77, 0, 42, 0, 0, 0, 8]);
  const put = (at, L) => { let p = base + at; v.setUint16(p, L.length); p += 2; for (const [tag, x] of L) { v.setUint16(p, tag); if (typeof x === 'number') { v.setUint16(p + 2, 4); v.setUint32(p + 4, 1); v.setUint32(p + 8, off.b); } else { const n = x.length + 1; v.setUint16(p + 2, 2); v.setUint32(p + 4, n); v.setUint32(p + 8, data); for (let k = 0; k < x.length; k++) u[base + data + k] = x.charCodeAt(k); data += n + n % 2; } p += 12; } };
  put(off.a, A); put(off.b, B); const end = base + data; v.setUint16(2, end - 2); return u.slice(0, end);
}
const dated = async (b, ts) => { const h = new Uint8Array(await b.slice(0, 2).arrayBuffer()); return h[0] === 0xff && h[1] === 0xd8 ? new Blob([h, exif(ts), b.slice(2)], { type: 'image/jpeg' }) : b; };

/* ---------- Fertige Dateien ---------- */
const files = new Map(); // id -> Datei in voller Größe
const LOOK = ['exp', 'con', 'hi', 'lo', 'warm', 'tint', 'sat', 'sharp', 'pop', 'grain', 'leak', 'dust', 'hal', 'vig', 'fade'];
// Unveränderte Fotos gehen ohne neues Rechnen und ohne Verlust hinaus
export const edited = s => !isVideo(s) && (s.look.film !== 'natur' || LOOK.some(n => s.look[n]) || !!(s.look.f && s.tiefe));
const untouched = s => { const k = s.look, c = s.crop; return !edited(s) && k.frame === 'keiner' && !k.date && !s.rot && !s.flip && c.w > .999 && c.h > .999; };
const jobs = new Map(); // läuft schon? Dann nicht doppelt rechnen
export async function file(s, go, img) { const on = await jobs.get(s.id); if (on) return on; const p = make(s, go, img); jobs.set(s.id, p); try { return await p; } finally { if (jobs.get(s.id) === p) jobs.delete(s.id); } }
async function make(s, go = () => true, img) {
  if (isVideo(s)) { const type = s.mime || s.blob.type; return new File([s.blob], name(s, type), { type, lastModified: s.ts }); } const old = files.get(s.id); if (old) return old; let b = s.blob;
  if (!untouched(s)) { img ??= await load(s.blob); if (!go()) return null; const lab = shared(); lab.source(img); const out = mount(lab.render(s, 4096), s); lab.free(); b = await toBlob(out, .95); out.width = out.height = 1; }
  const f = new File([await dated(b, s.ts)], name(s, 'image/jpeg'), { type: 'image/jpeg', lastModified: s.ts }); files.set(s.id, f); while (files.size > MANY) files.delete(files.keys().next().value); return f;
}
export const has = id => files.get(id), forget = id => files.delete(id);

/* ---------- Teilen und sichern ---------- */
// Teilen geht nur kurz nach einem Tippen. Hat das Fertigstellen zu lange gedauert, frage ich noch einmal (außer quiet).
export async function send(F, quiet) {
  if (!DIRECT && navigator.canShare?.({ files: F })) {
    try { await navigator.share({ files: F }); return true; } catch (e) { if (quiet || e.name === 'AbortError') return false; }
    return new Promise(ok => { let r = false; const d = sheet(() => ok(r), el('p', { textContent: `${F.length === 1 ? 'Deine Aufnahme ist' : `${F.length} Aufnahmen sind`} bereit. Tippe im nächsten Fenster auf „Sichern“.` }), el('button', { className: 'wide', textContent: 'Weiter', onclick: async () => { try { await navigator.share({ files: F }); r = true; } catch { } d.close(); } }), el('button', { className: 'wide', textContent: 'Abbrechen', onclick: () => d.close() })); });
  }
  for (const f of F) { const u = URL.createObjectURL(f); el('a', { href: u, download: f.name }).click(); setTimeout(() => URL.revokeObjectURL(u), 30000); await wait(250); } return true;
}
const explain = () => DIRECT || store.pref.get('erklaert', false) ? true : new Promise(ok => { let r = false; const d = sheet(() => ok(r), el('h2', { textContent: 'In deine Fotos sichern' }), el('p', { textContent: 'Gleich öffnet sich das Teilen-Fenster. Tippe dort auf „Bild sichern“, dann liegt die Aufnahme in deiner Fotos-App. Das iPhone verlangt diesen einen Tipp bei jeder Web-App.' }), el('button', { className: 'wide', textContent: 'Weiter', onclick: () => { store.pref.set('erklaert', true); r = true; d.close(); } }), el('button', { className: 'wide', textContent: 'Abbrechen', onclick: () => d.close() })); });
export const news = async () => (await store.all()).filter(s => !s.saved).reverse(); // älteste zuerst
export async function mark(L) { const A = new Map((await store.all()).map(s => [s.id, s])); for (const s of L) { s.saved = true; const n = A.get(s.id); if (n) { n.saved = true; await store.put(n); } } } // inzwischen Gelöschtes bleibt gelöscht
let busy = false, warming = null;
// Neue Aufnahmen im Hintergrund fertig rechnen, damit das Sichern gleich nach dem Tippen geht. idle: Die Kamera hat gerade nichts zu tun.
export const warm = idle => warming ??= (async () => {
  const seen = new Set(); for (;;) {
    const s = (await news()).slice(0, MANY).find(s => !isVideo(s) && !s.pending && !files.has(s.id) && !seen.has(s.id)); if (!s) return; seen.add(s.id);
    for (let i = 0, calm = 0; calm < 6; i++) { if (i > 90) return; await wait(100); calm = busy || !idle() ? 0 : calm + 1; } await file(s).catch(e => console.warn('Vorbereiten', e));
  }
})().finally(() => { warming = null; });
// Sichert alles Neue oder nur die Aufnahmen in list. Ergebnis: wie viele es waren
export async function save(list, quiet) {
  if (busy) return 0; busy = true;
  try {
    if (!quiet && !await explain()) return 0; const all = list || await news(), L = all.slice(0, MANY); if (!L.length) return 0; const F = []; for (const s of L) F.push(await file(s)); if (!await send(F, quiet)) return 0;
    await mark(L); const rest = all.length - L.length; toast(rest ? `${L.length} gesichert, ${rest} ${rest === 1 ? 'fehlt' : 'fehlen'} noch` : L.length === 1 ? 'Gesichert' : `${L.length} Aufnahmen gesichert`); return L.length;
  } catch (e) { console.warn('Sichern', e); if (!quiet) toast('Das hat nicht geklappt. Versuch es noch mal.'); return 0; } finally { busy = false; }
}
