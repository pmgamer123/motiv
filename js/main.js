// Start, Ansichten und was nach einer Aufnahme passiert.
import * as cam from './camera.js';
import * as regler from './regler.js';
import * as prefs from './einstellungen.js';
import * as viewer from './viewer.js';
import * as dark from './darkroom.js';
import * as galerie from './galerie.js';
import * as store from './store.js';
import { load, thumbOf } from './film.js';
import { $, hydrate, toast } from './ui.js';
import { move, leaves } from './bewegung.js';

const VIEWS = { start: 'start', cam: 'cam', roll: 'rollv', viewer: 'viewer', dark: 'dark' };
let turn = 0, self = null;
// Ansicht wechseln: Die obere blendet ein oder aus, die untere bleibt so lange liegen. own: Die Ansicht bewegt sich selbst und meldet, wenn sie fertig ist.
function show(v, own) {
  const a = $(VIEWS[document.body.dataset.view]), b = $(VIEWS[v]), me = ++turn; if (v !== 'cam') { regler.tray(false); cam.stop(); }
  for (const id of Object.values(VIEWS)) if ($(id) !== a) $(id).hidden = $(id) !== b; b.hidden = b.inert = false; document.body.dataset.view = v; if (a === b || a.hidden) return Promise.resolve();
  a.inert = true; const over = a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING, m = own ? null : over ? move(b, [{ opacity: 0 }, {}], 420) : move(a, [{}, { opacity: 0 }], 340, leaves);
  return (own || m.done).then(() => { if (me === turn) { a.hidden = true; a.inert = false; } m?.cancel(); });
}
// Beim Wegziehen eines Fotos schimmert schon durch, wohin es geht
function peek(v, on) { const e = $(VIEWS[v]); if (v !== document.body.dataset.view) { e.hidden = !on; e.inert = on; } }
const toCam = own => { badge(); galerie.warm(idle); self = own; cam.start(); self = null; };

// Rundes Bild unten links: die letzte Aufnahme. Darüber der Pfeil mit der Zahl der Aufnahmen, die noch nicht in der Fotos-App sind.
async function count() { const n = (await galerie.news()).length, b = $('keep'); b.hidden = !n; b.querySelector('b').textContent = n > 99 ? '99+' : n; b.setAttribute('aria-label', n === 1 ? 'Eine neue Aufnahme in Fotos sichern' : `${n} neue Aufnahmen in Fotos sichern`); $('bubKeep').hidden = !n || store.pref.get('erklaert', false); }
async function badge(src) { count(); if (!src) { const t = (await store.all())[0]?.thumb; src = t && await load(t).catch(() => null); } const x = $('roll').querySelector('canvas').getContext('2d'), N = 132; x.clearRect(0, 0, N, N); if (src) { const w = src.naturalWidth || src.width, h = src.naturalHeight || src.height, q = Math.min(w, h); x.drawImage(src, (w - q) / 2, (h - q) / 2, q, q, 0, 0, N, N); } }
const idle = () => !cam.state.busy && !cam.state.work && !document.hidden && document.body.dataset.view === 'cam'; let saving = null;
function onShot(...a) { const p = saving = keep(...a).finally(() => { if (saving === p) saving = null; }); return p; }
async function keep(s, src, edit, later) { // later: Die Unschärfe fehlt noch, gleich kommt dieselbe Aufnahme fertig
  navigator.storage?.persist?.().catch(() => { }); const t = await thumbOf(s, src); const again = !!s.thumb; s.thumb = t.blob; s.pending = !!later; galerie.forget(s.id); const r = $('roll'); if (!again) { r.classList.remove('bump'); void r.offsetWidth; r.classList.add('bump'); } badge(t.canvas);
  if (!await store.put(s) && !keep.told) { keep.told = true; toast('Speicher voll oder gesperrt. Sichere deine Aufnahmen gleich.'); } count(); if (edit) return dark.open(s);
  // Sofort sichern geht nur kurz nach dem Tippen auf den Auslöser. Klappt es nicht, bleibt die Aufnahme beim Pfeil liegen.
  if (cam.set.save && !later && (!s.auto || galerie.DIRECT) && await galerie.save([s], true)) count(); if (!later) galerie.warm(idle);
}

/* Foto statt Live-Kamera */
async function useFile(input) { const f = input.files?.[0]; input.value = ''; if (!f) return; try { cam.startStill(await load(f)); } catch { toast('Dieses Bild kann der Browser nicht öffnen.'); } }
for (const id of ['shoot', 'pickfile', 'import']) $(id).onchange = e => useFile(e.target);
$('sample').onclick = async () => { const i = new Image(); i.src = 'img/beispiel.jpg'; await i.decode(); cam.startStill(i); };

if ('serviceWorker' in navigator) {
  const sw = navigator.serviceWorker, old = !!sw.controller; sw.register('sw.js').catch(() => { });
  if (old) sw.addEventListener('controllerchange', () => toast('Eine neue Version ist da. Sie gilt ab dem nächsten Start.'));
}

hydrate(); regler.init({ settings: () => prefs.open() }); prefs.init({ badge });
cam.init({ show: v => show(v, self), shot: onShot, tray: regler.tray, changed: regler.changed }); viewer.init({ show, peek, cam: toCam, edit: dark.open, badge });
dark.init({ show, contain: viewer.contain, view: (s, from, r) => viewer.open(s.id, from, r), saved: s => { galerie.forget(s.id); badge(); } });
$('keep').onclick = async () => { await settled(); if (await galerie.save()) count(); $('video').play().catch(() => { }); };
$('go').onclick = () => { store.pref.set('seen2', true); cam.start(); }; document.querySelector('[data-privacy]').onclick = () => prefs.open('privacy');
// Gleich nach dem Auslösen angetippt: erst fertig sichern, dann zeigen
const settled = async () => { for (let i = 0; i < 200 && (cam.state.busy || cam.state.work || saving); i++) await new Promise(r => setTimeout(r, 50)); };
$('roll').onclick = async () => { await settled(); viewer.open(); }; $('flip').onclick = () => { cam.flip(); move($('flip').querySelector('svg'), [{ rotate: '0deg' }, { rotate: '-180deg' }], 620); }; $('picX').onclick = () => cam.start(); badge();
// Der Willkommen-Bildschirm kommt nur beim ersten Mal
if (store.pref.get('seen2', false)) cam.start(); else show('start');
setTimeout(() => galerie.warm(idle), 6000);
