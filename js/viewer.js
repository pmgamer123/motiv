// Mediathek und Ansicht einer einzelnen Aufnahme: wischen, vergrößern, abspielen, teilen, löschen.
import { load, shrink, shared, mount, toBlob, film } from './film.js';
import { $, el, icon, ico, ask, sheet, toast, limit, komma } from './ui.js';
import { short } from './video.js';
import * as store from './store.js';

let hooks = {}, L = [], at = 0, run = 0, slides = [], urls = new Set(), chosen = null, from = 'cam';
const url = b => { const u = URL.createObjectURL(b); urls.add(u); return u; }, clean = () => { urls.forEach(u => URL.revokeObjectURL(u)); urls.clear(); };
const isVideo = s => s.kind === 'video', wait = ms => new Promise(r => setTimeout(r, ms));
const day = ts => { const d = new Date(ts), t = new Date(), n = Math.round((new Date(t.getFullYear(), t.getMonth(), t.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5); return n === 0 ? 'Heute' : n === 1 ? 'Gestern' : d.toLocaleDateString('de-DE', { day: 'numeric', month: 'long', ...(d.getFullYear() !== t.getFullYear() ? { year: 'numeric' } : {}) }); };
const time = ts => new Date(ts).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
const name = (s, type) => { const d = new Date(s.ts), p = n => String(n).padStart(2, '0'); return `Motiv_${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}.${/mp4/.test(type) ? 'mp4' : /webm/.test(type) ? 'webm' : 'jpg'}`; };

/* ---------- Fertige Datei zum Teilen ---------- */
const files = new Map(); // id -> Datei in voller Größe, nur die letzten paar
async function file(s, go = () => true, img) {
  if (isVideo(s)) return new File([s.blob], name(s, s.mime || s.blob.type), { type: s.mime || s.blob.type }); const old = files.get(s.id); if (old) return old;
  img ??= await load(s.blob); if (!go()) return null; const lab = shared(); lab.source(img); const out = mount(lab.render(s, 4096), s), b = await toBlob(out, .95); out.width = out.height = 1;
  const f = new File([b], name(s, 'image/jpeg'), { type: 'image/jpeg' }); files.set(s.id, f); while (files.size > 4) files.delete(files.keys().next().value); return f;
}
export const forget = id => files.delete(id);
// Teilen geht nur kurz nach einem Tippen. Hat das Fertigstellen zu lange gedauert, frage ich noch einmal.
async function send(F) {
  if (navigator.canShare?.({ files: F })) {
    try { await navigator.share({ files: F }); return true; } catch (e) { if (e.name === 'AbortError') return false; }
    return new Promise(ok => { let r = false; const d = sheet(() => ok(r), el('p', { textContent: `${F.length === 1 ? 'Deine Aufnahme ist' : `${F.length} Aufnahmen sind`} bereit. Mit „Sichern“ im nächsten Fenster landen sie in deinen Fotos.` }), el('button', { className: 'wide', textContent: 'Teilen oder sichern', onclick: async () => { try { await navigator.share({ files: F }); r = true; } catch { } d.close(); } }), el('button', { className: 'wide', textContent: 'Abbrechen', onclick: () => d.close() })); });
  }
  for (const f of F) { const u = URL.createObjectURL(f); el('a', { href: u, download: f.name }).click(); setTimeout(() => URL.revokeObjectURL(u), 30000); await wait(250); } toast(F.length === 1 ? 'Heruntergeladen' : `${F.length} Dateien heruntergeladen`); return true;
}

/* ---------- Mediathek ---------- */
const count = () => { const v = L.filter(isVideo).length, f = L.length - v, n = (k, a, b) => k ? `${k} ${k === 1 ? a : b}` : ''; return [n(f, 'Foto', 'Fotos'), n(v, 'Video', 'Videos')].filter(Boolean).join(', '); };
export async function roll() {
  run++; quit(); hooks.show('roll'); clean(); L = (await store.all()).reverse(); choose(false); const g = $('grid'), cells = L.map(s => { const d = new Date(s.ts), b = el('button', { onclick: () => tap(s, b) }, el('img', { src: url(s.thumb || s.blob), alt: `${isVideo(s) ? 'Video' : s.label}, ${day(s.ts)} ${time(d)}`, loading: 'lazy', draggable: false })); if (isVideo(s)) b.append(el('span', { textContent: short(s.dur) })); b.insertAdjacentHTML('beforeend', `<i>${icon('check')}</i>`); return b; });
  $('pick').hidden = !L.length; $('rollNote').textContent = count();
  if (!L.length) { const e = el('div', { className: 'empty' }, el('h2', { textContent: 'Keine Aufnahmen' }), el('p', { textContent: 'Fotos und Videos, die du hier machst, erscheinen in der Mediathek.' }), el('button', { className: 'pill', textContent: 'Zur Kamera', onclick: hooks.cam })); e.insertAdjacentHTML('afterbegin', icon('style')); g.replaceChildren(e); return; }
  g.replaceChildren(...cells); g.scrollTop = g.scrollHeight; if (!await store.persistent()) toast('Dieser Browser speichert nichts dauerhaft. Sichere deine Aufnahmen, bevor du schließt.');
}
function choose(on) { chosen = on ? new Set() : null; $('pick').textContent = on ? 'Fertig' : 'Auswählen'; $('many').hidden = !on; $('add').hidden = on; $('grid').querySelectorAll('.ok').forEach(b => b.classList.remove('ok')); mark(); }
function mark() { const n = chosen?.size || 0; $('manyN').textContent = n ? `${n} ausgewählt` : 'Aufnahmen auswählen'; $('manyShare').disabled = $('manyDel').disabled = !n; $('many').classList.toggle('none', !n); }
function tap(s, b) { if (!chosen) return open(s.id, 'roll'); chosen.has(s) ? chosen.delete(s) : chosen.add(s); b.classList.toggle('ok', chosen.has(s)); mark(); }
const gone = n => n === 1 ? 'Diese Aufnahme wird' : `${n} Aufnahmen werden`;

/* ---------- Eine Aufnahme ---------- */
export async function open(id, back = 'cam') {
  const my = ++run; from = back; L = (await store.all()).reverse(); if (my !== run) return; if (!L.length) return roll(); at = L.findIndex(s => s.id === id); if (at < 0) at = L.length - 1;
  hooks.show('viewer'); clean(); $('viewer').classList.remove('bare'); slides = L.map(() => el('div', { className: 'slide' })); const box = $('slides'); box.replaceChildren(...slides); box.scrollLeft = at * box.clientWidth; $('vBack').setAttribute('aria-label', back === 'roll' ? 'Zur Mediathek' : 'Zurück zur Kamera'); $('vAll').style.visibility = back === 'roll' ? 'hidden' : ''; settle();
}
export const shown = () => L[at];
function fill(i) { // Platz i mit dem kleinen Bild füllen, Videos bekommen ihren Abspielknopf
  const s = L[i], d = slides[i]; if (!s || d.firstChild) return; const im = el('img', { src: url(s.thumb || s.blob), alt: isVideo(s) ? 'Video' : s.label, draggable: false }); d.append(im); if (isVideo(s)) d.append(ico('play', 'Abspielen', e => { e.stopPropagation(); play(); }, 'round glass play')); else zoomable(d, im);
}
async function settle() {
  const my = run, i = at, s = L[i]; if (!s) return; for (const k of [i, i - 1, i + 1]) fill(k); slides.forEach((d, k) => { if (Math.abs(k - i) > 2) d.replaceChildren(); else if (k !== i) { const v = d.querySelector('video'); if (v) { v.pause(); v.remove(); d.classList.remove('run'); } d.reset?.(); } });
  $('vDay').textContent = day(s.ts); $('vTime').textContent = time(s.ts); $('vEdit').hidden = isVideo(s); $('vSeek').hidden = !isVideo(s); const go = () => my === run && at === i;
  if (isVideo(s)) { $('vPos').value = 0; $('vNow').textContent = '0:00'; $('vEnd').textContent = short(s.dur); return; }
  await wait(120); if (!go()) return; const im = slides[i].querySelector('img'), done = files.get(s.id); if (done) { im.src = url(done); return; }
  try { // erst passend für den Bildschirm, dann in Ruhe die volle Größe zum Teilen
    const img = await load(s.blob); if (!go()) return; const lab = shared(); lab.source(shrink(img, 2000)); const b = await toBlob(mount(lab.render(s, 1700), s), .92); if (!go()) return; im.src = url(b); await wait(500); if (!go()) return; const f = await file(s, go, img); if (f && go()) im.src = url(f);
  } catch (e) { console.warn('Ansicht', e); }
}
function zoomable(d, im) { // zwei Finger oder Doppeltippen vergrößern, nach unten ziehen schließt
  const P = new Map(); let k = 1, x = 0, y = 0, d0 = 0, k0 = 1, p0 = null, last = 0, moved = false, timer = 0;
  const box = $('slides'), put = (ms = 0) => { im.style.transition = ms ? `transform ${ms}ms cubic-bezier(.3,.9,.3,1)` : 'none'; const W = d.clientWidth * (k - 1) / 2, H = d.clientHeight * (k - 1) / 2; x = limit(x, -W, W); if (k > 1) y = limit(y, -H, H); im.style.transform = `translate(${x}px,${y}px) scale(${k})`; d.style.touchAction = k > 1 ? 'none' : ''; box.style.overflowX = k > 1 ? 'hidden' : ''; };
  d.reset = () => { if (k !== 1 || y) { k = 1; x = y = 0; put(); } };
  d.addEventListener('pointerdown', e => { P.set(e.pointerId, { x: e.clientX, y: e.clientY }); moved = P.size > 1; p0 = { x: e.clientX, y: e.clientY, ox: x, oy: y }; if (P.size === 2) { const [a, b] = [...P.values()]; d0 = Math.hypot(a.x - b.x, a.y - b.y); k0 = k; d.style.touchAction = 'none'; } });
  d.addEventListener('pointermove', e => { if (!P.has(e.pointerId)) return; P.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (P.size === 2) { const [a, b] = [...P.values()]; k = limit(k0 * Math.hypot(a.x - b.x, a.y - b.y) / d0, 1, 6); return put(); } const dx = e.clientX - p0.x, dy = e.clientY - p0.y; if (Math.hypot(dx, dy) > 8) moved = true; if (!moved || d0) return; if (k > 1) { x = p0.ox + dx; y = p0.oy + dy; put(); } else if (dy > 0 && dy > Math.abs(dx)) { y = dy; im.style.transition = 'none'; im.style.transform = `translateY(${y}px) scale(${1 - Math.min(.3, y / 1400)})`; } });
  const end = e => { if (!P.delete(e.pointerId)) return; if (P.size) return; const pinched = d0; d0 = 0; if (k <= 1.02) { k = 1; if (!pinched && y > 110 && e.type === 'pointerup') { y = 0; leave(); return; } y = 0; } put(220); if (moved || e.type !== 'pointerup') return; if (Date.now() - last < 280) { clearTimeout(timer); last = 0; if (k > 1) { k = 1; x = y = 0; } else { k = 2.5; x = (d.clientWidth / 2 - e.clientX) * 1.5; y = (d.clientHeight / 2 - e.clientY) * 1.5; } put(280); } else { last = Date.now(); timer = setTimeout(() => $('viewer').classList.toggle('bare'), 290); } };
  for (const n of ['pointerup', 'pointercancel']) d.addEventListener(n, end);
}
function play() {
  const d = slides[at], s = L[at]; let v = d.querySelector('video'); if (v) { if (v.paused) v.play(); else v.pause(); return; }
  v = el('video', { src: url(s.blob), playsInline: true, controls: false }); v.setAttribute('playsinline', ''); const T = () => Number.isFinite(v.duration) ? v.duration : s.dur / 1000, show = () => { if (d !== slides[at]) return; $('vNow').textContent = short(v.currentTime * 1000); if (!play.drag) $('vPos').value = v.currentTime / T() * 1000; };
  v.onplay = () => { d.classList.add('run'); }; v.onpause = () => d.classList.remove('run'); v.ontimeupdate = show; v.onended = () => { v.currentTime = 0; $('viewer').classList.remove('bare'); }; v.onerror = () => { v.remove(); d.classList.remove('run'); toast('Dieses Video lässt sich hier nicht abspielen.'); }; v.onclick = play; d.insertBefore(v, d.lastChild); v.play().catch(() => { });
}
const quit = () => { slides.forEach(d => d.querySelector('video')?.pause()); $('slides').replaceChildren(); slides = []; $('slides').style.overflowX = ''; };
function leave() { run++; quit(); from === 'roll' ? roll() : hooks.cam(); }
function info() {
  const s = L[at], mp = s.w * s.h / 1e6, k = s.look || {}, rows = [['Aufgenommen', `${day(s.ts)}, ${time(s.ts)}`], ...(isVideo(s) ? [['Dauer', short(s.dur)]] : [['Motiv', s.label]]), ['Größe', `${Math.round(s.w * (s.crop?.w || 1))} × ${Math.round(s.h * (s.crop?.h || 1))}${isVideo(s) ? '' : `, ${komma(mp * (s.crop?.w || 1) * (s.crop?.h || 1))} MP`}`], ...(isVideo(s) ? [] : [['Stil', film(k.film).name]]), ['Speicher', `${komma(s.blob.size / 1e6)} MB`]];
  const d = sheet(null, el('h2', { textContent: 'Informationen' }), el('dl', {}, ...rows.flatMap(([a, b]) => [el('dt', { textContent: a }), el('dd', { textContent: b })])), el('button', { className: 'wide', textContent: 'Fertig', onclick: () => d.close() }));
}

export function init(h) {
  hooks = h; const box = $('slides'); let sT = 0; $('rollBack').onclick = hooks.cam; $('vBack').onclick = leave; $('vAll').onclick = roll; $('vInfo').onclick = info; $('vEdit').onclick = () => { const s = L[at]; run++; quit(); hooks.edit(s, from); };
  box.addEventListener('scroll', () => { const i = limit(Math.round(box.scrollLeft / box.clientWidth), 0, L.length - 1); if (i !== at && slides.length) { at = i; fill(i); fill(i + 1); fill(i - 1); clearTimeout(sT); sT = setTimeout(settle, 90); } }, { passive: true }); new ResizeObserver(() => { if (slides.length) box.scrollLeft = at * box.clientWidth; }).observe(box);
  $('vShare').onclick = async e => { const b = e.currentTarget, s = L[at], my = run; b.disabled = true; try { if (!files.has(s.id) && !isVideo(s)) toast('Foto wird vorbereitet …'); const f = await file(s, () => my === run); if (f) await send([f]); } catch (x) { console.warn(x); toast('Das hat nicht geklappt. Versuch es noch mal.'); } b.disabled = false; };
  $('vDel').onclick = async () => { const s = L[at]; if (await ask(`${gone(1)} endgültig aus Motiv gelöscht. Was du in deinen Fotos gesichert hast, bleibt dort.`, [isVideo(s) ? 'Video löschen' : 'Foto löschen', 'red']) !== 0) return; await store.del(s.id); forget(s.id); hooks.badge(); const n = L[at + 1] || L[at - 1]; n ? open(n.id, from) : leave(); };
  const pos = $('vPos'); pos.oninput = () => { let v = slides[at]?.querySelector('video'); if (!v) { play(); v = slides[at].querySelector('video'); v.pause(); } play.drag = true; const s = L[at], T = Number.isFinite(v.duration) ? v.duration : s.dur / 1000; v.currentTime = pos.value / 1000 * T; $('vNow').textContent = short(pos.value / 1000 * T * 1000); }; pos.onchange = () => { play.drag = false; };
  $('pick').onclick = () => choose(!chosen);
  $('manyDel').onclick = async () => { const C = [...chosen]; if (!C.length || await ask(`${gone(C.length)} endgültig aus Motiv gelöscht.`, [C.length === 1 ? 'Löschen' : `${C.length} Aufnahmen löschen`, 'red']) !== 0) return; for (const s of C) { await store.del(s.id); forget(s.id); } hooks.badge(); roll(); };
  $('manyShare').onclick = async () => { const C = [...chosen]; if (!C.length) return; toast('Wird vorbereitet …'); try { const F = []; for (const s of C) F.push(await file(s)); if (await send(F)) choose(false); } catch (x) { console.warn(x); toast('Das hat nicht geklappt. Versuch es mit weniger Aufnahmen.'); } };
}
