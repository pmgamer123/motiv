// Bearbeiten: Looks, Regler, Effekte, Rahmen, Zuschnitt und Sichern.
import { Lab, FILMS, SLIDERS, FRAMES, LOOK0, film, read, write, mount, toBlob } from './film.js';
import { RATIOS, eyes, lens, aura } from './camera.js';
import { saliency, horizon } from './vision.js';
import { cropSize } from './compose.js';
import { auge, load as loadAuge } from './auge.js';
import { search } from './suche.js';
import * as store from './store.js';

const $ = id => document.getElementById(id);
const TABS = [['looks', 'Looks'], ['anpassen', 'Anpassen'], ['effekte', 'Effekte'], ['rahmen', 'Rahmen']];
let lab = null, shot = null, small = null, tab = 'looks', param = { anpassen: 'exp', effekte: 'grain' }, before = false, raf = 0, saveT = 0, hooks = {}, token = 0;

export const load = blob => new Promise((ok, no) => { const u = URL.createObjectURL(blob), i = new Image(); i.onload = () => { ok(i); setTimeout(() => URL.revokeObjectURL(u), 4000); }; i.onerror = () => { URL.revokeObjectURL(u); no(new Error('Bild')); }; i.src = u; });
const shrink = (img, max) => { const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height, k = Math.min(1, max / Math.max(w, h)), c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); return c; };

// Gedrehter Ausschnitt muss im Bild bleiben
function keepIn() {
  const c = shot.crop, W = shot.w, H = shot.h, a = Math.abs((shot.rot || 0) * Math.PI / 180), co = Math.cos(a), si = Math.sin(a);
  let w = c.w * W / 2, h = c.h * H / 2; const cx = c.x + c.w / 2, cy = c.y + c.h / 2, k = Math.min(1, W / 2 / (co * w + si * h), H / 2 / (si * w + co * h)); w *= k; h *= k;
  const ex = (co * w + si * h) / W, ey = (si * w + co * h) / H, x = Math.min(1 - ex, Math.max(ex, cx)), y = Math.min(1 - ey, Math.max(ey, cy));
  shot.crop = { x: x - w / W, y: y - h / H, w: 2 * w / W, h: 2 * h / H };
}
function draw() {
  cancelAnimationFrame(raf); raf = requestAnimationFrame(() => {
    if (!shot || !small) return; const d = Math.min(2, devicePixelRatio || 1), e = $('easel'), cut = tab === 'schnitt';
    const s = before ? { ...shot, look: { ...LOOK0, seed: shot.look.seed } } : cut ? { ...shot, look: { ...shot.look, frame: 'keiner', date: false } } : shot;
    mount(lab.render(s, Math.min(1600, Math.max(e.clientWidth, e.clientHeight) * d)), s, $('photo')); fit();
    $('grid3').hidden = !cut; if (cut) { const r = $('photo').getBoundingClientRect(), q = e.getBoundingClientRect(); Object.assign($('grid3').style, { left: r.left - q.left + 'px', top: r.top - q.top + 'px', width: r.width + 'px', height: r.height + 'px' }); }
  });
}
function fit() { const c = $('photo'), e = $('easel'), W = e.clientWidth - 62, H = e.clientHeight - 12, k = Math.min(W / c.width, H / c.height); c.style.width = c.width * k + 'px'; c.style.height = c.height * k + 'px'; }
function changed() { draw(); clearTimeout(saveT); saveT = setTimeout(save, 450); }
async function save() { clearTimeout(saveT); saveT = 0; if (!shot || !small) return; const s = shot; s.thumb = await toBlob(mount(lab.render(s, 420), s), .85); await store.put(s); }
// Kleines Bild direkt nach der Aufnahme
export async function quickThumb(s, src) { const c = document.createElement('canvas'), w = s.crop.w * src.width, h = s.crop.h * src.height, k = Math.min(1, 420 / Math.max(w, h)); c.width = Math.round(w * k); c.height = Math.round(h * k); c.getContext('2d').drawImage(src, s.crop.x * src.width, s.crop.y * src.height, w, h, 0, 0, c.width, c.height); return { blob: await toBlob(c, .85), canvas: c }; }

export async function open(s) {
  const my = ++token; shot = s; small = null; before = false; hooks.show('dark'); $('photo').width = $('photo').height = 1; $('tool').replaceChildren();
  try { lab ??= new Lab(); } catch (e) { console.warn(e); $('tool').textContent = 'Dieser Browser kann Looks nicht anzeigen (kein WebGL 2).'; return; }
  document.fonts?.load('20px "Instrument Serif"'); document.fonts?.load('700 20px "Courier Prime"');
  let img; try { img = await load(s.blob); } catch { hooks.toast('Das Foto lässt sich nicht öffnen.'); return hooks.roll(); } if (my !== token) return;
  small = shrink(img, 1800); s.w = img.naturalWidth; s.h = img.naturalHeight; lab.source(small); aura(small, small.width, small.height); go('looks'); saveT = setTimeout(save, 450);
}
export async function close() { if (saveT) await save(); token++; shot = small = null; }

/* ---------- Werkzeuge ---------- */
const el = (t, p = {}, ...k) => { const e = document.createElement(t); for (const [a, v] of Object.entries(p)) a in e && a !== 'list' ? e[a] = v : e.setAttribute(a, v); e.append(...k); return e; };
const seen = () => store.pref.get('tabs', ['looks']);
function go(id) { tab = id; if (id !== 'schnitt' && !seen().includes(id)) store.pref.set('tabs', [...seen(), id]); tabs(); tool(); draw(); }
function tabs() {
  const T = $('tabs'); if (!T.children.length) for (const [id, n] of TABS) { const b = el('button', { textContent: n, onclick: () => go(id) }); b.setAttribute('role', 'tab'); b.dataset.t = id; T.append(b); }
  let cur = null; T.querySelectorAll('button').forEach(b => { const on = b.dataset.t === tab; b.setAttribute('aria-selected', on); b.classList.toggle('new', !seen().includes(b.dataset.t)); if (on) cur = b; });
  lens(T, cur); T.classList.toggle('none', !cur); $('dkCut').setAttribute('aria-pressed', tab === 'schnitt'); $('coach').hidden = tab !== 'looks' || seen().includes('anpassen');
}
function slider(name, min, max, val, on, text = v => String(Math.round(v * 100)).replace('-', '−')) { const out = el('output', { textContent: text(val) }), r = el('input', { type: 'range', min, max, step: max > 1 ? .1 : .01 }); r.value = val; r.setAttribute('aria-label', name); r.oninput = () => { let v = +r.value; if (min < 0 && Math.abs(v) < .035 * max) v = 0; out.textContent = text(v); on(v); }; return el('div', { className: 'slide' }, el('span', { textContent: name }), r, out); }
const chip = (t, on, f, set) => { const b = el('button', { className: 'chip' + (set ? ' set' : ''), textContent: t, onclick: f }); b.setAttribute('aria-pressed', !!on); return b; };
const ICON = '<svg viewBox="0 0 24 24"><path d="M3 6h11M18 6h3M3 12h3M10 12h11M3 18h11M18 18h3"/><circle cx="16" cy="6" r="2"/><circle cx="8" cy="12" r="2"/><circle cx="16" cy="18" r="2"/></svg>';

function tool() {
  const T = $('tool'), k = shot.look; T.replaceChildren(); T.dataset.tab = tab;
  if (tab === 'looks') looks(T, k);
  else if (tab === 'anpassen' || tab === 'effekte') {
    const L = SLIDERS[tab].filter(([i]) => !(i === 'str' && k.film === 'natur') && !(i === 'sat' && film(k.film).bw)), cur = L.find(x => x[0] === param[tab]) || L[0], s = el('div', { className: 'strip' });
    const val = x => x[0] === 'str' ? k.str : read(k, x), mine = x => x[0] === 'str' ? k.str !== 1 : Math.abs(k[x[0]]) > .004;
    T.append(slider(cur[1], cur[2], cur[3], val(cur), v => { if (cur[0] === 'str') k.str = v; else write(k, cur, v); changed(); s.querySelector('[aria-pressed=true]').classList.toggle('set', mine(cur)); }));
    L.forEach(x => s.append(chip(x[1], x === cur, () => { param[tab] = x[0]; const at = s.scrollLeft; tool(); $('tool').querySelector('.strip').scrollLeft = at; }, mine(x))));
    if (tab === 'effekte') s.append(chip('Neu würfeln', false, () => { k.seed = 1 + Math.floor(Math.random() * 90); changed(); })); else s.append(chip('Zurücksetzen', false, () => { for (const [i] of SLIDERS.anpassen) k[i] = LOOK0[i]; tool(); changed(); }));
    T.append(s);
  } else if (tab === 'schnitt') {
    T.append(slider('Gerade', -15, 15, shot.rot || 0, v => { shot.rot = v; keepIn(); changed(); }, v => v.toFixed(1).replace('.', ',') + '°'));
    const s = el('div', { className: 'strip' }), cur = shot.crop.w * shot.w / (shot.crop.h * shot.h);
    s.append(chip('Vorschlag', false, refind)); for (const [n, v] of Object.entries(RATIOS)) s.append(chip(n, Math.abs(cur - v) < .01, () => { ratio(v); tool(); changed(); })); s.append(chip('Spiegeln', shot.flip, () => { shot.flip = !shot.flip; tool(); changed(); })); T.append(s);
  } else {
    const i = el('input', { placeholder: 'Ein Satz dazu', maxLength: 40, value: k.text, autocomplete: 'off', enterKeyHint: 'done' }); i.setAttribute('aria-label', 'Bildunterschrift'); i.oninput = () => { k.text = i.value; if (k.text && !['weiss', 'sofort'].includes(k.frame)) { k.frame = 'sofort'; marks(); } changed(); }; i.onkeydown = e => e.key === 'Enter' && i.blur();
    T.append(el('div', { className: 'cap' }, i, chip('Datum', k.date, e => { k.date = !k.date; e.currentTarget.setAttribute('aria-pressed', k.date); changed(); })));
    const s = el('div', { className: 'strip' }); FRAMES.forEach(([id, n]) => { const c = chip(n, k.frame === id, () => { k.frame = id; marks(); changed(); }); c.dataset.r = id; s.append(c); }); const marks = () => s.querySelectorAll('[data-r]').forEach(c => c.setAttribute('aria-pressed', c.dataset.r === k.frame)); T.append(s);
  }
}
// Karussell: Der Look in der Mitte ist gewählt. Noch mal tippen öffnet seine Regler.
function looks(T, k) {
  const s = el('div', { className: 'looks' }), cards = FILMS.map(f => { const b = el('button', { className: 'look', title: f.note }, el('span', { className: 'pic' }, el('canvas', { width: 156, height: 204 })), el('em', { textContent: f.name })); b.querySelector('.pic').insertAdjacentHTML('beforeend', ICON); b.onclick = () => f.id === k.film ? go('anpassen') : to(b, 'smooth'); b.dataset.f = f.id; return b; });
  const mark = () => cards.forEach(b => b.setAttribute('aria-pressed', b.dataset.f === k.film)), to = (b, behavior) => s.scrollTo({ left: b.offsetLeft + b.offsetWidth / 2 - s.clientWidth / 2, behavior });
  const pick = () => { const m = s.scrollLeft + s.clientWidth / 2, d = b => Math.abs(b.offsetLeft + b.offsetWidth / 2 - m), b = cards.reduce((a, c) => d(c) < d(a) ? c : a); if (b.dataset.f !== k.film && shot?.look === k) { k.film = b.dataset.f; k.str = 1; mark(); changed(); } };
  s.append(...cards); T.append(s); mark(); to(cards.find(b => b.dataset.f === k.film), 'instant'); requestAnimationFrame(() => s.addEventListener('scroll', pick, { passive: true }));
  // Vorschaubilder nacheinander, damit der Wechsel nicht stockt
  const my = token, c = shot.crop, W = c.w * shot.w, H = c.h * shot.h, q = Math.min(W, H * 156 / 204), w = q / shot.w, h = q * 204 / 156 / shot.h, crop = { x: c.x + (c.w - w) / 2, y: c.y + (c.h - h) / 2, w, h };
  const order = [...cards].sort((a, b) => Math.abs(cards.indexOf(a) - cards.findIndex(x => x.dataset.f === k.film)) - Math.abs(cards.indexOf(b) - cards.findIndex(x => x.dataset.f === k.film)));
  const next = () => { const b = order.shift(); if (!b || my !== token || !s.isConnected) return; b.querySelector('canvas').getContext('2d').drawImage(lab.render({ ...shot, crop, look: { ...k, film: b.dataset.f, str: 1, leak: 0, dust: 0 } }, 204), 0, 0, 156, 204); b.classList.add('on'); setTimeout(next, 8); }; setTimeout(next, 60);
}
function ratio(v) { const c = shot.crop, W = c.w * shot.w, H = c.h * shot.h, A = W * H, w = Math.sqrt(A * v), h = w / v, cx = c.x + c.w / 2, cy = c.y + c.h / 2; shot.crop = { x: cx - w / 2 / shot.w, y: cy - h / 2 / shot.h, w: w / shot.w, h: h / shot.h }; keepIn(); }
// Die Bild-KI noch einmal über das ganze Foto schicken
let turn = 0, foundFor = null, found = [], searching = false;
async function refind(e) {
  if (searching) return; searching = true; const s = shot, b = e.currentTarget, v = s.crop.w * s.w / (s.crop.h * s.h), key = s.id + v.toFixed(2), F = cropSize(s.w / s.h, v, 1), o = { x: (1 - F.w) / 2, y: (1 - F.h) / 2 };
  try {
    if (foundFor !== key) {
      b.textContent = 'Moment …'; if (!auge.ready && !await loadAuge()) return hooks.toast('Die Bild-KI ist gerade nicht geladen.');
      const c = document.createElement('canvas'); c.width = 768; c.height = Math.round(768 / v); c.getContext('2d').drawImage(small, o.x * small.width, o.y * small.height, F.w * small.width, F.h * small.height, 0, 0, c.width, c.height);
      const r = await search(c, () => { eyes.grab(c, c.width, c.height); const st = eyes.stats(null); return { Ao: v, faces: eyes.detectFaces() || [], objects: eyes.detectObjects() || [], sal: saliency(st), horizon: horizon(st), st }; }).end; found = []; turn = 0; foundFor = key;
      for (const q of r?.list || []) if (found.length < 4 && q.j.dull < .5 && !found.some(f => Math.abs(f.x - q.crop.x) + Math.abs(f.y - q.crop.y) + Math.abs(f.w - q.crop.w) < .22)) found.push(q.crop);
    }
    if (s !== shot || tab !== 'schnitt') return; if (!found.length) return hooks.toast('Hier passt das ganze Bild am besten.');
    const q = found[turn++ % found.length]; s.rot = 0; s.crop = { x: o.x + q.x * F.w, y: o.y + q.y * F.h, w: q.w * F.w, h: q.h * F.h }; keepIn(); tool(); changed();
  } catch (e2) { console.warn(e2); } finally { searching = false; if (b.isConnected) b.textContent = 'Vorschlag'; }
}

/* ---------- Sichern ---------- */
async function done() {
  const b = $('dkSave'), t = b.querySelector('span'); b.disabled = true; t.textContent = 'Moment …';
  try {
    if (saveT) await save(); const s = shot, img = await load(s.blob); lab.source(img); const out = mount(lab.render(s, 4096), s), blob = await toBlob(out, .95); out.width = out.height = 1; if (small) lab.source(small); draw();
    const d = new Date(s.ts), p = n => String(n).padStart(2, '0'), name = `Motiv_${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}.jpg`;
    const u = URL.createObjectURL(blob), file = new File([blob], name, { type: 'image/jpeg' }), can = navigator.canShare?.({ files: [file] });
    const kids = [el('img', { className: 'final', src: u, alt: 'Fertiges Foto' })];
    if (can) kids.push(el('button', { className: 'pill', textContent: 'In Fotos sichern oder teilen', onclick: () => navigator.share({ files: [file] }).then(() => hooks.toast('Erledigt')).catch(() => { }) }), el('p', { className: 'fine', textContent: 'Tippe im nächsten Fenster auf „Bild sichern“.' }));
    else kids.push(el('button', { className: 'pill', textContent: 'Foto herunterladen', onclick: () => el('a', { href: u, download: name }).click() }), el('p', { className: 'fine', textContent: 'Oder halte das Bild gedrückt und sichere es in deinen Fotos.' }));
    kids.push(el('button', { className: 'pill ghost', textContent: 'Nächstes Foto', onclick: async () => { hooks.close(); await close(); hooks.cam(); } }));
    hooks.sheet(kids, () => setTimeout(() => URL.revokeObjectURL(u), 1000));
  } catch (e) { console.warn(e); hooks.toast('Das hat nicht geklappt. Versuch es noch mal.'); }
  b.disabled = false; t.textContent = 'Fertig';
}

export function init(h) {
  hooks = h; $('dkSave').onclick = done; $('dkBack').onclick = async () => { await close(); hooks.cam(); }; $('dkCut').onclick = () => go(tab === 'schnitt' ? 'looks' : 'schnitt'); $('coach').onclick = () => go('anpassen');
  let sure = 0; $('dkDel').onclick = async () => { if (!shot) return; if (Date.now() - sure > 3000) { sure = Date.now(); return hooks.toast('Zum Löschen noch mal tippen'); } sure = 0; const id = shot.id; clearTimeout(saveT); saveT = 0; token++; shot = small = null; await store.del(id); hooks.cam(); };
  new ResizeObserver(() => shot && small && draw()).observe($('easel'));
  // Finger auf dem Bild: halten zeigt das Original, beim Zuschneiden schieben und zoomen
  const E = $('easel'), P = new Map(); let d0 = 0, c0 = null, hold = 0;
  E.addEventListener('pointerdown', e => { if (!shot || e.target.closest('button')) return; if (tab !== 'schnitt') { hold = setTimeout(() => { before = true; draw(); }, 160); return; } E.setPointerCapture(e.pointerId); P.set(e.pointerId, { x: e.clientX, y: e.clientY }); c0 = { ...shot.crop }; d0 = 0; });
  E.addEventListener('pointermove', e => { const o = P.get(e.pointerId); if (!o || !shot) return; const n = { x: e.clientX, y: e.clientY }, r = $('photo').getBoundingClientRect(), q = shot.crop;
    if (P.size === 1) { let dx = (n.x - o.x) / r.width * q.w * shot.w, dy = (n.y - o.y) / r.height * q.h * shot.h; if (shot.flip) dx = -dx; const a = (shot.rot || 0) * Math.PI / 180; q.x -= (Math.cos(a) * dx - Math.sin(a) * dy) / shot.w; q.y -= (Math.sin(a) * dx + Math.cos(a) * dy) / shot.h; }
    P.set(e.pointerId, n); if (P.size === 2) { const [a, b] = [...P.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (!d0) { d0 = d; c0 = { ...q }; } const k = Math.min(1 / Math.max(c0.w, c0.h) * 1.0001, Math.max(.12 / Math.min(c0.w, c0.h), d0 / d)), cx = c0.x + c0.w / 2, cy = c0.y + c0.h / 2; shot.crop = { x: cx - c0.w * k / 2, y: cy - c0.h * k / 2, w: c0.w * k, h: c0.h * k }; }
    keepIn(); changed(); });
  const up = e => { clearTimeout(hold); if (before) { before = false; draw(); } P.delete(e.pointerId); d0 = 0; }; for (const n of ['pointerup', 'pointercancel', 'pointerleave']) E.addEventListener(n, up);
  E.addEventListener('wheel', e => { if (tab !== 'schnitt' || !shot) return; e.preventDefault(); const c = shot.crop, k = Math.min(1 / Math.max(c.w, c.h), Math.max(.12 / Math.min(c.w, c.h), Math.exp(e.deltaY * .0015))); shot.crop = { x: c.x + c.w * (1 - k) / 2, y: c.y + c.h * (1 - k) / 2, w: c.w * k, h: c.h * k }; keepIn(); changed(); }, { passive: false });
}
