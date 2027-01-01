// Einstellungen: eine Seite mit Unterseiten, aufgebaut wie in iOS.
import * as cam from './camera.js';
import { FILMS, film } from './film.js';
import * as store from './store.js';
import { DIRECT } from './galerie.js';
import { $, el, icon, ico, ask, toast, komma } from './ui.js';
import { move, leaves } from './bewegung.js';
import { SIZES, can } from './video.js';

const set = cam.set, NATIVE = 'switch' in HTMLInputElement.prototype; let hooks = {}; const stack = [];
const TEXT = n => el('span', { textContent: n });
function toggle(n, get, put) { const i = el('input', { type: 'checkbox', checked: get(), onchange: () => put(i.checked) }); if (NATIVE) i.setAttribute('switch', ''); else i.className = 'sw'; i.setAttribute('role', 'switch'); return el('label', { className: 'row' }, TEXT(n), i); }
const sw = (n, k) => toggle(n, () => set[k], v => cam.setting(k, v));
function link(n, value, page) { const s = el('small'), b = el('button', { className: 'row', onclick: () => push(page) }, TEXT(n), s); b.insertAdjacentHTML('beforeend', icon('next')); b.fresh = () => { s.textContent = value?.() || ''; }; b.fresh(); return b; }
function picks(list, cur, pick) { const B = list.map(([v, n, d]) => { const b = el('button', { className: 'row pick', onclick: () => { pick(v); mark(v); } }, el('span', {}, n, ...(d ? [el('small', { textContent: d })] : []))); b.insertAdjacentHTML('beforeend', icon('check')); b.setAttribute('role', 'radio'); return b; }), mark = v => B.forEach((b, i) => b.setAttribute('aria-checked', list[i][0] === v)); mark(cur()); return B; }
const act = (n, f, c = '') => el('button', { className: 'row act ' + c, textContent: n, onclick: f });
const group = (head, rows, foot) => el('section', {}, ...(head ? [el('h3', { textContent: head })] : []), el('div', { className: 'cells' }, ...rows), ...(foot ? [el('p', { textContent: foot })] : []));

/* ---------- Seiten ---------- */
const resName = () => `${SIZES[set.res][2].replace(' HD', '')}, ${set.fps} fps`;
const home = () => ['Kamera', [
  group('Galerie', [sw('Nach jeder Aufnahme sichern', 'save')], DIRECT ? 'Ist der Schalter an, landet jede Aufnahme sofort in deiner Galerie. Ist er aus, sammelt Motiv sie, und du sicherst alle mit dem Pfeil neben dem Auslöser.' : 'Ist der Schalter an, öffnet sich nach jeder Aufnahme ein Fenster. Dort tippst du auf „Bild sichern“. Ist er aus, sammelt Motiv deine Aufnahmen, und du sicherst alle auf einmal mit dem Pfeil neben dem Auslöser. Ganz ohne Tippen erlaubt das iPhone es einer Web-App nicht.'),
  group('Modus Motiv', [sw('Automatisch suchen', 'find'), sw('Automatisch heranzoomen', 'zoom'), sw('Automatisch auslösen', 'auto'), sw('Nur gute Motive', 'strict')], 'Diese Schalter gelten nur im Modus Motiv. Foto, Porträt und Video funktionieren wie eine normale Kamera. Mit „Automatisch auslösen“ fotografiert die App selbst, sobald das Motiv ruhig in der Mitte ist. Mit „Nur gute Motive“ bleibt der Auslöser gesperrt, wenn nichts Gutes zu sehen ist.'),
  group('Bearbeiten', [sw('Automatisch bearbeiten', 'fix')], 'Motiv stimmt jedes Foto selbst ab: Helligkeit, Lichter, Schatten, Kontrast, Farbe und Schärfe. Bist du auf dem gefundenen Motiv, richtet sich alles nach ihm, und der Sucher zeigt schon das fertige Bild. Schief gehaltene Motive rückt es gerade. Beim Bearbeiten kannst du alles ändern oder zurücknehmen.'),
  group('Fotos', [link('Stil', () => set.style === 'auto' ? 'Automatisch' : film(set.style).name, style), sw('Nachtaufnahme bei wenig Licht', 'night'), sw('Nach der Aufnahme bearbeiten', 'edit'), sw('Datum einblenden', 'date')]),
  ...(can() ? [group('Video', [link('Video aufnehmen', resName, video), sw('Ton aufnehmen', 'mic')])] : []),
  group('Bildaufbau', [sw('Raster', 'grid'), sw('Ausrichtung', 'level'), sw('Frontkamera spiegeln', 'mirror')], 'Die Ausrichtung zeigt eine Linie, wenn du das Handy fast gerade hältst. Sie wird gelb, sobald es genau passt.'),
  group('', [link('Einstellungen beibehalten', null, keep), sw('Auslöseton', 'sound')]),
  group('', [link('Datenschutz und Speicher', null, privacy), link('Über Motiv', null, about)]),
  group('', [act('Einstellungen zurücksetzen', async () => { if (await ask('Alle Kameraeinstellungen auf den Anfang zurücksetzen? Deine Fotos bleiben erhalten.', ['Zurücksetzen', 'red']) === 0) { cam.reset(); const y = stack[0].querySelector('.scroll').scrollTop; stack[0].replaceWith(stack[0] = build(home, true)); stack[0].querySelector('.scroll').scrollTop = y; toast('Zurückgesetzt'); } })]),
]];
const style = () => ['Stil', [group('', picks([['natur', 'Standard', 'Wie gesehen'], ['auto', 'Automatisch', 'Passend zum Motiv und zum Licht']], () => set.style, pickStyle)), group('Filme', picks(FILMS.slice(1).map(f => [f.id, f.name, f.note]), () => set.style, pickStyle), 'Den Stil kannst du bei jedem Foto später ändern oder entfernen.')]];
function pickStyle(v) { cam.setting('style', v); stack.at(-1).querySelectorAll('.pick').forEach(b => b.setAttribute('aria-checked', b.querySelector('span').firstChild.textContent === (v === 'auto' ? 'Automatisch' : film(v).name))); }
const SIZE = { 720: 40, 1080: 90, 2160: 340 };
const video = () => ['Video aufnehmen', [group('Auflösung', picks([2160, 1080, 720].map(r => [r, SIZES[r][2], `Etwa ${SIZE[r]} MB pro Minute bei 30 fps`]), () => set.res, v => cam.setting('res', v))), group('Bildrate', picks([[24, '24 fps', 'Wirkt wie im Kino'], [30, '30 fps', 'Standard'], [60, '60 fps', 'Flüssig bei schneller Bewegung']], () => set.fps, v => cam.setting('fps', v)), 'Kann dein Gerät eine Einstellung nicht, nimmt die App die nächstbeste. Was wirklich läuft, steht beim Filmen oben rechts.')]];
const held = (n, k, foot) => group('', [toggle(n, () => set.keep[k], v => cam.setting('keep', { ...set.keep, [k]: v }))], foot);
const keep = () => ['Einstellungen beibehalten', [
  held('Kameramodus', 'mode', 'Öffnet die App mit dem letzten Modus, zum Beispiel Motiv oder Video, statt immer mit Foto.'), held('Blitz', 'flash', 'Behält die Blitzeinstellung, statt auf Automatisch zurückzugehen.'), held('Timer', 'timer', 'Behält den Timer, statt ihn auszuschalten.'),
  held('Belichtung', 'ev', 'Behält die Belichtung, statt sie auf null zu stellen.'), held('Stil', 'style', 'Behält den gewählten Stil, statt auf Standard zurückzugehen.'), held('Format', 'ratio', 'Behält das Seitenverhältnis, statt auf 3:4 zurückzugehen.'),
]];
const mb = b => b > 1e9 ? komma(b / 1e9) + ' GB' : (b < 1e7 ? komma(b / 1e6) : Math.round(b / 1e6)) + ' MB', amount = (n, b) => n ? `${n}, ${mb(b)}` : 'Keine';
function privacy() {
  const n = el('small'), v = el('small'), m = el('small'), line = (t, s) => el('div', { className: 'row' }, TEXT(t), s);
  const count = async () => { const L = await store.all(), V = L.filter(s => s.kind === 'video'), z = A => A.reduce((a, s) => a + (s.blob?.size || 0) + (s.thumb?.size || 0), 0); n.textContent = amount(L.length - V.length, z(L) - z(V)); v.textContent = amount(V.length, z(V)); }; count();
  (async () => { let s = 0; for (const k of await caches?.keys?.() || []) if (k.startsWith('motiv-')) for (const r of await (await caches.open(k)).matchAll()) s += +r.headers.get('content-length') || 0; m.textContent = s ? mb(s) : 'rund 130 MB'; })().catch(() => { m.textContent = 'rund 130 MB'; });
  return ['Datenschutz und Speicher', [
    group('Deine Bilder', [el('div', { className: 'row text', textContent: 'Die ganze Bilderkennung läuft auf deinem Gerät. Kein Foto, kein Video und kein Kamerabild wird irgendwohin geschickt.' })]),
    group('Speicher', [line('Fotos', n), line('Videos', v), line('App und Bilderkennung', m)], 'Löschst du die App oder ihre Daten, sind die Aufnahmen hier weg. Was du mit dem Pfeil neben dem Auslöser gesichert hast, bleibt in deiner Fotos-App.'),
    group('', [act('Alle Aufnahmen löschen', async () => { const L = await store.all(); if (!L.length) return toast('Hier ist nichts zu löschen'); if (await ask(`${L.length === 1 ? 'Die Aufnahme wird' : `Alle ${L.length} Aufnahmen werden`} endgültig aus dieser App gelöscht.${(n => n ? ` ${n === 1 ? 'Eine ist' : `${n} sind`} noch nicht in deiner Fotos-App gesichert.` : '')(L.filter(s => !s.saved).length)}`, ['Alle löschen', 'red']) === 0) { for (const s of L) await store.del(s.id); count(); hooks.badge(); toast('Gelöscht'); } }, 'red')]),
  ]];
}
const about = () => { const v = el('small'); caches?.keys?.().then(K => { const n = Math.max(0, ...K.map(k => +/^motiv-v(\d+)$/.exec(k)?.[1] || 0)); if (n) v.textContent = `Version ${n}`; }).catch(() => { }); return ['Über Motiv', [
  el('div', { className: 'brand' }, el('img', { src: 'icon-192.png', alt: '' }), el('h2', { textContent: 'Motiv' }), el('p', { textContent: 'Die Kamera, die das Motiv findet.' }), v),
  group('Mitgeliefert', [['Bilderkennung', 'SigLIP 2 und MediaPipe von Google (Apache 2.0)'], ['Porträt', 'Depth Anything V2 Small (Apache 2.0)'], ['Rechenkern', 'ONNX Runtime von Microsoft (MIT)'], ['Schriften', 'Inter, Instrument Serif, Courier Prime (OFL)'], ['Beispielfoto', 'Rachel Michetti (CC0)']].map(([a, b]) => el('div', { className: 'row text' }, el('b', { textContent: a }), el('small', { textContent: b })))),
]]; };

/* ---------- Blättern ---------- */
function build(page, first) {
  const [title, kids] = page(), s = el('div', { className: 'scroll' }, el('h1', { textContent: title }), ...kids), p = el('div', { className: 'page' }, el('header', {}, ico(first ? 'close' : 'back', first ? 'Schließen' : 'Zurück', first ? close : back), el('h2', { textContent: title }), el('span')), s);
  s.onscroll = () => p.classList.toggle('deep', s.scrollTop > 44); return p;
}
function push(page) { const old = stack.at(-1), p = build(page, !old); stack.push(p); $('prefs').append(p); if (old) { move(p, [{ transform: 'translateX(100%)' }, { transform: 'none' }], 520); old.slid = move(old, [{ transform: 'none', opacity: 1 }, { transform: 'translateX(-28%)', opacity: .4 }], 520, leaves); old.inert = true; } }
function back() { const p = stack.pop(), old = stack.at(-1); old.inert = false; old.querySelectorAll('.row').forEach(b => b.fresh?.()); old.slid?.cancel(); move(old, [{ transform: 'translateX(-28%)', opacity: .4 }, { transform: 'none', opacity: 1 }], 480); p.inert = true; move(p, [{}, { transform: 'translateX(100%)' }], 480, leaves).done.then(() => p.remove()); }
export function open(what) { const d = $('prefs'); if (d.open) return; stack.length = 0; d.replaceChildren(); push(what === 'privacy' ? privacy : home); d.showModal(); d.querySelector('button')?.blur(); }
function close() { const d = $('prefs'); if (d.classList.contains('bye')) return; d.classList.add('bye'); const a = move(d, [{}, { transform: 'translateY(100%)' }], 420, leaves); a.done.then(() => { d.close(); d.classList.remove('bye'); a.cancel(); }); }
export function init(h) {
  hooks = h; const d = $('prefs'); d.addEventListener('close', () => { d.replaceChildren(); stack.length = 0; cam.resume(); }); d.addEventListener('cancel', e => { e.preventDefault(); stack.length > 1 ? back() : close(); });
  // Vom linken Rand nach rechts wischen geht zurück
  let x0 = null; d.addEventListener('pointerdown', e => { x0 = e.clientX < 34 ? e.clientX : null; }); d.addEventListener('pointerup', e => { if (x0 != null && e.clientX - x0 > 70) stack.length > 1 ? back() : 0; x0 = null; });
}
