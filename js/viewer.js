// Mediathek und Ansicht einer einzelnen Aufnahme: wischen, vergrößern, abspielen, teilen, löschen.
import { load, shrink, shared, mount, toBlob, film, LOOK0 } from './film.js';
import * as galerie from './galerie.js';
import { $, el, icon, ico, ask, sheet, toast, limit, komma } from './ui.js';
import { move, leaves } from './bewegung.js';
import { short } from './video.js';
import * as store from './store.js';

let hooks = {}, L = [], at = 0, run = 0, slides = [], urls = new Set(), chosen = null, from = 'cam', flown = null;
const url = b => { const u = URL.createObjectURL(b); urls.add(u); return u; }, clean = () => { urls.forEach(u => URL.revokeObjectURL(u)); urls.clear(); };
const isVideo = s => s.kind === 'video', wait = ms => new Promise(r => setTimeout(r, ms));
const day = ts => { const d = new Date(ts), t = new Date(), n = Math.round((new Date(t.getFullYear(), t.getMonth(), t.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5); return n === 0 ? 'Heute' : n === 1 ? 'Gestern' : d.toLocaleDateString('de-DE', { day: 'numeric', month: 'long', ...(d.getFullYear() !== t.getFullYear() ? { year: 'numeric' } : {}) }); };
const time = ts => new Date(ts).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });

/* ---------- Mediathek ---------- */
const count = () => { const v = L.filter(isVideo).length, f = L.length - v, n = (k, a, b) => k ? `${k} ${k === 1 ? a : b}` : ''; return [n(f, 'Foto', 'Fotos'), n(v, 'Video', 'Videos')].filter(Boolean).join(', '); };
const cells = new Map(); // id -> Kachel. Sie bleiben stehen, darum flackert beim Zurückkommen nichts.
function cell(s) {
  const b = s.thumb || s.blob, old = cells.get(s.id); if (old?.n === b.size) { old.s = s; return old.b; } if (old) URL.revokeObjectURL(old.u);
  const c = { s, n: b.size, u: URL.createObjectURL(b) }, d = new Date(s.ts), im = el('img', { alt: `${isVideo(s) ? 'Video' : s.label}, ${day(s.ts)} ${time(d)}`, loading: 'lazy', draggable: false, onload: () => im.classList.add('da') }); im.src = c.u;
  c.b = el('button', { onclick: () => tap(c.s, c.b) }, im); if (isVideo(s)) c.b.append(el('span', { textContent: short(s.dur) })); c.b.insertAdjacentHTML('beforeend', `<i>${icon('check')}</i>`); cells.set(s.id, c); return c.b;
}
// own: Ein Foto fliegt gerade zurück in seine Kachel, dann bleibt die Mediathek, wo sie war
export async function roll(own) {
  const my = ++run, list = (await store.all()).reverse(); if (my !== run) return false; L = list; for (const [id, c] of cells) if (!L.some(s => s.id === id)) { URL.revokeObjectURL(c.u); cells.delete(id); }
  const g = $('grid'), before = g.scrollTop, stay = own && g.querySelector('button'); hooks.show('roll', own).then(() => document.body.dataset.view !== 'viewer' && quit()); choose(false); $('pick').hidden = !L.length; $('rollNote').textContent = count();
  if (!L.length) { const e = el('div', { className: 'empty' }, el('h2', { textContent: 'Keine Aufnahmen' }), el('p', { textContent: 'Fotos und Videos, die du hier machst, erscheinen in der Mediathek.' }), el('button', { className: 'pill', textContent: 'Zur Kamera', onclick: () => hooks.cam() })); e.insertAdjacentHTML('afterbegin', icon('style')); g.replaceChildren(e); return true; }
  const B = L.map(cell); if (B.length !== g.children.length || B.some((b, i) => b !== g.children[i])) g.replaceChildren(...B); g.scrollTop = stay ? before : g.scrollHeight; fresh(); if (!await store.persistent()) toast('Dieser Browser speichert nichts dauerhaft. Sichere deine Aufnahmen, bevor du schließt.'); return true;
}
// Hinweis unten: was noch nicht in der Fotos-App liegt
function fresh() { const n = L.filter(s => !s.saved).length, b = $('news'); b.hidden = !n || !!chosen; b.lastChild.textContent = n === 1 ? '1 neue Aufnahme in Fotos sichern' : `${n} neue Aufnahmen in Fotos sichern`; $('grid').querySelectorAll('button').forEach((e, i) => e.classList.toggle('new', !!L[i] && !L[i].saved)); }
function choose(on) { chosen = on ? new Set() : null; $('pick').textContent = on ? 'Fertig' : 'Auswählen'; $('many').hidden = !on; $('add').hidden = on; $('grid').querySelectorAll('.ok').forEach(b => b.classList.remove('ok')); mark(); fresh(); }
function mark() { const n = chosen?.size || 0; $('manyN').textContent = n ? `${n} ausgewählt` : 'Aufnahmen auswählen'; $('manyShare').disabled = $('manyDel').disabled = !n; $('many').classList.toggle('none', !n); }
function tap(s, b) { if (!chosen) return open(s.id, 'roll'); chosen.has(s) ? chosen.delete(s) : chosen.add(s); b.classList.toggle('ok', chosen.has(s)); mark(); }
const gone = n => n === 1 ? 'Diese Aufnahme wird' : `${n} Aufnahmen werden`, lost = A => { const n = A.filter(s => !s.saved).length; return !n ? 'In deiner Fotos-App bleibt, was du dort gesichert hast.' : A.length === 1 ? 'Sie ist noch nicht in deiner Fotos-App gesichert.' : `${n} davon ${n === 1 ? 'ist' : 'sind'} noch nicht in deiner Fotos-App gesichert.`; };

/* ---------- Eine Aufnahme ---------- */
// Lage des Fotos auf dem Bildschirm, ohne die schwarzen Ränder. x und y sind die Mitte.
export const contain = im => { const d = im.closest('.slide').getBoundingClientRect(), w = im.naturalWidth || 3, h = im.naturalHeight || 4, k = Math.min(im.offsetWidth / w, im.offsetHeight / h); return { x: d.left + d.width / 2, y: d.top + d.height / 2, w: w * k, h: h * k }; };
const cut = (im, w, h, r) => `inset(${(im.offsetHeight - h) / 2}px ${(im.offsetWidth - w) / 2}px round ${r}px)`, FLY = 520;
// So sieht das Foto als Kachel aus: quadratisch beschnitten, an deren Stelle
function tiled(im, t, round) { const c = contain(im), b = t.getBoundingClientRect(), m = Math.min(c.w, c.h); return { transform: `translate(${b.left + b.width / 2 - c.x}px,${b.top + b.height / 2 - c.y}px) scale(${b.width / m})`, clipPath: cut(im, m, m, round ? m / 2 : 0) }; }
const whole = im => { const c = contain(im); return { transform: im.style.transform || 'translate(0px,0px) scale(1)', clipPath: cut(im, c.w, c.h, 0) }; };
const bars = () => [...$('viewer').querySelectorAll('.top,.tools,#vSeek')], veil = k => { $('viewer').style.backgroundColor = k == null ? '' : `rgb(0 0 0/${k})`; bars().forEach(b => { b.style.opacity = k == null ? '' : k * k; b.style.transition = k == null ? '' : 'none'; }); };
// Kachel, aus der das Foto kommt: in der Mediathek seine eigene, in der Kamera der runde Knopf, falls es das neueste ist
const tile = () => from === 'roll' ? cells.get(L[at]?.id)?.b : at === L.length - 1 ? $('roll') : null, hole = (t, on) => from === 'roll' && t?.classList.toggle('weg', on);
// r: Lage des Fotos beim Bearbeiten, von dort gleitet es zurück auf die volle Größe
export async function open(id, back = 'cam', r) {
  const my = ++run, was = document.body.dataset.view, list = (await store.all()).reverse(); if (my !== run) return; if (!list.length) return roll(); L = list; from = back; at = L.findIndex(s => s.id === id); if (at < 0) at = L.length - 1;
  const old = [...urls], V = $('viewer'), box = $('slides'); urls.clear(); slides = L.map(() => el('div', { className: 'slide' })); fill(at); const im = slides[at].querySelector('img'), s = L[at]; await Promise.race([im.decode().catch(() => { }), wait(300)]); if (my !== run) return; old.forEach(u => URL.revokeObjectURL(u));
  V.getAnimations({ subtree: true }).forEach(a => a.cancel()); veil(); V.classList.remove('bare'); $('grid').querySelectorAll('.weg').forEach(b => b.classList.remove('weg')); const t = r || was === 'viewer' ? null : tile();
  let land; const own = (r || t) && new Promise(ok => { land = ok; }); hooks.show('viewer', own); box.style.overflowX = ''; box.replaceChildren(...slides); box.scrollLeft = at * box.clientWidth; $('vBack').setAttribute('aria-label', back === 'roll' ? 'Zur Mediathek' : 'Zurück zur Kamera'); $('vAll').style.visibility = back === 'roll' ? 'hidden' : '';
  if (own) {
    const c = contain(im), a = move(im, [t ? tiled(im, t, t === $('roll')) : { transform: `translate(${r.left + r.width / 2 - c.x}px,${r.top + r.height / 2 - c.y}px) scale(${r.width / c.w})` }, t ? whole(im) : { transform: 'none' }], FLY); hole(t, true);
    if (t) move(V, [{ backgroundColor: '#0000' }, { backgroundColor: '#000' }], 360); bars().forEach(b => move(b, [{ opacity: 0 }, {}], 420)); flown = a.done.then(() => { land(); hole(t, false); });
  } else flown = was === 'viewer' ? move(im, [{ opacity: 0, transform: 'scale(.94)' }, {}], 420).done : null;
  settle(); return s;
}
export const shown = () => L[at];
function fill(i) { // Platz i mit dem kleinen Bild füllen, Videos bekommen ihren Abspielknopf
  const s = L[i], d = slides[i]; if (!s || d.firstChild) return; const im = el('img', { src: url(s.thumb || s.blob), alt: isVideo(s) ? 'Video' : s.label, draggable: false }); d.append(im); if (isVideo(s)) d.append(ico('play', 'Abspielen', e => { e.stopPropagation(); play(); }, 'round glass play')); else zoomable(d, im);
}
async function settle() {
  const my = run, i = at, s = L[i]; if (!s) return; for (const k of [i, i - 1, i + 1]) fill(k); slides.forEach((d, k) => { if (Math.abs(k - i) > 2) d.replaceChildren(); else if (k !== i) { const v = d.querySelector('video'); if (v) { v.pause(); v.remove(); d.classList.remove('run'); } d.reset?.(); } });
  $('vDay').textContent = day(s.ts); $('vTime').textContent = time(s.ts); $('vEdit').hidden = isVideo(s); $('vOrig').hidden = !galerie.edited(s); was(false); $('vSeek').hidden = !isVideo(s); const go = () => my === run && at === i;
  if (isVideo(s)) { $('vPos').value = 0; $('vNow').textContent = '0:00'; $('vEnd').textContent = short(s.dur); return; }
  await Promise.all([wait(120), flown]); if (!go()) return; const im = slides[i].querySelector('img'), done = galerie.has(s.id); if (done) { im.src = url(done); return; }
  try { // erst passend für den Bildschirm, dann in Ruhe die volle Größe zum Teilen
    const img = await load(s.blob); if (!go()) return; const lab = shared(); lab.source(shrink(img, 2000)); const b = await toBlob(mount(lab.render(s, 1700), s), .92); if (!go()) return; im.src = url(b); await wait(500); if (!go()) return; const f = await galerie.file(s, go, img); if (f && go()) im.src = url(f);
  } catch (e) { console.warn('Ansicht', e); }
}
function zoomable(d, im) { // zwei Finger oder Doppeltippen vergrößern, nach unten ziehen schließt
  const P = new Map(); let k = 1, x = 0, y = 0, d0 = 0, k0 = 1, p0 = null, last = 0, moved = false, timer = 0, pulled = false;
  const box = $('slides'), put = (ms = 0) => { im.style.transition = ms ? `transform ${ms}ms var(--move)` : 'none'; const W = d.clientWidth * (k - 1) / 2, H = d.clientHeight * (k - 1) / 2; x = limit(x, -W, W); if (k > 1) y = limit(y, -H, H); im.style.transform = `translate(${x}px,${y}px) scale(${k})`; d.style.touchAction = k > 1 ? 'none' : ''; box.style.overflowX = k > 1 ? 'hidden' : ''; };
  // Nach unten ziehen: Das Foto hängt am Finger, dahinter kommt die Ansicht von vorher durch
  const pull = on => { if (pulled === on) return; pulled = on; hooks.peek(from, on); hole(tile(), on); if (!on) veil(); };
  d.reset = () => { if (k !== 1 || y) { k = 1; x = y = 0; put(); } };
  d.addEventListener('pointerdown', e => { P.set(e.pointerId, { x: e.clientX, y: e.clientY }); moved = P.size > 1; p0 = { x: e.clientX, y: e.clientY, ox: x, oy: y }; if (P.size === 2) { const [a, b] = [...P.values()]; d0 = Math.hypot(a.x - b.x, a.y - b.y); k0 = k; d.style.touchAction = 'none'; } });
  d.addEventListener('pointermove', e => { if (!P.has(e.pointerId)) return; P.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (P.size === 2) { const [a, b] = [...P.values()]; k = limit(k0 * Math.hypot(a.x - b.x, a.y - b.y) / d0, 1, 6); return put(); } const dx = e.clientX - p0.x, dy = e.clientY - p0.y; if (Math.hypot(dx, dy) > 8) moved = true; if (!moved || d0) return; if (k > 1) { x = p0.ox + dx; y = p0.oy + dy; put(); } else if (pulled || (dy > 0 && dy > Math.abs(dx))) { pull(true); y = Math.max(0, dy); im.style.transition = 'none'; im.style.transform = `translate(${dx}px,${y}px) scale(${1 - Math.min(.35, y / 1100)})`; veil(1 - Math.min(.85, y / 420)); } });
  const end = e => { if (!P.delete(e.pointerId)) return; if (P.size) return; const pinched = d0; d0 = 0; if (k <= 1.02) { k = 1; if (pulled) { const far = y; x = y = 0; if (far > 90 && e.type === 'pointerup') { pulled = false; leave(); return; } bars().forEach(b => move(b, [{ opacity: b.style.opacity }, { opacity: 1 }], 380)); move($('viewer'), [{ backgroundColor: $('viewer').style.backgroundColor }, { backgroundColor: '#000' }], 380).done.then(() => P.size || pull(false)); } y = 0; } put(420); if (moved || e.type !== 'pointerup') return; if (Date.now() - last < 280) { clearTimeout(timer); last = 0; if (k > 1) { k = 1; x = y = 0; } else { k = 2.5; x = (d.clientWidth / 2 - e.clientX) * 1.5; y = (d.clientHeight / 2 - e.clientY) * 1.5; } put(460); } else { last = Date.now(); timer = setTimeout(() => $('viewer').classList.toggle('bare'), 290); } };
  for (const n of ['pointerup', 'pointercancel']) d.addEventListener(n, end);
}
// Knopf halten zeigt dasselbe Foto so, wie die Kamera es sah. Kurzes Tippen zeigt es einen Moment.
let old = null, held = 0;
async function was(on) {
  const me = ++held, d = slides[at], s = L[at], off = () => { $('vWas').hidden = true; $('slides').querySelectorAll('.was').forEach(e => e.remove()); }; if (!on || !d) return off();
  try {
    if (old?.s !== s) { old = { s, job: load(s.blob).then(async img => { const lab = shared(); lab.source(shrink(img, 2000)); return url(await toBlob(mount(lab.render({ ...s, look: { ...LOOK0, seed: s.look.seed, frame: s.look.frame, text: s.look.text, date: s.look.date } }, 1700), s), .9)); }) }; }
    const i = el('img', { className: 'was', src: await old.job, alt: 'Original' }); await i.decode().catch(() => { }); if (me !== held || d !== slides[at]) return; off(); i.style.transform = d.querySelector('img').style.transform; d.append(i); $('vWas').hidden = false;
  } catch (e) { old = null; console.warn('Original', e); }
}
function play() {
  const d = slides[at], s = L[at]; let v = d.querySelector('video'); if (v) { if (v.paused) v.play(); else v.pause(); return; }
  v = el('video', { src: url(s.blob), playsInline: true, controls: false }); v.setAttribute('playsinline', ''); const T = () => Number.isFinite(v.duration) ? v.duration : s.dur / 1000, show = () => { if (d !== slides[at]) return; $('vNow').textContent = short(v.currentTime * 1000); if (!play.drag) $('vPos').value = v.currentTime / T() * 1000; };
  v.onplay = () => { d.classList.add('run'); }; v.onpause = () => d.classList.remove('run'); v.ontimeupdate = show; v.onended = () => { v.currentTime = 0; $('viewer').classList.remove('bare'); }; v.onerror = () => { v.remove(); d.classList.remove('run'); toast('Dieses Video lässt sich hier nicht abspielen.'); }; v.onclick = play; d.insertBefore(v, d.lastChild); v.play().catch(() => { });
}
const quit = () => { was(false); old = null; slides.forEach(d => d.querySelector('video')?.pause()); $('slides').replaceChildren(); slides = []; $('slides').style.overflowX = ''; veil(); clean(); };
// Schließen: Das Foto fliegt zurück, woher es kam. to: lieber in die Mediathek
async function leave(to) {
  if (to) from = to; const d = slides[at], im = d?.querySelector('img'); let land; const own = new Promise(ok => { land = ok; }); d?.querySelector('video')?.remove(); d?.classList.remove('run'); d?.querySelector('.play')?.remove();
  if (from === 'roll') { if (!await roll(own)) return land(); } else { run++; hooks.cam(own); } const my = run, t = tile();
  if (from === 'roll' && t) { const g = $('grid'), b = t.getBoundingClientRect(); if (b.top < 90 || b.bottom > innerHeight - 90) g.scrollTop += b.top + b.height / 2 - innerHeight / 2; }
  bars().forEach(b => move(b, [{}, { opacity: 0 }], 220, leaves)); move($('viewer'), [{}, { backgroundColor: '#0000' }], 380, leaves); im.style.transition = 'none'; hole(t, true);
  await move(im, t ? [whole(im), tiled(im, t, from !== 'roll')] : [{}, { opacity: 0, transform: 'scale(.9)' }], t ? FLY : 320, leaves).done; hole(t, false); land(); if (my === run && document.body.dataset.view !== 'viewer') { quit(); $('viewer').getAnimations({ subtree: true }).forEach(a => a.cancel()); }
}
function info() {
  const s = L[at], mp = s.w * s.h / 1e6, k = s.look || {}, rows = [['Aufgenommen', `${day(s.ts)}, ${time(s.ts)}`], ...(isVideo(s) ? [['Dauer', short(s.dur)]] : [['Motiv', s.label]]), ['Größe', `${Math.round(s.w * (s.crop?.w || 1))} × ${Math.round(s.h * (s.crop?.h || 1))}${isVideo(s) ? '' : `, ${komma(mp * (s.crop?.w || 1) * (s.crop?.h || 1))} MP`}`], ...(isVideo(s) ? [] : [['Stil', film(k.film).name], ['Bearbeitung', s.fix && Object.entries(s.fix).every(([n, v]) => Math.abs((k[n] || 0) - v) < .005) ? 'Automatisch' : s.orig || s.fix || ['exp', 'con', 'hi', 'lo', 'warm', 'sat'].some(n => k[n]) ? 'Angepasst' : 'Keine']]), ['Speicher', `${komma(s.blob.size / 1e6)} MB`], ['In Fotos', s.saved ? 'Gesichert' : 'Noch nicht']];
  const d = sheet(null, el('h2', { textContent: 'Informationen' }), el('dl', {}, ...rows.flatMap(([a, b]) => [el('dt', { textContent: a }), el('dd', { textContent: b })])), el('button', { className: 'wide', textContent: 'Fertig', onclick: () => d.close() }));
}

export function init(h) {
  hooks = h; const box = $('slides'); let sT = 0; $('rollBack').onclick = () => hooks.cam(); $('vBack').onclick = () => leave(); $('vAll').onclick = () => leave('roll'); $('vInfo').onclick = info; $('vEdit').onclick = async () => { const s = L[at], im = slides[at].querySelector('img'); run++; slides[at].reset?.(); bars().forEach(b => move(b, [{}, { opacity: 0 }], 200, leaves)); await hooks.edit(s, from, im); if (document.body.dataset.view !== 'viewer') quit(); };
  box.addEventListener('scroll', () => { const i = limit(Math.round(box.scrollLeft / box.clientWidth), 0, L.length - 1); if (i !== at && slides.length) { at = i; fill(i); fill(i + 1); fill(i - 1); clearTimeout(sT); sT = setTimeout(settle, 90); } }, { passive: true }); new ResizeObserver(() => { if (slides.length) box.scrollLeft = at * box.clientWidth; }).observe(box);
  $('vShare').onclick = async e => { const b = e.currentTarget, s = L[at], my = run; b.disabled = true; try { if (!galerie.has(s.id) && !isVideo(s)) toast('Foto wird vorbereitet …'); const f = await galerie.file(s, () => my === run); if (f && await galerie.send([f])) { await galerie.mark([s]); hooks.badge(); } } catch (x) { console.warn(x); toast('Das hat nicht geklappt. Versuch es noch mal.'); } b.disabled = false; };
  $('vDel').onclick = async () => { const s = L[at]; if (await ask(`${gone(1)} endgültig aus Motiv gelöscht. ${lost([s])}`, [isVideo(s) ? 'Video löschen' : 'Foto löschen', 'red']) !== 0) return; await store.del(s.id); galerie.forget(s.id); hooks.badge(); const n = L[at + 1] || L[at - 1], im = slides[at]?.querySelector('img'); if (im) await move(im, [{}, { opacity: 0, transform: 'scale(.8)' }], 260, leaves).done; n ? open(n.id, from) : from === 'roll' ? roll() : hooks.cam(); };
  const V = $('vOrig'); let t0 = 0, offT = 0; V.addEventListener('pointerdown', e => { t0 = Date.now(); clearTimeout(offT); try { V.setPointerCapture(e.pointerId); } catch { } was(true); });
  for (const n of ['pointerup', 'pointercancel']) V.addEventListener(n, () => { offT = setTimeout(() => was(false), Math.max(0, 1300 - (Date.now() - t0))); }); V.onclick = e => { if (e.detail === 0) { was(true); clearTimeout(offT); offT = setTimeout(() => was(false), 2000); } };
  const pos = $('vPos'); pos.oninput = () => { let v = slides[at]?.querySelector('video'); if (!v) { play(); v = slides[at].querySelector('video'); v.pause(); } play.drag = true; const s = L[at], T = Number.isFinite(v.duration) ? v.duration : s.dur / 1000; v.currentTime = pos.value / 1000 * T; $('vNow').textContent = short(pos.value / 1000 * T * 1000); }; pos.onchange = () => { play.drag = false; };
  $('pick').onclick = () => choose(!chosen); $('news').onclick = async () => { if (await galerie.save()) { hooks.badge(); L = (await store.all()).reverse(); fresh(); } };
  $('manyDel').onclick = async () => { const C = [...chosen]; if (!C.length || await ask(`${gone(C.length)} endgültig aus Motiv gelöscht. ${lost(C)}`, [C.length === 1 ? 'Löschen' : `${C.length} Aufnahmen löschen`, 'red']) !== 0) return; for (const s of C) { await store.del(s.id); galerie.forget(s.id); } hooks.badge(); roll(); };
  $('manyShare').onclick = async () => { const C = [...chosen]; if (!C.length) return; toast('Wird vorbereitet …'); try { const F = []; for (const s of C) F.push(await galerie.file(s)); if (await galerie.send(F)) { await galerie.mark(C); hooks.badge(); choose(false); } } catch (x) { console.warn(x); toast('Das hat nicht geklappt. Versuch es mit weniger Aufnahmen.'); } };
}
