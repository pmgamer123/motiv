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

const VIEWS = { start: 'start', cam: 'cam', roll: 'rollv', viewer: 'viewer', dark: 'dark' };
function show(v) { for (const [k, id] of Object.entries(VIEWS)) $(id).hidden = k !== v; document.body.dataset.view = v; if (v !== 'cam') { regler.tray(false); cam.stop(); } }
const toCam = () => { badge(); cam.start(); };

// Rundes Bild unten links: die letzte Aufnahme. Darüber der Pfeil mit der Zahl der Aufnahmen, die noch nicht in der Fotos-App sind.
async function count() { const n = (await galerie.news()).length, b = $('keep'); b.hidden = !n; b.querySelector('b').textContent = n > 99 ? '99+' : n; b.setAttribute('aria-label', n === 1 ? 'Eine neue Aufnahme in Fotos sichern' : `${n} neue Aufnahmen in Fotos sichern`); $('bubKeep').hidden = !n || store.pref.get('erklaert', false); }
async function badge(src) { count(); if (!src) { const t = (await store.all())[0]?.thumb; src = t && await load(t).catch(() => null); } const x = $('roll').querySelector('canvas').getContext('2d'), N = 132; x.clearRect(0, 0, N, N); if (src) { const w = src.naturalWidth || src.width, h = src.naturalHeight || src.height, q = Math.min(w, h); x.drawImage(src, (w - q) / 2, (h - q) / 2, q, q, 0, 0, N, N); } }
let saving = null;
function onShot(...a) { const p = saving = keep(...a).finally(() => { if (saving === p) saving = null; }); return p; }
async function keep(s, src, edit, later) { // later: Die Unschärfe fehlt noch, gleich kommt dieselbe Aufnahme fertig
  navigator.storage?.persist?.().catch(() => { }); const t = await thumbOf(s, src); s.thumb = t.blob; const r = $('roll'); r.classList.remove('bump'); void r.offsetWidth; r.classList.add('bump'); await badge(t.canvas);
  if (!await store.put(s) && !keep.told) { keep.told = true; toast('Speicher voll oder gesperrt. Sichere deine Aufnahmen gleich.'); } count(); if (edit) return dark.open(s);
  // Sofort sichern geht nur kurz nach dem Tippen auf den Auslöser. Klappt es nicht, bleibt die Aufnahme beim Pfeil liegen.
  if (cam.set.save && !later && (!s.auto || galerie.DIRECT) && await galerie.save([s], true)) count();
}

/* Foto statt Live-Kamera */
async function useFile(input) { const f = input.files?.[0]; input.value = ''; if (!f) return; try { cam.startStill(await load(f)); } catch { toast('Dieses Bild kann der Browser nicht öffnen.'); } }
for (const id of ['shoot', 'pickfile', 'import']) $(id).onchange = e => useFile(e.target);
$('sample').onclick = async () => { const i = new Image(); i.src = 'img/beispiel.jpg'; await i.decode(); cam.startStill(i); };

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { });

hydrate(); regler.init({ settings: () => prefs.open() }); prefs.init({ badge });
cam.init({ show, shot: onShot, tray: regler.tray, changed: regler.changed }); viewer.init({ show, cam: toCam, edit: dark.open, badge });
dark.init({ show, view: (s, from) => viewer.open(s.id, from), saved: s => { galerie.forget(s.id); badge(); } });
$('keep').onclick = async () => { await settled(); if (await galerie.save()) count(); $('video').play().catch(() => { }); };
$('go').onclick = () => { store.pref.set('seen2', true); cam.start(); }; document.querySelector('[data-privacy]').onclick = () => prefs.open('privacy');
// Gleich nach dem Auslösen angetippt: erst fertig sichern, dann zeigen
const settled = async () => { for (let i = 0; i < 200 && (cam.state.busy || cam.state.work || saving); i++) await new Promise(r => setTimeout(r, 50)); };
$('roll').onclick = async () => { await settled(); viewer.open(); }; $('flip').onclick = cam.flip; $('picX').onclick = () => cam.start(); badge();
// Der Willkommen-Bildschirm kommt nur beim ersten Mal
if (store.pref.get('seen2', false)) cam.start(); else show('start');
