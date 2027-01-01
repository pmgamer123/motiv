import * as cam from './camera.js';
import * as dark from './darkroom.js';
import * as store from './store.js';

const $ = id => document.getElementById(id), VIEWS = { start: 'start', cam: 'cam', roll: 'rollv', dark: 'dark' };
function show(v) { for (const [k, id] of Object.entries(VIEWS)) $(id).hidden = k !== v; document.body.dataset.view = v; if (v !== 'cam') cam.stop(); }
let tT = 0; function toast(t) { const e = $('toast'); e.textContent = t; e.classList.add('on'); clearTimeout(tT); tT = setTimeout(() => e.classList.remove('on'), 2200); }
const dlg = $('sheet'); let onClose = null;
function sheet(kids, closed) { $('sheetBody').replaceChildren(...kids); if (closed || !dlg.open) onClose = closed; if (!dlg.open) dlg.showModal(); dlg.scrollTop = 0; $('sheetBody').querySelectorAll('[data-close]').forEach(b => b.onclick = () => dlg.close()); }
dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); }); dlg.addEventListener('close', () => { onClose?.(); onClose = null; });
const info = () => sheet([...$('t-info').content.cloneNode(true).children]);
document.addEventListener('click', e => { if (e.target.closest('[data-sheet]')) info(); });
const el = (t, p = {}, ...k) => { const e = Object.assign(document.createElement(t), p); e.append(...k); return e; };

/* Einstellungen */
const TEXT = (n, d) => el('span', {}, el('b', { textContent: n }), ...(d ? [el('small', { textContent: d })] : []));
function toggle(k, n, d) { const b = el('button', { className: 'opt' }, TEXT(n, d), el('i')); const on = () => b.setAttribute('aria-checked', cam.set[k]); b.setAttribute('role', 'switch'); b.onclick = () => { cam.setting(k, !cam.set[k]); on(); }; on(); return b; }
function choice(n, list, cur, pick) { const g = el('div', { className: 'pick' }, ...list.map(([v, t]) => { const b = el('button', { textContent: t }); b.setAttribute('aria-pressed', v === cur); b.onclick = () => { g.querySelectorAll('button').forEach(q => q.setAttribute('aria-pressed', q === b)); pick(v); }; return b; })); return el('div', { className: 'opt' }, TEXT(n), g); }
const group = (t, ...k) => [el('h3', { textContent: t }), el('div', { className: 'group' }, ...k)];
function settings() {
  let front = cam.state.front;
  sheet([el('h2', { textContent: 'Einstellungen' }),
    ...group('Auslösen', toggle('auto', 'Selbst auslösen', 'Sucht und fotografiert allein, sobald das Motiv ruhig in der Mitte ist.'), toggle('strict', 'Nur gute Motive', 'Ist nichts Gutes zu sehen, gibt es kein Foto.'), choice('Selbstauslöser', [[0, 'Aus'], [3, '3 s'], [10, '10 s']], cam.set.timer, v => cam.setting('timer', v))),
    ...group('Suchen', toggle('find', 'Ohne Tippen suchen', 'Die Suche startet von selbst.'), toggle('zoom', 'Selbst heranzoomen', 'Sobald das Motiv in der Mitte ist.')),
    ...group('Kamera', choice('Kamera', [[false, 'Hinten'], [true, 'Vorne']], front, v => { if (v !== front) { front = v; cam.flip(); } }), toggle('mirror', 'Selfies spiegeln'), toggle('grid', 'Raster'), toggle('level', 'Wasserwaage'), toggle('sound', 'Töne')),
    ...group('Nach dem Foto', toggle('edit', 'Gleich bearbeiten'), toggle('look', 'Look selbst aussuchen', 'Passend zum Motiv, mit Büttenrand.'), toggle('date', 'Datum ins Bild')),
    el('button', { className: 'link', textContent: 'Was passiert mit meinen Bildern?', onclick: info }), el('button', { className: 'pill', textContent: 'Fertig', onclick: () => dlg.close() })], cam.resume);
}
function formats() { sheet([el('h2', { textContent: 'Bildformat' }), el('div', { className: 'formats' }, ...cam.LIVE.map(r => { const i = el('i'); i.style.aspectRatio = r.replace(':', '/'); const b = el('button', { onclick: () => { dlg.close(); cam.ratio(r); } }, i, el('span', { textContent: r })); b.setAttribute('aria-pressed', r === cam.state.ratio); return b; }))]); }

/* Fotos */
let urls = [];
async function badge(src) { if (!src) { const t = (await store.all())[0]?.thumb; src = t && await dark.load(t).catch(() => null); } const x = $('roll').querySelector('canvas').getContext('2d'), N = 132; x.clearRect(0, 0, N, N); if (src) { const w = src.naturalWidth || src.width, h = src.naturalHeight || src.height, q = Math.min(w, h); x.drawImage(src, (w - q) / 2, (h - q) / 2, q, q, 0, 0, N, N); } }
async function roll() {
  show('roll'); const list = await store.all(), g = $('grid'); urls.forEach(u => URL.revokeObjectURL(u)); urls = [];
  if (!list.length) g.replaceChildren(el('div', { className: 'empty' }, el('h2', { textContent: 'Noch keine Fotos' }), el('p', { textContent: 'Such dir ein Motiv und drück ab.' }), el('button', { className: 'pill', textContent: 'Zur Kamera', onclick: toCam })));
  else g.replaceChildren(...list.map(s => { const u = URL.createObjectURL(s.thumb || s.blob); urls.push(u); return el('button', { onclick: () => dark.open(s) }, el('img', { src: u, alt: s.label, loading: 'lazy' })); }));
  $('rollNote').textContent = list.length ? (await store.persistent() ? 'Die Fotos liegen nur in dieser App. Sichere, was du behalten willst.' : 'Dieser Browser speichert nichts dauerhaft. Sichere deine Fotos, bevor du schließt.') : '';
}
const toCam = () => { badge(); cam.start(); };
async function onShot(s, src, edit) {
  navigator.storage?.persist?.().catch(() => { });
  const t = await dark.quickThumb(s, src); s.thumb = t.blob; if (!await store.put(s) && !onShot.told) { onShot.told = true; toast('Speicher voll oder gesperrt. Sichere deine Fotos gleich.'); }
  const r = $('roll'); r.classList.remove('bump'); void r.offsetWidth; r.classList.add('bump'); await badge(t.canvas); if (edit) dark.open(s);
}

/* Foto statt Live-Kamera */
async function useFile(input) { const f = input.files?.[0]; input.value = ''; if (!f) return; try { cam.startStill(await dark.load(f)); } catch { toast('Dieses Bild kann der Browser nicht öffnen.'); } }
for (const id of ['shoot', 'pickfile', 'import']) $(id).onchange = e => useFile(e.target);
$('sample').onclick = async () => { const i = new Image(); i.src = 'img/beispiel.jpg'; await i.decode(); cam.startStill(i); };

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { });

/* Start */
cam.init({ show, shot: onShot }); dark.init({ show, toast, sheet, roll, cam: toCam, close: () => dlg.close() });
$('go').onclick = () => { store.pref.set('seen2', true); cam.start(); };
$('roll').onclick = roll; $('rollBack').onclick = toCam; $('menu').onclick = settings; $('ratio').onclick = formats;
badge();
// Der Willkommen-Bildschirm kommt nur beim ersten Mal
if (store.pref.get('seen2', false)) cam.start(); else show('start');
