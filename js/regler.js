// Menü über dem Auslöser: Sechs-Punkte-Knopf oder nach oben wischen. Jede Kachel öffnet ihre eigenen Regler.
import * as cam from './camera.js';
import { FILMS, LOOK0, film, shared } from './film.js';
import { $, el, icon, komma, ruler, seg, put } from './ui.js';
import { move } from './bewegung.js';
import { SIZES } from './video.js';
import { BLENDEN } from './schaerfe.js';
import { POSES, GROUPS, byId, drawPose, into } from './posen.js';

const set = cam.set, S = cam.state; let hooks = {}, open = false, at = null;
const plus = v => (v > .04 ? '+' : '') + komma(v), name = r => cam.LIVE.find(([v]) => v === r)?.[1] || r, FLASH = { auto: 'Auto', on: 'Ein', off: 'Aus' };
const styleName = () => set.style === 'auto' ? 'Auto' : film(set.style).name, hunt = () => set.auto ? 'auto' : set.find ? 'find' : 'aus';
const T = {
  flash: { n: 'Blitz', i: () => ({ on: 'flash', off: 'flashOff', auto: 'flashAuto' }[set.flash]), v: () => FLASH[set.flash], on: () => set.flash === 'on', p: () => seg([['auto', 'Auto'], ['on', 'Ein'], ['off', 'Aus']], set.flash, v => { cam.setting('flash', v); cam.blind(); }) },
  light: { n: 'Licht', i: () => 'torch', v: () => S.lamp ? 'Ein' : 'Aus', on: () => S.lamp, t: () => cam.flash() },
  night: { n: 'Nacht', i: () => 'moon', v: () => set.night ? 'Auto' : 'Aus', on: () => cam.night(), t: () => cam.setting('night', !set.night) },
  f: { n: 'Blende', i: () => 'aper', v: () => 'ƒ' + komma(set.f), on: () => true, p: () => { const B = BLENDEN, at = B.indexOf(set.f); return ruler({ name: 'Blende', min: 0, max: B.length - 1, zero: B.indexOf(2.8), value: at < 0 ? 6 : at, tick: 1, px: 22, text: v => 'ƒ' + komma(B[Math.round(v)]), on: v => cam.setting('f', B[Math.round(v)]) }); } },
  hunt: { n: 'Motivsuche', i: () => 'spark', v: () => ({ aus: 'Tippen', find: 'Auto', auto: 'Auslösen' }[hunt()]), on: () => hunt() !== 'aus', p: () => [seg([['aus', 'Auf Tippen'], ['find', 'Automatisch'], ['auto', 'Mit Auslösen']], hunt(), v => { cam.setting('find', v === 'find'); cam.setting('auto', v === 'auto'); note(); }), el('p', { className: 'note' })] },
  timer: { n: 'Timer', i: () => 'timer', v: () => set.timer ? `${set.timer} s` : 'Aus', on: () => set.timer > 0, p: () => seg([[0, 'Aus'], [3, '3 s'], [5, '5 s'], [10, '10 s']], set.timer, v => cam.setting('timer', v)) },
  ev: { n: 'Belichtung', i: () => 'ev', v: () => plus(set.ev), on: () => Math.abs(set.ev) > .04, p: () => ruler({ name: 'Belichtung', min: -2, max: 2, value: set.ev, tick: .1, px: 11, text: plus, on: v => cam.setting('ev', Math.round(v * 10) / 10) }) },
  style: { n: 'Stile', i: () => 'style', v: styleName, on: () => set.style !== 'natur', p: styles },
  pose: { n: 'Posen', i: () => 'figure', v: () => S.pose ? 'Ein' : 'Aus', on: () => !!S.pose, p: poses },
  ratio: { n: 'Format', i: () => 'ratio', v: () => name(S.ratio), on: () => S.ratio !== '3:4', p: () => seg(cam.LIVE, S.ratio, cam.ratio) },
  fix: { n: 'Automatik', i: () => 'wand', v: () => set.fix ? 'Ein' : 'Aus', on: () => set.fix, t: () => cam.setting('fix', !set.fix) },
  grid: { n: 'Raster', i: () => 'grid', v: () => set.grid ? 'Ein' : 'Aus', on: () => set.grid, t: () => cam.setting('grid', !set.grid) },
  res: { n: 'Auflösung', i: () => 'film', v: () => SIZES[set.res][2].replace(' HD', ''), on: () => set.res !== 1080, p: () => seg([[720, '720p'], [1080, '1080p'], [2160, '4K']], set.res, v => cam.setting('res', v)) },
  fps: { n: 'Bildrate', i: () => 'fps', v: () => `${set.fps} fps`, on: () => set.fps !== 30, p: () => seg([[24, '24'], [30, '30'], [60, '60']], set.fps, v => cam.setting('fps', v)) },
  mic: { n: 'Ton', i: () => set.mic ? 'mic' : 'micOff', v: () => set.mic ? 'Ein' : 'Aus', on: () => false, t: () => cam.setting('mic', !set.mic) },
  set: { n: 'Einstellungen', i: () => 'gear', v: () => '', on: () => false, t: () => { tray(false); hooks.settings(); } },
};
const SHOW = { foto: ['pose', 'night', 'timer', 'ev', 'style', 'ratio', 'fix', 'set'], portrait: ['f', 'pose', 'timer', 'ev', 'style', 'ratio', 'fix', 'set'], motiv: ['hunt', 'fix', 'timer', 'ev', 'style', 'ratio', 'grid', 'set'], video: ['light', 'timer', 'res', 'fps', 'mic', 'grid', 'set'] };
const NOTE = { aus: 'Die Suche startet, wenn du auf das Symbol neben dem Auslöser tippst.', find: 'Die Suche läuft von selbst. Ausgelöst wird, wenn du drückst.', auto: 'Sucht und fotografiert allein, sobald das Motiv ruhig in der Mitte ist.' };
const note = () => { const e = $('tray').querySelector('.note'); if (e) e.textContent = NOTE[hunt()]; };

function main() { return el('div', { className: 'tiles' }, ...SHOW[S.mode].map(k => { const t = T[k], b = el('button', { className: 'tile', onclick: () => t.t ? t.t() : go(k) }, el('i'), el('b', { textContent: t.n }), el('small')); b.dataset.k = k; return b; })); }
function paint() { $('tray').querySelectorAll('.tile').forEach(b => { const t = T[b.dataset.k], v = t.v(); put(b.firstChild, t.i()); b.classList.toggle('lit', t.on()); b.lastChild.textContent = v; b.setAttribute('aria-label', v ? `${t.n}, ${v}` : t.n); }); }
function go(k, quick) { // Kachel öffnen, k leer: zurück zur Übersicht. Die Höhe gleitet mit.
  const t = $('tray'), h0 = t.offsetHeight; at = k || null; const kids = k ? [el('header', {}, el('button', { className: 'round', 'data-i': 'back', innerHTML: icon('back'), ariaLabel: 'Alle Regler', onclick: () => go() }), el('h2', { textContent: T[k].n }), el('span'))].concat(T[k].p()) : [main()];
  const pane = el('div', { className: 'pane' }, ...kids); go.m?.cancel(); t.replaceChildren(pane); paint(); note(); if (quick || !h0) return; const h1 = t.offsetHeight; if (Math.abs(h1 - h0) > 2) go.m = move(t, [{ height: h0 + 'px' }, { height: h1 + 'px' }], 460); move(pane, [{ opacity: 0, transform: `translateX(${k ? 28 : -28}px)` }, {}], 460);
}
// Ohne Angabe: ist das Menü offen?
export function tray(on, k) {
  if (on === undefined) return open; if (on && (S.rec || S.still || !S.on)) return; if (on && open && !k) return; if (!on && !open) return; open = !!on; if (on) go(k, true); $('tray').classList.toggle('on', open); $('tray').inert = !open; $('cam').classList.toggle('menu', open); $('more').setAttribute('aria-expanded', open); if (!open) { at = null; cam.resume(); }
}

/* Stile: Vorschaubilder aus dem, was die Kamera gerade sieht */
function styles() {
  const box = el('div', { className: 'films' }), L = [['natur', 'Standard'], ['auto', 'Auto'], ...FILMS.slice(1).map(f => [f.id, f.name])], src = cam.frame(200);
  const B = L.map(([id, n]) => { const c = el('canvas', { width: 128, height: 128 }), b = el('button', { onclick: () => { cam.setting('style', id); mark(); b.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }); } }, c, el('span', { textContent: n })); b.dataset.f = id; return b; }), mark = () => B.forEach(b => b.setAttribute('aria-pressed', b.dataset.f === set.style));
  box.append(...B); mark(); requestAnimationFrame(() => B.find(b => b.dataset.f === set.style)?.scrollIntoView({ inline: 'center', block: 'nearest' }));
  if (src) try {
    const lab = shared(), q = Math.min(src.width, src.height), crop = { x: (1 - q / src.width) / 2, y: (1 - q / src.height) / 2, w: q / src.width, h: q / src.height }; lab.source(src);
    for (const b of B) { const x = b.firstChild.getContext('2d'); if (S.front) { x.translate(128, 0); x.scale(-1, 1); } x.drawImage(lab.render({ crop, look: { ...LOOK0, film: b.dataset.f === 'auto' ? 'natur' : b.dataset.f, grain: 0 } }, 128), 0, 0, 128, 128); if (b.dataset.f === 'auto') { b.classList.add('auto'); b.insertAdjacentHTML('beforeend', icon('spark')); } }
  } catch (e) { console.warn('Stile', e); }
  return box;
}

/* Posen: Umrisse, in die sich jemand hineinstellt */
function poses() {
  const box = el('div', { className: 'films poses' }); let g = S.pose ? byId(S.pose).group : poses.last || 0;
  const fill = () => {
    poses.last = g; const B = [[null, 'Ohne'], ...POSES.filter(p => p.group === g).map(p => [p.id, p.name])].map(([id, n]) => {
      const c = el('canvas', { width: 156, height: 208 }), b = el('button', { onclick: () => { cam.pose(id); mark(); b.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }); } }, c, el('span', { textContent: n })), x = c.getContext('2d'); b.dataset.f = id || '';
      if (id) drawPose(x, byId(id), into(byId(id), { x: 16, y: 16, w: 124, h: 176 })); else { x.strokeStyle = '#ffffffb3'; x.lineWidth = 5; x.lineCap = 'round'; x.beginPath(); x.arc(78, 104, 30, 0, 7); x.moveTo(57, 125); x.lineTo(99, 83); x.stroke(); } return b;
    }), mark = () => B.forEach(b => b.setAttribute('aria-pressed', b.dataset.f === (S.pose || ''))); box.replaceChildren(...B); box.scrollLeft = 0; mark(); requestAnimationFrame(() => S.pose && B.find(b => b.dataset.f === S.pose)?.scrollIntoView({ inline: 'center', block: 'nearest' }));
  }; fill(); return [seg(GROUPS.map((n, i) => [i, n]), g, v => { g = v; fill(); }, 'tight'), box];
}

/* Kopfleiste: was vom Üblichen abweicht, steht oben in der Mitte */
function status() {
  const quick = S.mode === 'motiv', box = $('status'), video = S.mode === 'video', chip = (k, t, i) => { const b = el('button', { onclick: () => T[k].p ? tray(true, k) : tray(true) }, ...(t ? [t] : [])); if (i) b.insertAdjacentHTML('afterbegin', icon(i)); b.setAttribute('aria-label', T[k].n); return b; }, L = [];
  if (video) { if (!set.mic || S.mute) L.push(chip('mic', '', 'micOff')); } else { if (cam.night()) L.push(chip('night', '', 'moon')); if (S.mode === 'portrait') L.push(chip('f', 'ƒ' + komma(set.f))); if (S.pose && !quick) L.push(chip('pose', '', 'figure')); if (set.style !== 'natur' && !quick) L.push(chip('style', styleName())); if (Math.abs(set.ev) > .04) L.push(chip('ev', plus(set.ev))); if (S.ratio !== '3:4' && !quick) L.push(chip('ratio', name(S.ratio))); if (S.mode === 'motiv' && hunt() === 'auto') L.push(chip('hunt', 'Auto', 'spark')); }
  if (set.timer && !quick) L.push(chip('timer', `${set.timer} s`, 'timer')); const key = L.map(b => b.textContent + b.getAttribute('aria-label')).join('|'); if (box.dataset.k !== key) { box.dataset.k = key; box.replaceChildren(...L); } box.hidden = !L.length;
  // Im Modus Motiv liegen Format, Timer, Blitz und Stil direkt oben
  const F = $('flash'), home = quick ? $('topStyle').parentNode : $('picX').parentNode; if (F.parentNode !== home) home.insertBefore(F, quick ? $('topStyle') : $('picX'));
  const q = S.ratio.split(':'), r = S.wide ? [...q].reverse() : q; $('topForm').querySelector('span').textContent = S.ratio; $('topForm').firstChild.style.aspectRatio = r.join('/'); $('topForm').classList.toggle('flatly', +r[0] > +r[1]); $('topTimer').classList.toggle('lit', set.timer > 0); $('topPose').classList.toggle('lit', !!S.pose); $('topStyle').classList.toggle('lit', set.style !== 'natur');
  const f = $('fmt'); f.hidden = !video; f.textContent = `${SIZES[set.res][3]} · ${S.on && S.fps && video ? S.fps : set.fps}`; $('modes').mark?.(S.mode);
}
export function changed() { status(); if (open) { paint(); if (at && !SHOW[S.mode].includes(at) && !(at === 'pose' && S.mode !== 'video')) go(); else if (!at && [...$('tray').querySelectorAll('.tile')].map(b => b.dataset.k).join() !== SHOW[S.mode].join()) go(null, true); } }
export function init(h) {
  hooks = h; $('tray').inert = true; const m = seg(cam.MODES, S.mode, v => { tray(false); cam.mode(v); }); m.id = 'modes'; m.classList.add('glass'); m.setAttribute('aria-label', 'Modus'); $('modes').replaceWith(m);
  $('more').onclick = () => tray(!open); $('fmt').onclick = () => tray(true, 'res'); for (const [id, k] of [['topForm', 'ratio'], ['topTimer', 'timer'], ['topPose', 'pose'], ['topStyle', 'style']]) { $(id).onclick = () => open && at === k ? tray(false) : tray(true, k); if (id === 'topForm' || id === 'topStyle') $(id).insertAdjacentHTML('beforeend', icon('next', 'chev')); } $('flash').onclick = cam.flash;
  // Auf Moduswahl oder Menü wischen
  const swipe = (e, up, down) => { let y = null, x = 0; e.addEventListener('pointerdown', q => { y = q.clientY; x = q.clientX; }); e.addEventListener('pointerup', q => { if (y == null) return; const d = q.clientY - y; if (Math.abs(d) > 26 && Math.abs(d) > Math.abs(q.clientX - x)) d < 0 ? up?.() : down?.(); y = null; }); e.addEventListener('pointercancel', () => { y = null; }); };
  swipe($('deck'), () => tray(true), () => tray(false)); swipe($('tray'), null, () => tray(false)); new ResizeObserver(() => m.mark(S.mode)).observe(m); status();
}
