// Bearbeiten: Anpassen, Porträt, Stile, Effekte, Rahmen und Zuschnitt. Gesichert wird erst mit dem Haken.
import { FILMS, SLIDERS, FRAMES, LOOK0, film, read, write, mount, load, shrink, shared, thumbOf } from './film.js';
import { RATIOS, eyes } from './camera.js';
import { saliency, horizon } from './vision.js';
import { cropSize } from './compose.js';
import { auge, load as loadAuge } from './auge.js';
import { search } from './suche.js';
import { $, el, icon, ico, lens, ruler, ask, toast } from './ui.js';
import { move, leaves } from './bewegung.js';
import * as store from './store.js';
import { load as loadTiefe, rest, depth, at, guess, tiefe as net } from './tiefe.js';
import { BLENDEN } from './schaerfe.js';

const TABS = [['anpassen', 'Anpassen', 'exp'], ['portrait', 'Porträt', 'person'], ['looks', 'Stile', 'style'], ['effekte', 'Effekte', 'spark'], ['rahmen', 'Rahmen', 'frame'], ['schnitt', 'Zuschnitt', 'crop']];
let lab = null, shot = null, small = null, tab = 'anpassen', param = { anpassen: 'exp', effekte: 'grain' }, before = false, raf = 0, hooks = {}, token = 0, was = '', from = 'cam';

const copy = s => JSON.stringify({ crop: s.crop, rot: s.rot || 0, flip: !!s.flip, look: s.look }), dirty = () => shot && copy(shot) !== was;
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
    const ph = $('photo'), w0 = ph.offsetWidth, h0 = ph.offsetHeight; mount(lab.render(s, Math.min(1600, Math.max(e.clientWidth, e.clientHeight) * d)), s, ph); fit();
    const k = Math.max(w0 / ph.offsetWidth, h0 / ph.offsetHeight); if (w0 > 20 && Math.max(Math.abs(w0 - ph.offsetWidth), Math.abs(h0 - ph.offsetHeight)) > 12) move(ph, [{ transform: `scale(${k})`, opacity: .6 }, {}], 420); // neues Format: gleitet auf die neue Größe $('orig').hidden = !before;
    $('grid3').hidden = !cut; if (cut) { const r = $('photo').getBoundingClientRect(), q = e.getBoundingClientRect(); Object.assign($('grid3').style, { left: r.left - q.left + 'px', top: r.top - q.top + 'px', width: r.width + 'px', height: r.height + 'px' }); }
  });
}
function fit() { const c = $('photo'), e = $('easel'), k = Math.min((e.clientWidth - 4) / c.width, (e.clientHeight - 8) / c.height); c.style.width = c.width * k + 'px'; c.style.height = c.height * k + 'px'; }
function changed() { draw(); $('dkReset').hidden = plain(); }
const base = s => s.orig || { crop: s.crop, flip: !!s.flip }, plain = () => { const o = base(shot); return copy(shot) === copy({ ...o, rot: 0, look: { ...LOOK0, seed: shot.look.seed } }); };

const fitted = (w, h) => { const e = $('easel').getBoundingClientRect(), k = Math.min((e.width - 4) / w, (e.height - 8) / h); return { x: e.left + e.width / 2, y: e.top + e.height / 2, w: w * k, h: h * k }; };
const around = () => [...$('dark').querySelectorAll('.top,#tool,#tabs')], soon = ms => new Promise(r => setTimeout(r, ms));
// im: das Bild aus der Ansicht darunter. Es gleitet an seinen Platz, dort übernimmt das Foto zum Bearbeiten.
export async function open(s, back = 'cam', im) {
  const my = ++token, D = $('dark'); let land; const own = im && new Promise(ok => { land = ok; }), gone = hooks.show('dark', own).then(() => { D.classList.remove('clear'); }); shot = s; small = null; before = false; from = back; was = copy(s); D.classList.toggle('clear', !!im); around().forEach(e => e.getAnimations().forEach(a => a.cancel())); $('photo').width = $('photo').height = 1; $('photo').style.width = $('photo').style.height = ''; $('tool').replaceChildren(); $('dkSave').disabled = true;
  const c = im && hooks.contain(im), to = c && fitted(c.w, c.h), fly = im && move(im, [{}, { transform: `translate(${to.x - c.x}px,${to.y - c.y}px) scale(${to.w / c.w})` }], 520, leaves); around().forEach((e, i) => move(e, [{ opacity: 0, transform: i ? 'translateY(26px)' : 'none' }, {}], 520));
  const back2 = () => { land?.(); hooks.view(s, from); return gone; };
  try { lab = shared(); } catch (e) { console.warn(e); toast('Dieser Browser kann Fotos nicht bearbeiten.'); return back2(); }
  document.fonts?.load('20px "Instrument Serif"'); document.fonts?.load('700 20px "Courier Prime"');
  let img; try { img = await load(s.blob); } catch { toast('Das Foto lässt sich nicht öffnen.'); return back2(); } if (my !== token) { land?.(); return gone; } await fly?.done; if (my !== token) { land?.(); return gone; }
  small = shrink(img, 1800); s.w = img.naturalWidth; s.h = img.naturalHeight; lab.source(small); $('dkSave').disabled = false; go('anpassen'); changed(); move($('tool'), [{ opacity: 0 }, {}], 300);
  await Promise.race([new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))), soon(300)]); if (land) land(); else move($('photo'), [{ opacity: 0 }, {}], 320); return gone;
}
function end() { token++; const s = shot, r = small && $('photo').getBoundingClientRect(); shot = small = null; $('dark').classList.add('clear'); around().forEach(e => move(e, [{}, { opacity: 0 }], 240, leaves)); hooks.view(s, from, r); }
async function save() {
  if (!shot || !small) return; const s = shot, b = $('dkSave'); if (!dirty()) return end(); b.disabled = true;
  try { const w = JSON.parse(was); s.orig ??= { crop: w.crop, flip: w.flip }; s.saved = false; s.thumb = (await thumbOf(s, small)).blob; if (!await store.put(s)) toast('Speicher voll. Die Änderung gilt nur, bis du die App schließt.'); hooks.saved(s); end(); } catch (e) { console.warn(e); toast('Das hat nicht geklappt. Versuch es noch mal.'); } b.disabled = false;
}
async function cancel() { if (dirty() && await ask('Die Änderungen an diesem Foto gehen verloren.', ['Änderungen verwerfen', 'red']) !== 0) return; if (shot) Object.assign(shot, JSON.parse(was)); end(); }

/* ---------- Werkzeuge ---------- */
function go(id) { const way = TABS.findIndex(t => t[0] === id) - TABS.findIndex(t => t[0] === tab); tab = id; const T = $('tabs'); if (!T.children.length) for (const [i, n, p] of TABS) { const b = el('button', { onclick: () => go(i) }); b.innerHTML = icon(p); b.append(el('span', { textContent: n })); b.setAttribute('role', 'tab'); b.dataset.t = i; T.append(b); } T.querySelectorAll('button').forEach(b => { const on = b.dataset.t === tab; b.setAttribute('aria-selected', on); if (on) requestAnimationFrame(() => lens(T, b)); }); tool(); draw(); if (way) move($('tool'), [{ opacity: 0, transform: `translateX(${Math.sign(way) * 28}px)` }, {}], 420); }
const num = v => String(Math.round(v * 100)).replace('-', '−');
const chip = (t, on, f, i) => { const b = el('button', { className: 'chip', onclick: f }); if (i) b.innerHTML = icon(i); b.append(el('span', { textContent: t })); if (on !== null) b.setAttribute('aria-pressed', !!on); return b; };
function tool() { const T = $('tool'), k = shot.look; T.replaceChildren(); ({ anpassen: knobs, effekte: knobs, portrait, looks, rahmen, schnitt })[tab](T, k); }
// Runde Knöpfe wie in der Fotos-App: Der Ring zeigt den Wert, die Skala darunter stellt ihn ein
function knobs(T, k) {
  const L = SLIDERS[tab].filter(([i]) => !(i === 'sat' && film(k.film).bw)), row = el('div', { className: 'knobs' }), cap = el('p', { className: 'cap2' }), slot = el('div'), mine = x => Math.abs(k[x[0]]) > .004;
  const B = L.map(x => { const b = ico(x[0], x[1], () => { pick(x); to(b, 'smooth'); }, 'knob'); return b; }), ring = (b, x) => { b.style.setProperty('--v', read(k, x) / Math.max(Math.abs(x[2]), x[3])); b.classList.toggle('set', mine(x)); }, to = (b, behavior) => row.scrollTo({ left: b.offsetLeft + b.offsetWidth / 2 - row.clientWidth / 2, behavior });
  const pick = x => { param[tab] = x[0]; cap.textContent = x[1]; B.forEach((b, i) => b.setAttribute('aria-pressed', L[i] === x)); slot.replaceChildren(ruler({ name: x[1], min: x[2], max: x[3], value: read(k, x), tick: .02, step: .01, px: 6, text: num, on: v => { write(k, x, v); ring(B[L.indexOf(x)], x); changed(); } })); };
  B.forEach((b, i) => ring(b, L[i])); row.append(...B); if (tab === 'effekte') row.append(ico('dice', 'Muster neu würfeln', () => { k.seed = 1 + Math.floor(Math.random() * 90); changed(); toast('Neues Muster'); }, 'knob'));
  if (tab === 'anpassen') { const a = ico('wand', 'Automatisch verbessern', () => { const o = auto(), on = Object.entries(o).every(([n, v]) => Math.abs(k[n] - v) < .005); for (const n in o) k[n] = on ? 0 : o[n]; B.forEach((b, i) => ring(b, L[i])); a.classList.toggle('set', !on); pick(L.find(x => x[0] === param[tab]) || L[0]); changed(); toast(on ? 'Automatik aus' : 'Automatisch verbessert'); }, 'knob'); a.style.setProperty('--v', 0); row.prepend(a); }
  T.append(cap, row, slot); const cur = L.find(x => x[0] === param[tab]) || L[0]; pick(cur); to(B[L.indexOf(cur)], 'instant');
}
// Zauberstab: Helligkeit, Kontrast und Farbe aus der Verteilung im Bild ableiten
function auto() {
  const c = document.createElement('canvas'), q = shot.crop; c.width = c.height = 96; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(small, q.x * small.width, q.y * small.height, q.w * small.width, q.h * small.height, 0, 0, 96, 96); const d = x.getImageData(0, 0, 96, 96).data, Y = []; let r = 0, b = 0, sat = 0;
  for (let i = 0; i < d.length; i += 4) { const a = d[i] / 255, g = d[i + 1] / 255, e = d[i + 2] / 255; Y.push(a * .3 + g * .59 + e * .11); r += a; b += e; sat += Math.max(a, g, e) - Math.min(a, g, e); } Y.sort((a, e) => a - e); const n = Y.length, p = v => Y[Math.floor(v * (n - 1))], lim = (v, a, e) => Math.round(Math.min(e, Math.max(a, v)) * 100) / 100, mid = p(.5), night = p(.9) < .3;
  return { exp: night ? .12 : lim(Math.log2(.47 / Math.max(.08, mid)) * .3, -.3, .45), con: lim((.86 - (p(.98) - p(.02))) * .6, 0, .35), hi: p(.97) > .95 ? -.3 : 0, lo: p(.15) < .1 && !night ? .25 : p(.1) > .2 ? -.12 : .06, warm: lim((b - r) / n * .45, -.12, .12), sat: lim(.2 - sat / n * .35, .03, .16) };
}
// Porträt: Hintergrund unscharf, auch bei Fotos, die ohne Porträtmodus entstanden sind
let working = false;
function portrait(T, k) {
  const on = !!(k.f && shot.tiefe), cap = el('p', { className: 'cap2', textContent: on ? 'Tippe ins Bild, um neu scharfzustellen' : 'Macht den Hintergrund unscharf' }), sw = chip(working ? 'Moment …' : on ? 'Porträt ein' : 'Porträt', on, () => on ? (k.f = 0, tool(), changed()) : blur(), 'person'); T.append(cap, el('div', { className: 'chips' }, sw)); if (!on) return;
  const i = BLENDEN.indexOf(k.f); T.append(ruler({ name: 'Blende', min: 0, max: BLENDEN.length - 1, zero: BLENDEN.indexOf(2.8), value: i < 0 ? 6 : i, tick: 1, px: 22, text: v => 'ƒ' + String(BLENDEN[Math.round(v)]).replace('.', ','), on: v => { k.f = BLENDEN[Math.round(v)]; changed(); } }));
}
async function blur(spot) {
  if (working) return; const s = shot, my = token, k = s.look; working = true; tool(); const T = setInterval(() => { const c = $('tool').querySelector('.cap2'); if (c && tab === 'portrait' && !net.ready) c.textContent = `Die Porträt-KI lädt, ${Math.round(net.part * 100)} %`; }, 200);
  try { if (!s.tiefe) { if (!await loadTiefe()) return toast('Porträt geht gerade nicht. Prüfe deine Internetverbindung.'); const t = await depth(small, 448); rest(); s.tiefe = { w: t.w, h: t.h, d: t.d }; } if (my !== token) return; const c = s.crop; if (!spot) { const F = shrink(small, 500); eyes.grab(F, F.width, F.height); const f = (eyes.detectFaces() || []).sort((a, b) => b.box.w - a.box.w)[0]; spot = f ? [f.box.x + f.box.w / 2, f.box.y + f.box.h * .55] : k.fd !== LOOK0.fd ? null : guess(s.tiefe); } if (spot) k.fd = at(s.tiefe, ...spot); k.soft ??= Math.round(Math.min(c.w * s.w, c.h * s.h) / Math.min(s.w, s.h) * 100) / 100; k.f = k.f || 2.8; changed(); } catch (e) { console.warn(e); toast('Das hat nicht geklappt. Versuch es noch mal.'); } finally { clearInterval(T); working = false; if (my === token && tab === 'portrait') tool(); }
}
// Stelle im gezeigten Bild in Anteile des ganzen Fotos umrechnen, mit Drehung, Spiegelung und Rahmen
function spotAt(e) { const r = $('photo').getBoundingClientRect(), c = shot.crop; let dx = ((e.clientX - r.left) / r.width - .5) * c.w * shot.w, dy = ((e.clientY - r.top) / r.height - .5) * c.h * shot.h; if (shot.flip) dx = -dx; const a = (shot.rot || 0) * Math.PI / 180, x = c.x + c.w / 2 + (Math.cos(a) * dx - Math.sin(a) * dy) / shot.w, y = c.y + c.h / 2 + (Math.sin(a) * dx + Math.cos(a) * dy) / shot.h; return [Math.min(1, Math.max(0, x)), Math.min(1, Math.max(0, y))]; }
function looks(T, k) {
  const s = el('div', { className: 'films' }), slot = el('div'), cards = FILMS.map(f => { const b = el('button', { onclick: () => { if (f.id !== k.film) { k.film = f.id; k.str = 1; mark(); changed(); } b.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }); } }, el('canvas', { width: 144, height: 144 }), el('span', { textContent: f.name })); b.title = f.note; b.dataset.f = f.id; return b; });
  const mark = () => { cards.forEach(b => b.setAttribute('aria-pressed', b.dataset.f === k.film)); slot.replaceChildren(); if (k.film !== 'natur') slot.append(ruler({ name: 'Stärke', min: 0, max: 1, zero: 1, value: k.str, tick: .02, step: .01, px: 6, text: v => `Stärke ${num(v)}`, on: v => { k.str = v; changed(); } })); };
  s.append(...cards); T.append(s, slot); mark(); const cur = cards.find(b => b.dataset.f === k.film); s.scrollLeft = cur.offsetLeft - s.clientWidth / 2 + 36;
  // Vorschaubilder nacheinander, damit der Wechsel nicht stockt
  const my = token, c = shot.crop, W = c.w * shot.w, H = c.h * shot.h, q = Math.min(W, H), w = q / shot.w, h = q / shot.h, crop = { x: c.x + (c.w - w) / 2, y: c.y + (c.h - h) / 2, w, h }, n = cards.indexOf(cur), order = [...cards].sort((a, b) => Math.abs(cards.indexOf(a) - n) - Math.abs(cards.indexOf(b) - n));
  const next = () => { const b = order.shift(); if (!b || my !== token || !s.isConnected) return; b.firstChild.getContext('2d').drawImage(lab.render({ ...shot, crop, look: { ...k, film: b.dataset.f, str: 1, leak: 0, dust: 0 } }, 144), 0, 0, 144, 144); setTimeout(next, 8); }; setTimeout(next, 30);
}
function rahmen(T, k) {
  const i = el('input', { type: 'text', placeholder: 'Bildunterschrift', maxLength: 40, value: k.text, autocomplete: 'off', enterKeyHint: 'done' }); i.setAttribute('aria-label', 'Bildunterschrift'); i.oninput = () => { k.text = i.value; if (k.text && !['weiss', 'sofort'].includes(k.frame)) { k.frame = 'sofort'; marks(); } changed(); }; i.onkeydown = e => e.key === 'Enter' && i.blur();
  const s = el('div', { className: 'chips' }), marks = () => s.querySelectorAll('[data-r]').forEach(c => c.setAttribute('aria-pressed', c.dataset.r === k.frame)); FRAMES.forEach(([id, n]) => { const c = chip(n, k.frame === id, () => { k.frame = id; marks(); changed(); c.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }); }); c.dataset.r = id; s.append(c); });
  T.append(s, i, el('div', { className: 'chips' }, chip('Datum im Bild', k.date, e => { k.date = !k.date; e.currentTarget.setAttribute('aria-pressed', k.date); changed(); })));
}
function schnitt(T) {
  const cur = shot.crop.w * shot.w / (shot.crop.h * shot.h), s = el('div', { className: 'chips' });
  T.append(el('div', { className: 'chips' }, chip('Vorschlag', null, refind, 'spark'), chip('Spiegeln', shot.flip, () => { shot.flip = !shot.flip; tool(); changed(); }, 'mirror')), ruler({ name: 'Begradigen', min: -15, max: 15, value: shot.rot || 0, tick: .5, step: .1, px: 9, text: v => v.toFixed(1).replace('.', ',').replace('-', '−') + '°', on: v => { shot.rot = v; keepIn(); changed(); } }), s);
  for (const [n, v] of Object.entries(RATIOS)) s.append(chip(n, Math.abs(cur - v) < .01, () => { ratio(v); tool(); changed(); })); s.style.justifyContent = 'flex-start';
}
function ratio(v) { const c = shot.crop, W = c.w * shot.w, H = c.h * shot.h, A = W * H, w = Math.sqrt(A * v), h = w / v, cx = c.x + c.w / 2, cy = c.y + c.h / 2; shot.crop = { x: cx - w / 2 / shot.w, y: cy - h / 2 / shot.h, w: w / shot.w, h: h / shot.h }; keepIn(); }
// Die Bild-KI noch einmal über das ganze Foto schicken
let turn = 0, foundFor = null, found = [], searching = false;
async function refind(e) {
  if (searching) return; searching = true; const s = shot, b = e.currentTarget, v = s.crop.w * s.w / (s.crop.h * s.h), key = s.id + v.toFixed(2), F = cropSize(s.w / s.h, v, 1), o = { x: (1 - F.w) / 2, y: (1 - F.h) / 2 };
  try {
    if (foundFor !== key) {
      b.lastChild.textContent = 'Moment …'; if (!auge.ready && !await loadAuge()) return toast('Die Bild-KI ist gerade nicht geladen.');
      const c = document.createElement('canvas'); c.width = 768; c.height = Math.round(768 / v); c.getContext('2d').drawImage(small, o.x * small.width, o.y * small.height, F.w * small.width, F.h * small.height, 0, 0, c.width, c.height);
      const r = await search(c, () => { eyes.grab(c, c.width, c.height); const st = eyes.stats(null); return { Ao: v, faces: eyes.detectFaces() || [], objects: eyes.detectObjects() || [], sal: saliency(st), horizon: horizon(st), st }; }).end; found = []; turn = 0; foundFor = key;
      for (const q of r?.list || []) if (found.length < 4 && q.crop.w < .97 && q.j.dull < .5 && !found.some(f => Math.abs(f.x - q.crop.x) + Math.abs(f.y - q.crop.y) + Math.abs(f.w - q.crop.w) < .22)) found.push(q.crop);
    }
    if (s !== shot || tab !== 'schnitt') return; if (!found.length) return toast('Hier passt das ganze Bild am besten.');
    const q = found[turn++ % found.length]; s.rot = 0; s.crop = { x: o.x + q.x * F.w, y: o.y + q.y * F.h, w: q.w * F.w, h: q.h * F.h }; keepIn(); tool(); changed();
  } catch (e2) { console.warn(e2); } finally { searching = false; if (b.isConnected) b.lastChild.textContent = 'Vorschlag'; }
}


// Kurzer gelber Rahmen an der Stelle, auf die scharfgestellt wurde
function ring(e) { const E = $('easel'), r = E.getBoundingClientRect(), i = el('i', { className: 'aim' }); i.style.left = e.clientX - r.left + 'px'; i.style.top = e.clientY - r.top + 'px'; E.append(i); setTimeout(() => i.remove(), 900); }
export function init(h) {
  hooks = h; $('dkSave').onclick = save; $('dkBack').onclick = cancel; $('dkReset').onclick = () => { const o = base(shot); shot.crop = { ...o.crop }; shot.flip = o.flip; shot.rot = 0; shot.look = { ...LOOK0, seed: shot.look.seed }; tool(); changed(); };
  new ResizeObserver(() => shot && small && draw()).observe($('easel'));
  // Finger auf dem Bild: halten zeigt das Original, beim Zuschneiden schieben und zoomen
  const E = $('easel'), P = new Map(); let d0 = 0, c0 = null, hold = 0, tapped = null;
  E.addEventListener('pointerdown', e => { if (!shot || e.target.closest('button')) return; if (tab !== 'schnitt') { tapped = { x: e.clientX, y: e.clientY, t: Date.now() }; hold = setTimeout(() => { before = true; draw(); }, 260); return; } E.setPointerCapture(e.pointerId); P.set(e.pointerId, { x: e.clientX, y: e.clientY }); c0 = { ...shot.crop }; d0 = 0; });
  E.addEventListener('pointermove', e => { const o = P.get(e.pointerId); if (!o || !shot) return; const n = { x: e.clientX, y: e.clientY }, r = $('photo').getBoundingClientRect(), q = shot.crop;
    if (P.size === 1) { let dx = (n.x - o.x) / r.width * q.w * shot.w, dy = (n.y - o.y) / r.height * q.h * shot.h; if (shot.flip) dx = -dx; const a = (shot.rot || 0) * Math.PI / 180; q.x -= (Math.cos(a) * dx - Math.sin(a) * dy) / shot.w; q.y -= (Math.sin(a) * dx + Math.cos(a) * dy) / shot.h; }
    P.set(e.pointerId, n); if (P.size === 2) { const [a, b] = [...P.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (!d0) { d0 = d; c0 = { ...q }; } const k = Math.min(1 / Math.max(c0.w, c0.h) * 1.0001, Math.max(.12 / Math.min(c0.w, c0.h), d0 / d)), cx = c0.x + c0.w / 2, cy = c0.y + c0.h / 2; shot.crop = { x: cx - c0.w * k / 2, y: cy - c0.h * k / 2, w: c0.w * k, h: c0.h * k }; }
    keepIn(); changed(); });
  const up = e => { clearTimeout(hold); const q = tapped; tapped = null; if (q && e.type === 'pointerup' && tab === 'portrait' && shot?.look.f && shot.tiefe && Date.now() - q.t < 260 && Math.hypot(e.clientX - q.x, e.clientY - q.y) < 12) { const [x, y] = spotAt(e); shot.look.fd = at(shot.tiefe, x, y); ring(e); changed(); } if (before) { before = false; draw(); } P.delete(e.pointerId); d0 = 0; }; for (const n of ['pointerup', 'pointercancel', 'pointerleave']) E.addEventListener(n, up);
  E.addEventListener('wheel', e => { if (tab !== 'schnitt' || !shot) return; e.preventDefault(); const c = shot.crop, k = Math.min(1 / Math.max(c.w, c.h), Math.max(.12 / Math.min(c.w, c.h), Math.exp(e.deltaY * .0015))); shot.crop = { x: c.x + c.w * (1 - k) / 2, y: c.y + c.h * (1 - k) / 2, w: c.w * k, h: c.h * k }; keepIn(); changed(); }, { passive: false });
}
