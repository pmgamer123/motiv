import * as cam from './camera.js';
import * as dark from './darkroom.js';
import * as store from './store.js';
import * as ask from './ask.js';

const $ = id => document.getElementById(id), VIEWS = { start: 'start', cam: 'cam', roll: 'rollv', dark: 'dark' };
function show(v) { for (const [k, id] of Object.entries(VIEWS)) $(id).hidden = k !== v; document.body.dataset.view = v; if (v !== 'cam') cam.stop(); }
let tT = 0; function toast(t) { const e = $('toast'); e.textContent = t; e.classList.add('on'); clearTimeout(tT); tT = setTimeout(() => e.classList.remove('on'), 2200); }
const dlg = $('sheet'); let onClose = null;
function sheet(kids, closed) { $('sheetBody').replaceChildren(...kids); onClose = closed; if (!dlg.open) dlg.showModal(); dlg.scrollTop = 0; $('sheetBody').querySelectorAll('[data-close]').forEach(b => b.onclick = () => dlg.close()); }
dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); }); dlg.addEventListener('close', () => { onClose?.(); onClose = null; });
document.addEventListener('click', e => { const b = e.target.closest('[data-sheet]'); if (b) sheet([...$('t-' + b.dataset.sheet).content.cloneNode(true).children].filter(k => window.claude || !('claude' in k.dataset))); });
const el = (t, p = {}, ...k) => { const e = Object.assign(document.createElement(t), p); e.append(...k); return e; };

/* Rolle */
let filter = 'alle', urls = [];
async function badge(canvas) { const a = await store.all(), c = $('count'); c.hidden = !a.length; c.textContent = a.length > 99 ? '99+' : a.length; const x = $('roll').querySelector('canvas').getContext('2d'); let src = canvas; if (!src && a[0]?.thumb) src = await dark.load(a[0].thumb).catch(() => null); x.clearRect(0, 0, 96, 96); if (src) { const w = src.naturalWidth || src.width, h = src.naturalHeight || src.height, q = Math.min(w, h); x.drawImage(src, (w - q) / 2, (h - q) / 3, q, q, 0, 0, 96, 96); } }
async function roll() {
  show('roll'); const a = await store.all(), g = $('grid'); urls.forEach(u => URL.revokeObjectURL(u)); urls = [];
  const list = filter === 'beste' ? a.filter(s => s.score >= 70).sort((p, q) => q.score - p.score) : a;
  document.querySelectorAll('[data-filter]').forEach(b => b.setAttribute('aria-selected', b.dataset.filter === filter));
  if (!list.length) g.replaceChildren(el('div', { className: 'empty' }, el('h2', { textContent: a.length ? 'Noch kein Volltreffer.' : 'Noch nichts belichtet.' }), el('p', { textContent: a.length ? 'Hier landen Bilder, bei denen Licht, Schärfe und Ausschnitt zusammenpassen.' : 'Halt die Kamera irgendwohin, den Rest macht sie.' }), el('button', { className: 'pill', textContent: 'Zur Kamera', onclick: () => cam.start() })));
  else g.replaceChildren(...list.map(s => { const u = URL.createObjectURL(s.thumb || s.blob); urls.push(u); const b = el('button', { onclick: () => dark.open(s) }, el('img', { src: u, alt: s.label, loading: 'lazy' }), el('span', { textContent: s.look.text || s.label })); return b; }));
  $('rollNote').textContent = list.length ? (await store.persistent() ? 'Bilder liegen nur in diesem Browser. Sichere, was du behalten willst.' : 'Dieser Browser speichert nichts dauerhaft. Sichere deine Bilder, bevor du schließt.') : '';
}
async function onShot(s, src, still) {
  const t = await dark.quickThumb(s, src); s.thumb = t.blob; if (!await store.put(s) && !onShot.told) { onShot.told = true; toast('Speicher voll oder gesperrt. Sichere deine Bilder gleich.'); }
  const r = $('roll'); r.classList.remove('bump'); void r.offsetWidth; r.classList.add('bump'); await badge(t.canvas); if (still) dark.open(s);
}

/* Foto statt Live-Kamera */
async function useFile(input) { const f = input.files?.[0]; input.value = ''; if (!f) return; try { const img = await dark.load(f); await cam.startStill(img); } catch { toast('Dieses Bild kann der Browser nicht öffnen.'); } }
for (const id of ['shoot', 'pickfile', 'import']) $(id).onchange = e => useFile(e.target);
$('sample').onclick = async () => { const i = new Image(); i.src = 'img/beispiel.jpg'; await i.decode(); cam.startStill(i); };

/* Ideen */
let ctl = null;
$('ask').onclick = async () => {
  const snap = cam.snapshot(); if (!snap) return; ctl?.abort(); ctl = new AbortController(); const my = ctl;
  const head = el('h2', { textContent: 'Was steckt hier drin?' }), note = el('div', { className: 'wait' }, el('i'), el('span', { textContent: 'Ich schaue mir die Szene an. Das dauert ein paar Sekunden.' })), list = el('div', { className: 'ideas' });
  const local = snap.local.map(i => ({ title: i.shot.name, why: i.shot.note, say: '', crop: i.crop }));
  const draw = ideas => list.replaceChildren(...ideas.map(i => { const c = el('canvas', { width: 240, height: Math.round(240 / snap.Ao) }), k = snap.canvas; c.getContext('2d').drawImage(k, i.crop.x * k.width, i.crop.y * k.height, i.crop.w * k.width, i.crop.h * k.height, 0, 0, c.width, c.height); const P = [el('h3', { textContent: i.title }), el('p', { textContent: i.why })]; if (i.say) P.push(el('p', { textContent: i.say })); return el('button', { className: 'idea', onclick: () => { dlg.close(); cam.adopt(i, snap.st, c); } }, c, el('div', {}, ...P)); }));
  const has = await Promise.race([ask.ready, new Promise(r => setTimeout(r, 1500, false))]);
  const offline = t => { note.replaceChildren(el('span', { textContent: t })); if (!local.length) list.replaceChildren(el('p', { textContent: 'Halt die Kamera auf etwas mit mehr Kontrast und versuch es noch mal.' })); };
  sheet([head, note, list], () => my.abort()); draw(local);
  if (!has) return offline('Vorschläge direkt von deinem Gerät.');
  try {
    const blob = await new Promise(r => snap.canvas.toBlob(r, 'image/jpeg', .85)), r = await ask.ideas(blob, { ...snap, signal: my.signal }); if (my.signal.aborted) return;
    if (!r) return offline('Vorschläge direkt von deinem Gerät.'); if (r.scene) head.textContent = r.scene; note.replaceChildren(el('span', { textContent: 'Tipp auf eine Idee, ich führe dich hin.' })); draw(r.list);
  } catch (e) { if (e?.code !== 'cancelled' && !my.signal.aborted) { console.warn(e); offline((ask.why[e?.code] || 'Claude ist gerade nicht erreichbar.') + ' Hier sind Vorschläge von deinem Gerät.'); } }
};

// Offline nutzbar, wenn die App unter eigener Adresse läuft
if (!window.claude && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { });

/* Start */
cam.init({ show, shot: onShot }); dark.init({ show, toast, sheet, roll });
$('go').onclick = () => { store.pref.set('seen', true); cam.start(); };
$('roll').onclick = () => roll(); $('rollBack').onclick = () => cam.start();
document.querySelectorAll('[data-filter]').forEach(b => b.onclick = () => { filter = b.dataset.filter; roll(); });
badge();
// Nach dem Erlauben der Kamera lädt die Seite neu: dann direkt weitermachen
if (Date.now() - store.pref.get('wantcam', 0) < 90000) { store.pref.set('wantcam', 0); cam.start(); } else show('start');
