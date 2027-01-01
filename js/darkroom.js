// Dunkelkammer: entwickeln, nachbelichten, zuschneiden, rahmen, sichern.
import { Lab, FILMS, SLIDERS, FRAMES, LOOK0, mount, toBlob } from './film.js';
import { RATIOS, eyes } from './camera.js';
import { saliency, horizon } from './vision.js';
import { mainSubject, propose, cropSize } from './compose.js';
import * as store from './store.js';

const $ = id => document.getElementById(id), calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const TABS = [['film', 'Film'], ['licht', 'Licht'], ['spuren', 'Spuren'], ['schnitt', 'Schnitt'], ['rahmen', 'Rahmen']];
let lab = null, shot = null, small = null, tab = 'film', param = { licht: 'exp', spuren: 'grain' }, before = false, dev = 1, raf = 0, saveT = 0, hooks = {}, ratioKey = null, token = 0;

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
    mount(lab.render(s, Math.min(1600, Math.max(e.clientWidth, e.clientHeight) * d), dev), s, $('photo')); fit();
    $('grid3').hidden = !cut; if (cut) { const r = $('photo').getBoundingClientRect(), q = e.getBoundingClientRect(); Object.assign($('grid3').style, { left: r.left - q.left + 'px', top: r.top - q.top + 'px', width: r.width + 'px', height: r.height + 'px' }); }
  });
}
function fit() { const c = $('photo'), e = $('easel'), W = e.clientWidth - 32, H = e.clientHeight - 14, k = Math.min(W / c.width, H / c.height); c.style.width = c.width * k + 'px'; c.style.height = c.height * k + 'px'; }
function changed(thumbs) { draw(); clearTimeout(saveT); saveT = setTimeout(save, 450); if (thumbs) strip(); }
async function save() { clearTimeout(saveT); saveT = 0; if (!shot || !small) return; const s = shot; s.thumb = await thumb(s); await store.put(s); }
async function thumb(s) { return toBlob(mount(lab.render(s, 420, 1), s), .85); }
// Kleines Bild direkt nach der Aufnahme
export async function quickThumb(s, src) { const c = document.createElement('canvas'), w = s.crop.w * src.width, h = s.crop.h * src.height, k = Math.min(1, 420 / Math.max(w, h)); c.width = Math.round(w * k); c.height = Math.round(h * k); c.getContext('2d').drawImage(src, s.crop.x * src.width, s.crop.y * src.height, w, h, 0, 0, c.width, c.height); return { blob: await toBlob(c, .85), canvas: c }; }

export async function open(s) {
  const my = ++token; shot = s; small = null; before = false; ratioKey = null; hooks.show('dark'); $('photo').width = $('photo').height = 1;
  try { lab ??= new Lab(); } catch (e) { console.warn(e); $('tool').textContent = 'Dieser Browser kann die Dunkelkammer nicht anzeigen (kein WebGL 2).'; return; }
  document.fonts?.load('20px "Instrument Serif"'); document.fonts?.load('700 20px "Courier Prime"');
  const img = await load(s.blob); if (my !== token) return; small = shrink(img, 1800); s.w = img.naturalWidth; s.h = img.naturalHeight; lab.source(small); tab = 'film'; tabs(); tool();
  if (s.dev || calm) { dev = 1; draw(); s.dev = true; } else { // Bild taucht auf wie im Entwicklerbad
    const t0 = performance.now(), D = 2100; (function go() { if (my !== token) return; dev = Math.min(1, (performance.now() - t0) / D); const e = $('easel'); mount(lab.render(s, 900, dev), s, $('photo')); fit(); void e; if (dev < 1) requestAnimationFrame(go); else { s.dev = true; draw(); store.put(s); } })();
  }
}
export async function close() { if (saveT) await save(); token++; shot = small = null; }

/* ---------- Werkzeuge ---------- */
const el = (t, p = {}, ...k) => { const e = document.createElement(t); for (const [a, v] of Object.entries(p)) a in e && a !== 'list' ? e[a] = v : e.setAttribute(a, v); e.append(...k); return e; };
function tabs() { $('tabs').replaceChildren(...TABS.map(([id, n]) => { const b = el('button', { textContent: n, onclick: () => { tab = id; tabs(); tool(); draw(); } }); b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', id === tab); return b; })); }
function slider(id, name, min, max, val, on) { const out = el('output', { textContent: show(val) }), r = el('input', { type: 'range', id: 'r-' + id, min, max, step: .01, value: val }); function show(v) { return Math.round(v * 100); } r.setAttribute('aria-label', name); r.oninput = () => { let v = +r.value; if (min < 0 && Math.abs(v) < .035 * max) { v = 0; } out.textContent = max > 1 ? v.toFixed(1).replace('.', ',') + '°' : show(v); on(v); }; if (max > 1) out.textContent = val.toFixed(1).replace('.', ',') + '°'; r.ondblclick = () => { r.value = 0; r.oninput(); }; return el('div', { className: 'slide' }, el('span', { textContent: name }), r, out); }
const chip = (t, on, f, set) => { const b = el('button', { className: 'chip' + (set ? ' set' : ''), textContent: t, onclick: f }); b.setAttribute('aria-pressed', !!on); return b; };
function tool() {
  const T = $('tool'), k = shot.look; T.replaceChildren();
  if (tab === 'film') {
    if (k.film !== 'natur') T.append(slider('str', 'Stärke', 0, 1, k.str, v => { k.str = v; changed(); }));
    const s = el('div', { className: 'strip', id: 'films' }); FILMS.forEach(f => { const b = el('button', { className: 'film', title: f.note, onclick: () => { k.film = f.id; k.str = 1; const x = $('films').scrollLeft; changed(); tool(); $('films').scrollLeft = x; } }, el('canvas', { width: 144, height: 144 }), ...(f.id === shot.tip ? [el('em', { textContent: 'Tipp' })] : []), el('span', { textContent: f.name })); b.dataset.f = f.id; b.setAttribute('aria-pressed', f.id === k.film); s.append(b); }); T.append(s); strip();
  } else if (tab === 'licht' || tab === 'spuren') {
    const L = SLIDERS[tab], [id, n, a, b] = L.find(x => x[0] === param[tab]), s = el('div', { className: 'strip' });
    T.append(slider(id, n, a, b, k[id], v => { k[id] = v; changed(); s.querySelector('[aria-pressed=true]').classList.toggle('set', !!v); }));
    L.forEach(([i, m]) => s.append(chip(m, i === id, e => { param[tab] = i; const x = s.scrollLeft; tool(); const q = $('tool').querySelector('.strip'); q.scrollLeft = x; void e; }, k[i])));
    if (tab === 'spuren') s.append(chip('Neu würfeln', false, () => { k.seed = 1 + Math.floor(Math.random() * 90); changed(); }));
    T.append(s);
  } else if (tab === 'schnitt') {
    T.append(slider('rot', 'Gerade', -15, 15, shot.rot || 0, v => { shot.rot = v; keepIn(); changed(); }));
    const s = el('div', { className: 'strip' }), cur = shot.crop.w * shot.w / (shot.crop.h * shot.h);
    s.append(chip('Neu finden', false, refind)); for (const [n, v] of Object.entries(RATIOS)) s.append(chip(n, Math.abs(cur - v) < .01, () => { ratio(v); tool(); changed(); })); s.append(chip('Spiegeln', shot.flip, () => { shot.flip = !shot.flip; tool(); changed(); })); T.append(s);
  } else {
    const i = el('input', { id: 'caption', placeholder: 'Ein Satz dazu', maxLength: 40, value: k.text, autocomplete: 'off', enterKeyHint: 'done' }); i.setAttribute('aria-label', 'Bildunterschrift'); i.oninput = () => { k.text = i.value; if (k.text && !['weiss', 'sofort'].includes(k.frame)) { k.frame = 'sofort'; marks(); } changed(); }; i.onkeydown = e => e.key === 'Enter' && i.blur();
    T.append(el('div', { className: 'cap' }, i, chip('Datum', k.date, e => { k.date = !k.date; e.currentTarget.setAttribute('aria-pressed', k.date); changed(); })));
    const s = el('div', { className: 'strip' }); FRAMES.forEach(([id, n]) => { const c = chip(n, k.frame === id, () => { k.frame = id; marks(); changed(); }); c.dataset.r = id; s.append(c); }); const marks = () => s.querySelectorAll('[data-r]').forEach(c => c.setAttribute('aria-pressed', c.dataset.r === k.frame)); T.append(s);
  }
}
function strip() { const s = $('films'); if (!s || !small) return; const c = shot.crop, W = c.w * shot.w, H = c.h * shot.h, q = Math.min(W, H), sq = { x: c.x + (W - q) / 2 / shot.w, y: c.y + (H - q) / 3 / shot.h, w: q / shot.w, h: q / shot.h }; s.querySelectorAll('.film').forEach(b => { const x = b.querySelector('canvas').getContext('2d'); x.drawImage(lab.render({ ...shot, crop: sq, look: { ...shot.look, film: b.dataset.f, str: 1, leak: 0, dust: 0 } }, 144), 0, 0, 144, 144); }); }
function ratio(v) { const c = shot.crop, W = c.w * shot.w, H = c.h * shot.h, A = W * H, w = Math.sqrt(A * v), h = w / v, cx = c.x + c.w / 2, cy = c.y + c.h / 2; shot.crop = { x: cx - w / 2 / shot.w, y: cy - h / 2 / shot.h, w: w / shot.w, h: h / shot.h }; keepIn(); }
// Die Kompositions-KI noch einmal über das ganze Bild schicken
let turn = 0, foundFor = null, found = [];
function refind() {
  const v = shot.crop.w * shot.w / (shot.crop.h * shot.h), key = shot.id + v.toFixed(2);
  if (foundFor !== key) { eyes.grab(small, small.width, small.height); const st = eyes.stats(null), faces = eyes.detectFaces() || [], objects = eyes.detectObjects() || [], s = saliency(st), hz = horizon(st); const sub = mainSubject({ faces, objects, area: s.area }); const p = propose({ As: shot.w / shot.h, subject: sub, others: [], sal: s.sal, sw: s.sw, sh: s.sh, horizon: hz }, { Ao: v }); found = p ? p.ideas : []; foundFor = key; turn = 0; if (hz && hz.conf > .5 && !shot.rot && sub?.kind !== 'person') shot.rot = Math.max(-10, Math.min(10, hz.tilt)); }
  if (!found.length) { const z = cropSize(shot.w / shot.h, v, 1); shot.crop = { x: (1 - z.w) / 2, y: (1 - z.h) / 2, ...z }; } else { const f = found[turn++ % found.length]; shot.crop = { ...f.crop }; hooks.toast(f.shot.name); }
  keepIn(); tool(); changed();
}

/* ---------- Sichern ---------- */
async function exportShot() {
  const b = $('dkSave'); b.disabled = true; b.textContent = 'Moment …';
  try {
    const s = shot, img = await load(s.blob); lab.source(img); const out = mount(lab.render(s, 4096, 1), s), blob = await toBlob(out, .95); out.width = out.height = 1; if (small) lab.source(small); draw();
    const d = new Date(s.ts), p = n => String(n).padStart(2, '0'), name = `Motiv_${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}.jpg`;
    const u = URL.createObjectURL(blob), pic = el('img', { className: 'final', src: u, alt: 'Fertiges Foto' }), kids = [el('h2', { textContent: 'Fertig entwickelt.' }), pic, el('p', { textContent: 'Halte das Bild gedrückt und tippe auf „In Fotos sichern“.' })];
    const file = new File([blob], name, { type: 'image/jpeg' }), row = el('div', { className: 'row' });
    if (navigator.canShare?.({ files: [file] }) && !window.claude) row.append(el('button', { className: 'pill', textContent: 'Teilen', onclick: () => navigator.share({ files: [file] }).catch(() => { }) }));
    const dl = window.claude?.use ? await Promise.race([window.claude.use('downloads').catch(() => null), new Promise(r => setTimeout(r, 2500, null))]) : null;
    if (dl) row.append(el('button', { className: 'pill ghost', textContent: 'Als Datei laden', onclick: async () => { try { await dl.save({ filename: name, data: blob }); hooks.toast('Gespeichert'); } catch { hooks.toast('Nicht gespeichert. Halte das Bild gedrückt.'); } } }));
    else if (!window.claude) row.append(el('button', { className: 'pill ghost', textContent: 'Als Datei laden', onclick: () => el('a', { href: u, download: name }).click() }));
    hooks.sheet(kids.concat(row.children.length ? row : []), () => setTimeout(() => URL.revokeObjectURL(u), 1000));
  } catch (e) { console.warn(e); hooks.toast('Das Sichern hat nicht geklappt.'); }
  b.disabled = false; b.textContent = 'Sichern';
}

export function init(h) {
  hooks = h; $('dkSave').onclick = exportShot; $('dkBack').onclick = async () => { await close(); hooks.roll(); };
  let sure = 0; $('dkDel').onclick = async () => { if (Date.now() - sure > 3000) { sure = Date.now(); hooks.toast('Zum Löschen noch mal tippen'); return; } sure = 0; const id = shot.id; clearTimeout(saveT); saveT = 0; token++; shot = small = null; await store.del(id); hooks.roll(); };
  const c = $('cmp'), on = v => e => { e.preventDefault(); before = v; draw(); }; c.onpointerdown = on(true); c.onpointerup = c.onpointercancel = c.onpointerleave = on(false); c.onkeydown = e => (e.key === ' ' || e.key === 'Enter') && on(true)(e); c.onkeyup = on(false);
  new ResizeObserver(() => shot && small && dev === 1 && draw()).observe($('easel'));
  // Zuschneiden mit den Fingern
  const E = $('easel'), P = new Map(); let d0 = 0, c0 = null;
  E.addEventListener('pointerdown', e => { if (tab !== 'schnitt' || e.target.closest('button')) return; E.setPointerCapture(e.pointerId); P.set(e.pointerId, { x: e.clientX, y: e.clientY }); c0 = { ...shot.crop }; d0 = 0; });
  E.addEventListener('pointermove', e => { const o = P.get(e.pointerId); if (!o || !shot) return; const n = { x: e.clientX, y: e.clientY }, r = $('photo').getBoundingClientRect(), q = shot.crop;
    if (P.size === 1) { let dx = (n.x - o.x) / r.width * q.w * shot.w, dy = (n.y - o.y) / r.height * q.h * shot.h; if (shot.flip) dx = -dx; const a = (shot.rot || 0) * Math.PI / 180; q.x -= (Math.cos(a) * dx - Math.sin(a) * dy) / shot.w; q.y -= (Math.sin(a) * dx + Math.cos(a) * dy) / shot.h; }
    P.set(e.pointerId, n); if (P.size === 2) { const [a, b] = [...P.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (!d0) { d0 = d; c0 = { ...q }; } const k = Math.min(1 / Math.max(c0.w, c0.h) * 1.0001, Math.max(.12 / Math.min(c0.w, c0.h), d0 / d)), cx = c0.x + c0.w / 2, cy = c0.y + c0.h / 2; shot.crop = { x: cx - c0.w * k / 2, y: cy - c0.h * k / 2, w: c0.w * k, h: c0.h * k }; }
    keepIn(); changed(); });
  const up = e => { P.delete(e.pointerId); d0 = 0; }; E.addEventListener('pointerup', up); E.addEventListener('pointercancel', up);
  E.addEventListener('wheel', e => { if (tab !== 'schnitt' || !shot) return; e.preventDefault(); const c = shot.crop, k = Math.min(1 / Math.max(c.w, c.h), Math.max(.12 / Math.min(c.w, c.h), Math.exp(e.deltaY * .0015))); shot.crop = { x: c.x + c.w * (1 - k) / 2, y: c.y + c.h * (1 - k) / 2, w: c.w * k, h: c.h * k }; keepIn(); changed(); }, { passive: false });
}
