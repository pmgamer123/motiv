// Kamera: Sucher, Zoom, Belichtung, Foto, Video und Porträt. Im Modus Motiv dazu die Suche: suchen, hinführen, heranzoomen.
// Ablauf der Suche (S.phase): still -> suche -> ziel -> zoom -> bereit. Koordinaten beziehen sich auf das ganze Kamerabild, 0..1.
import { Eyes, saliency, horizon, Tracker } from './vision.js';
import { mainSubject, propose, cropSize, clampCrop, iou } from './compose.js';
import { auge, load as loadAuge, why, SIZE } from './auge.js';
import { BEST, search, share, words } from './suche.js';
import { Lab, LOOK0, toBlob, shrink } from './film.js';
import { $, limit, lens, put, covered, komma } from './ui.js';
import { perfect, blend, part, pixels, keepIn, inside, outside, KEYS, NONE } from './perfekt.js';
import { move, feder } from './bewegung.js';
import * as video from './video.js';
import * as vorbild from './vorbild.js';
import { merge, free as nightOff } from './nacht.js';
import { tiefe, load as loadTiefe, rest as restTiefe, depth, at as depthAt, guess } from './tiefe.js';
import { pref, cacheReady } from './store.js';

const wait = ms => new Promise(r => setTimeout(r, ms)), now = () => performance.now();
export const RATIOS = { '3:4': 3 / 4, '4:5': 4 / 5, '1:1': 1, '9:16': 9 / 16, '4:3': 4 / 3, '16:9': 16 / 9 };
export const LIVE = [['3:4', '3:4'], ['9:16', '9:16'], ['4:5', '4:5'], ['1:1', '1:1']]; // Wert und Beschriftung
export const eyes = new Eyes();
const TOTAL = { auge: SIZE, objects: 6137176, face: 5010997 }, got = {};
const SHARP = typeof ImageCapture === 'function' && !!ImageCapture.prototype.takePhoto; // echtes Foto statt Videobild

/* ---------- Einstellungen ---------- */
const DEF = { v: 3, find: false, zoom: true, auto: false, strict: false, style: 'natur', edit: false, date: false, res: 1080, fps: 30, mic: true, grid: true, level: true, mirror: false, sound: false, flash: 'auto', timer: 0, ev: 0, night: true, f: 2.8, save: false, fix: true };
const KEEP = { mode: true, flash: true, timer: false, ev: false, style: true, ratio: true };
export const set = (() => {
  const o = pref.get('set', {}); if ((o.v || 1) < 2) { o.flash = o.flash === true ? 'on' : 'auto'; o.edit = false; delete o.look; }
  if ((o.v || 1) < 3) { o.v = 3; if (o.keep) o.keep.mode = true; pref.set('mode', 'motiv'); pref.set('set', o); } // Die Suche ist jetzt ein eigener Modus
  const s = { ...DEF, ...o, keep: { ...KEEP, ...o.keep } }; for (const k of ['flash', 'timer', 'ev', 'style']) if (!s.keep[k]) s[k] = DEF[k]; return s;
})();
export function setting(k, v) { set[k] = v; pref.set('set', set); applySettings(k); }
export function reset() { Object.assign(set, DEF, { keep: { ...KEEP } }); pref.set('set', set); for (const k of Object.keys(DEF)) applySettings(k); ratio('3:4'); }

const S = {
  on: false, src: null, sw: 0, sh: 0, still: false, front: false, stream: null, track: null, base: {}, ratio: set.keep.ratio ? pref.get('ratio', '3:4') : '3:4', mode: (m => m === 'video' && !video.can() ? 'foto' : m)(set.keep.mode ? pref.get('mode', 'motiv') : 'foto'), wide: false,
  hw: false, z: 1, zmin: 1, zmax: 5, view: { x: 0, y: 0, w: 1, h: 1 }, phase: 'still', goal: null, hold: 0, arm: 0, busy: false, taken: [], skip: [], ahead: null, shotSig: null, shotBox: null, W: 0, H: 0, top: 0, low: 0, faces: [], sharp: 1, run: 0, focus: null, rec: null, lamp: false, turn: 0, tilt: 0, fix: null, under: false, dim: false, work: 0,
};
export const state = S;
let hooks = {}, gen = 0, zoomRun = 0;
const ki = () => S.mode === 'motiv' || S.still; // nur dort arbeitet die Motivsuche
const Ao = () => S.mode === 'video' && !S.still ? (S.on && S.sw ? S.sw / S.sh : S.wide ? 16 / 9 : 9 / 16) : S.wide ? 1 / RATIOS[S.ratio] : RATIOS[S.ratio], As = () => S.sw / S.sh;
const fullView = () => { const c = cropSize(As(), Ao(), 1); return clampCrop({ x: (1 - c.w) / 2, y: (1 - c.h) / 2, ...c }); };
const digital = () => fullView().w / S.view.w, total = () => S.z * digital();
const mid = b => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });
// Lage einer Box im Sucher, 0..1, bei der Frontkamera gespiegelt wie das Bild
const onView = b => { const v = S.view, w = b.w / v.w, x = (b.x - v.x) / v.w; return { x: S.front ? 1 - x - w : x, y: (b.y - v.y) / v.h, w, h: b.h / v.h }; };

/* ---------- Anzeige ---------- */
// Der Sucher liegt zwischen Kopfleiste und Auslöser. Hohe Formate laufen darunter durch, die Knöpfe schweben dann darüber.
function layout(slide) { // slide: gleitet ins neue Format, statt zu springen
  const c = $('cam'), W = c.clientWidth, H = c.clientHeight; if (W < 50 || H < 50) return;
  const wide = innerWidth > innerHeight * 1.15 && innerHeight < 620, turned = wide !== S.wide; S.wide = wide; document.body.classList.toggle('wide', wide);
  const bar = $('bar'), deck = $('deck'), a = Ao(), safe = parseFloat(getComputedStyle(bar).paddingTop) || 0, tall = !wide && a < .7, x0 = wide ? bar.offsetWidth : 0, x1 = wide ? W - deck.offsetWidth : W, y0 = wide ? 0 : tall ? safe : bar.offsetHeight, edge = H - deck.offsetHeight, y1 = wide || tall ? H : edge;
  const w = Math.min(x1 - x0, (y1 - y0) * a), h = w / a, spare = y1 - y0 - h, under = !wide && !tall && spare >= 20, y = y0 + (under ? Math.max(0, (spare - 40) / 2) : spare / 2), st = $('stage'); S.W = Math.round(w); S.H = Math.round(h);
  S.top = tall ? Math.max(0, bar.offsetHeight - y) : 0; S.low = tall ? Math.min(h, edge - y) : h;
  const box = { width: S.W + 'px', height: S.H + 'px', left: Math.round(x0 + (x1 - x0 - w) / 2) + 'px', top: Math.round(y) + 'px' }, old = S.box; S.box = box; Object.assign(st.style, box); if (slide && old && Object.keys(box).some(k => box[k] !== old[k])) move(st, [old, box], GLIDE); st.style.setProperty('--top', S.top + 'px'); st.style.setProperty('--low', S.H - S.low + 'px'); st.classList.toggle('flat', w > W - 2 && !wide); c.classList.toggle('tall', tall);
  // Der Hinweis steht unter dem Bild. Ist dort kein Platz, schwebt er oben im Bild.
  S.under = under; c.classList.toggle('under', under); for (const [k, v] of [['--hx', x0 + (x1 - x0) / 2], ['--hy', under ? (y + h + edge + 14) / 2 : y + S.top + 12], ['--hw', w - 28]]) c.style.setProperty(k, Math.round(v) + 'px');
  vorbild.fit(S.W, S.H, S.top, S.low); $('tray').style.setProperty('--deck', (wide ? 0 : deck.offsetHeight) + 'px');
  if (S.src) { if (turned) { if (S.phase !== 'still') manual(); S.view = fullView(); } setView(S.view, 0); }
}
const GLIDE = 460; // Formatwechsel, ms
function setView(v, ms = 0) {
  S.view = v; const e = S.src; if (!e || !S.W) return; const s = 1 / v.w, h = S.W / As();
  e.style.transition = ms ? `transform ${ms}ms var(--move)` : 'none'; e.style.width = S.W + 'px'; e.style.height = h + 'px';
  S.at = { x: -v.x * s * S.W, y: -v.y * s * h, s, W: S.W }; e.style.transform = `translate(${S.at.x}px,${S.at.y}px) scale(${s})`;
}
// Hinweis oben im Sucher. hold: so lange (ms) bleibt er stehen, danach kommt der vorige zurück
let under = '', hintT = 0;
const say = t => {
  const e = $('hint'), x = e.firstChild, on = e.classList.contains('on'), plain = s => s.replace(/\d+/g, ''); e.classList.toggle('on', !!t); if (!t || e.textContent === t) return;
  const soft = on && plain(t) !== plain(e.textContent), w = e.offsetWidth, h = e.offsetHeight; S.morph?.cancel(); S.morph = null; x.style.width = ''; x.textContent = t; if (!soft) return; if (S.under) return move(x, [{ opacity: 0 }, {}], 300);
  // Neuer Text: Das Glas gleitet auf die neue Größe, die Schrift blendet ein
  const W = e.offsetWidth, H = e.offsetHeight; x.style.width = x.offsetWidth + 1 + 'px'; S.morph = move(e, [{ width: w + 'px', height: h + 'px' }, { width: W + 'px', height: H + 'px' }], 420); S.morph.onfinish = () => { x.style.width = ''; }; move(x, [{ opacity: 0 }, {}], 300);
};
export function hint(t, hold = 0) { if (hold) { clearTimeout(hintT); S.hintTill = now() + hold; hintT = setTimeout(() => { S.hintTill = 0; say(under); }, hold); return say(t); } under = t; if (now() >= (S.hintTill || 0)) say(t); }
const LED = ['ziel', 'zoom', 'bereit']; // hier ist das Schild zu sehen
function phase(p) {
  S.phase = p; S.hold = S.arm = 0; $('cam').dataset.phase = p; put($('scan'), p === 'still' ? 'spark' : p === 'bereit' ? 'redo' : 'close');
  $('scan').setAttribute('aria-label', p === 'still' ? 'Motiv suchen' : p === 'bereit' ? 'Anderes Motiv suchen' : 'Abbrechen');
  $('bubScan').hidden = p !== 'still' || S.mode !== 'motiv' || !S.on || pref.get('scans', 0) > 2;
  if (p === 'still') { S.goal = null; hint(''); } else if (p === 'suche') hint('Ich suche das beste Motiv.'); if (!LED.includes(p)) $('tag').hidden = true; if (p === 'ziel') endFocus(); if (p !== 'bereit') S.want = null;
  if (p !== 'ziel') { $('frame').hidden = true; $('dash').style.opacity = 0; } $('cross').hidden = p !== 'ziel' && p !== 'bereit'; $('cross').classList.remove('ok'); open();
}
// Grau ist der Auslöser nur mit „Nur gute Motive“, solange noch keins gefunden ist
function open() { $('shutter').classList.toggle('free', !ki() || S.phase === 'bereit' || !set.strict); }
// Liegt Glas über hellem Bild, wird es dunkler getönt, damit die Schrift lesbar bleibt
function tint(st) { const v = S.view, mean = (a, b) => { let s = 0, n = 0; for (let y = Math.floor((v.y + a * v.h) * st.h); y < (v.y + b * v.h) * st.h; y += 2) for (let x = Math.floor((v.x + v.w * .25) * st.w); x < (v.x + v.w * .75) * st.w; x += 2) { s += st.g[y * st.w + x] || 0; n++; } return s / (n || 1); }, lo = S.low / S.H, up = S.top / S.H; for (const [ids, a, b] of [[['tag', 'hint'], up, up + .14], [['zoom'], lo - .14, lo]]) { const m = mean(a, b); for (const id of ids) { const e = $(id), on = e.classList.contains('dim'); if (on ? m < .42 : m > .5) e.classList.toggle('dim', !on); } } }
// Beim Wechsel von Kamera, Modus oder Format bleibt das letzte Bild weichgezeichnet stehen, statt schwarz zu werden
function ghost() { const g = $('ghost'); if (!S.on || !S.src || !S.W) return; try { const v = S.view; g.width = 48; g.height = Math.round(48 * S.H / S.W); g.getContext('2d').drawImage(S.src, v.x * S.sw, v.y * S.sh, v.w * S.sw, v.h * S.sh, 0, 0, g.width, g.height); g.style.transform = S.front ? 'scale(-1.12,1.12)' : 'scale(1.12)'; g.classList.add('on'); } catch { } }

/* ---------- Belichtung und Stil ---------- */
export const ev = () => limit(set.ev + (S.focus ? S.focus.ev + S.focus.drag : 0), -2, 2);
// Bist du auf dem Motiv, zeigt der Sucher das fertig bearbeitete Foto
const polish = () => set.fix && S.mode === 'motiv' && S.phase === 'bereit';
const styled = () => S.on && !S.still && S.mode !== 'video' && dev !== false && (polish() || (S.mode === 'portrait' && !!deep.t) || (set.style !== 'natur' && set.style !== 'auto'));
// Der Sucher zeigt schon die Helligkeit, den Kontrast und die Farbe, die das fertige Foto bekommt. slow: gleitet hinüber
function develop(slow) {
  const e = S.still ? 0 : ev(), k = S.mode !== 'video' && set.fix && S.fix, m = $('mirror').style, b = 2 ** ((e + (k ? k.exp * 1.6 : 0)) / 2.2);
  m.transition = slow ? 'filter .7s linear' : 'none'; $('cam').classList.toggle('fix', !!set.fix); m.filter = styled() || liveOn || S.mode === 'video' ? '' : `brightness(${b.toFixed(3)}) contrast(${(1 + (k ? k.con : 0)).toFixed(3)}) saturate(${(1 + (k ? k.sat : 0)).toFixed(3)})`; if (styled()) live();
}
// Was die Automatik über das Bild weiß: Rubrik und Name des Motivs, Gesichter im Ausschnitt
const about = (j, faces, sub) => ({ sub, r: j?.word.r ?? -1, name: j?.word.n || '', faces, own: Math.abs(ev()) > .04 && !S.still });
// Wo liegt das gefundene Motiv im Sucherbild? Anteile 0..1, nicht gespiegelt. Nichts, wenn es kaum zu sehen ist.
const spotIn = r => { // Motiv im Ausschnitt. Ohne eigenen Rahmen ist es die Mitte, bei Landschaft und Himmel das ganze Bild.
  const b = r.box && inside(r.crop, r.box), x = b && Math.max(0, b.x), y = b && Math.max(0, b.y), w = b && Math.min(1, b.x + b.w) - x, h = b && Math.min(1, b.y + b.h) - y;
  return b && w > .15 && h > .15 ? { x, y, w, h } : r.j?.word.r > 1 ? { x: .12, y: .12, w: .76, h: .76 } : null;
};
const inView = b => inside(S.view, b), subject = () => { const g = S.goal; if (!g?.sub || !['ziel', 'bereit'].includes(S.phase)) return null; const b = inView(outside(g.track.box, g.sub)); return share(b, { x: 0, y: 0, w: 1, h: 1 }) > .6 ? b : null; };
let fixT = 0; function refine(st) {
  if (!set.fix || S.mode === 'video' || now() - fixT < 420) return; fixT = now(); const k = perfect(...part(st.rgba, st.W, st.H, S.view), about(S.phase === 'bereit' ? S.goal?.j : null, S.phase === 'bereit' ? S.faces.map(f => inView(f.box)) : [], S.phase === 'bereit' ? subject() : null)), o = S.fix;
  if (o && KEYS.every(i => Math.abs(k[i] - o[i]) < .045)) return; S.fix = o ? Object.fromEntries(KEYS.map(i => [i, o[i] + (k[i] - o[i]) * .6])) : k; develop(true); // kleine Schwankungen lassen das Bild in Ruhe
}
// Der gewählte Stil live im Sucher, Bild für Bild auf der Grafikkarte. Wird es zu langsam, sinkt die Auflösung.
const film = () => set.style === 'auto' ? 'natur' : set.style; let dev = null, liveOn = false, liveRun = 0; const liveC = document.createElement('canvas');
function live() {
  if (liveOn || dev === false) return; try { dev ??= new Lab(); } catch (e) { console.warn('Stil live', e); dev = false; return; }
  // Die Werte gleiten: Erst sieht es aus wie vorher, dann entwickelt sich das Bild fertig
  const fix = all => { const k = set.fix && S.fix ? blend(S.fix, film()) : NONE; return all ? k : { ...NONE, exp: k.exp, con: k.con, sat: k.sat }; }; let cur = { ...fix() }, spot = null, off = 0, last = now();
  liveOn = true; const me = ++liveRun, v = $('video'), x = liveC.getContext('2d'); let q = 1, slow = 8; dev.cv.id = 'dev'; $('mirror').append(dev.cv);
  const tick = () => {
    if (me !== liveRun) return; const on = styled(); if (on) off = 0; else if (!S.on || S.still || S.mode === 'video' || $('cam').hidden || now() - (off ||= now()) > 360) { endLive(); develop(); return; }
    if (!document.hidden && S.W && v.videoWidth && !$('cam').hidden) {
      const t = now(), M = new DOMMatrix(getComputedStyle(v).transform), s = M.a || 1, h = S.W / As(), k = Math.min(1100, S.H * Math.min(2, devicePixelRatio || 1)) * q / S.H, W = Math.round(S.W * k), H = Math.round(S.H * k); if (liveC.width !== W || liveC.height !== H) { liveC.width = W; liveC.height = H; }
      x.drawImage(v, -M.e / (s * S.W) * S.sw, -M.f / (s * h) * S.sh, S.sw / s, S.H / (s * h) * S.sh, 0, 0, W, H); dev.source(liveC); const to = fix(on), e = 1 - Math.exp((last - t) / (on ? 190 : 110)), p = subject(); last = t; for (const i of KEYS) cur[i] += (to[i] - cur[i]) * e; if (p) spot = spot ? Object.fromEntries(Object.keys(p).map(i => [i, spot[i] + (p[i] - spot[i]) * .4])) : p;
      dev.render({ crop: { x: 0, y: 0, w: 1, h: 1 }, sub: spot, tiefe: deep.t, look: { ...LOOK0, ...cur, film: film(), exp: ev() / 1.6 + cur.exp, ...(S.mode === 'portrait' && deep.t ? { f: set.f, fd: deep.fd, soft: soften(), live: true } : {}) } }, Math.max(W, H));
      slow = slow * .9 + (now() - t) * .1; if (slow > 26 && q > .4) { q *= .8; slow = 14; }
    }
    v.requestVideoFrameCallback ? v.requestVideoFrameCallback(tick) : requestAnimationFrame(tick);
  }; tick();
}
// Steht die Kamera, kommen keine Bilder mehr. Dann muss das letzte weg, sonst verdeckt es alles Neue.
function endLive() { if (!liveOn) return; liveOn = false; liveRun++; dev.cv.remove(); }
/* ---------- Porträt ---------- */
// Die Tiefe wird ein paarmal in der Sekunde neu geschätzt. Schwenkst du, passt sie kurz nicht mehr, dann blendet die Unschärfe aus.
const deep = { t: null, fd: .9, k: 0, sig: null, z: 1, run: 0 };
function soften() { const d = deep.sig && S.st ? apart(deep.sig, sig(S.st)) : 0, want = Math.abs(deep.z / total() - 1) > .06 ? 0 : limit(1.5 - d / .05, 0, 1); deep.k += (want - deep.k) * (want < deep.k ? .35 : .14); return deep.k < .03 ? 0 : Math.round(deep.k * 50) / 50; }
// Worauf scharf gestellt wird: angetippte Stelle, sonst das größte Gesicht, sonst das Nahe in der Mitte. Anteile im Sucherbild, ungespiegelt.
function target(view, t) { if (S.focus) return [S.front ? 1 - S.focus.x : S.focus.x, S.focus.y]; eyes.grab(view, view.width, view.height); const F = (eyes.detectFaces() || []).sort((a, b) => b.box.w - a.box.w)[0]; return F ? [F.box.x + F.box.w / 2, F.box.y + F.box.h * .55] : guess(t); }
async function portrait(my) {
  const me = ++deep.run; deep.t = null; deep.k = 0; const here = () => S.on && my === gen && me === deep.run && S.mode === 'portrait'; if (!tiefe.ready) { const T = setInterval(() => here() && hint(tiefe.part < 1 ? `Die Porträt-KI lädt, ${Math.round(tiefe.part * 100)} %` : 'Gleich geht es los.'), 150); await cacheReady; const ok = await loadTiefe(); clearInterval(T); if (!here()) return; hint(''); if (!ok) return hint('Porträt geht gerade nicht. Prüfe deine Internetverbindung.', 4000); }
  if (!eyes.face && !eyes.failed.face) eyes.load('face').catch(() => { });
  for (let bad = 0; here() && bad < 3;) {
    if (document.hidden || S.busy || S.work || covered()) { await wait(140); continue; } const t0 = now();
    try { const c = snapshot(300), st = eyesOn(S.src), z = total(), t = await depth(c, 238, deep.t); if (!here()) break; const fd = depthAt(t, ...target(c, t)), first = !deep.t; deep.fd = first || Math.abs(fd - deep.fd) > .25 ? fd : deep.fd + (fd - deep.fd) * .45; Object.assign(deep, { t, sig: sig(st), z }); if (first) { deep.k = 0; develop(); } bad = 0; } catch (e) { console.warn('Porträt', e); bad++; }
    await wait(Math.max(50, (now() - t0) * .3));
  }
  if (me !== deep.run) return; deep.t = null; restTiefe(); develop();
}
// Antippen misst die Helligkeit an dieser Stelle, hoch und runter ziehen macht heller oder dunkler
function focusAt(x, y) {
  const st = S.st || eyesOn(S.src), v = S.view, cx = (v.x + (S.front ? 1 - x : x) * v.w) * st.w, cy = (v.y + y * v.h) * st.h, r = Math.max(2, v.w * st.w * .07); let s = 0, n = 0;
  for (let j = Math.floor(cy - r); j <= cy + r; j++) for (let i = Math.floor(cx - r); i <= cx + r; i++) if (i >= 0 && j >= 0 && i < st.w && j < st.h) { s += st.g[j * st.w + i]; n++; }
  S.focus = { x, y, ev: limit(Math.log2(.46 / Math.max(.05, s / (n || 1))) * .8, -.8, .8), drag: 0, sig: sig(st), t: now() };
  const f = $('focus'); f.hidden = false; f.classList.remove('go', 'dim'); void f.offsetWidth; f.classList.add('go'); f.classList.toggle('left', x > .74); f.style.transform = `translate(${x * S.W}px,${y * S.H}px)`; f.style.setProperty('--sun', '0px'); calmFocus(); develop(); hooks.changed?.();
}
let focusT = 0; const calmFocus = () => { $('focus').classList.remove('dim'); clearTimeout(focusT); focusT = setTimeout(() => $('focus').classList.add('dim'), 1700); };
function dragFocus(d) { const f = S.focus; f.drag = limit(d, -2, 2); $('focus').style.setProperty('--sun', -f.drag * 30 + 'px'); calmFocus(); develop(); }
function endFocus() { if (!S.focus) return; S.focus = null; $('focus').hidden = true; develop(); hooks.changed?.(); }

/* ---------- Zoom ---------- */
const mal = z => { const t = komma(Math.round(z * 10) / 10).replace(',0', ''); return z < .95 ? t.replace(/^0/, '') : t; };
const steps = () => (S.hw ? [S.zmin < 1 ? S.zmin : null, 1, 2, 5] : S.mode === 'video' ? [] : [1, 2, 5]).filter(z => z && z <= S.zmax + .01);
function zoomUi() {
  const L = steps(), box = $('zoom'); box.hidden = L.length < 2; if (box.hidden) return;
  if (box.dataset.l !== L.join()) { box.dataset.l = L.join(); box.replaceChildren(...L.map(() => { const b = document.createElement('button'); b.append(document.createElement('span')); return b; })); }
  const z = total(); let n = 0; L.forEach((v, i) => { if (z > v * .97) n = i; });
  L.forEach((v, i) => { const b = box.children[i], t = i === n ? mal(z) + '×' : mal(v); if (b.textContent !== t) b.firstChild.textContent = t; b.setAttribute('aria-pressed', i === n); b.setAttribute('aria-label', `Zoom ${mal(v)}-fach`); });
  lens(box, box.children[n]); if (S.dial) dial();
}
// Zoomrad: erscheint beim Ziehen über die Zoomknöpfe
function dial() {
  const c = $('dial'), W = S.W, H = 132, d = Math.min(3, devicePixelRatio || 1); if (c.width !== Math.round(W * d)) { c.width = Math.round(W * d); c.height = H * d; c.style.height = H + 'px'; } const x = c.getContext('2d'), R = Math.max(W * .82, 250), cx = W / 2, cy = 26 + R, per = .31, z = total(), A = v => Math.log2(v / z) * per;
  x.setTransform(d, 0, 0, d, 0, 0); x.clearRect(0, 0, W, H); x.fillStyle = '#141416b8'; x.beginPath(); x.arc(cx, cy, R + 14, 0, 7); x.fill(); x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineCap = 'round';
  const line = (v, len, col, w) => { const a = A(v); if (Math.abs(a) > .75) return; const s = Math.sin(a), k = Math.cos(a); x.strokeStyle = col; x.lineWidth = w; x.beginPath(); x.moveTo(cx + s * R, cy - k * R); x.lineTo(cx + s * (R - len), cy - k * (R - len)); x.stroke(); };
  const lo = S.hw ? S.zmin : 1, hi = S.hw ? S.zmax : 6; for (let v = lo; v <= hi + .001; v = Math.round((v + (v < 1.999 ? .1 : v < 4.999 ? .2 : .5)) * 10) / 10) line(v, 9, '#ffffff73', 1.2);
  const font = '-apple-system,"SF Pro Text",Inter,sans-serif'; for (const v of [lo, 1, 2, 3, 5, 10].filter((v, i, a) => v >= lo && v <= hi && a.indexOf(v) === i)) { line(v, 14, '#fff', 1.6); const a = A(v); if (Math.abs(a) < .75 && Math.abs(a) > .1) { x.save(); x.translate(cx + Math.sin(a) * (R - 28), cy - Math.cos(a) * (R - 28)); x.rotate(a); x.fillStyle = '#ffffffd9'; x.font = '600 12px ' + font; x.fillText(mal(v), 0, 0); x.restore(); } }
  x.strokeStyle = '#ffd60a'; x.lineWidth = 2.4; x.beginPath(); x.moveTo(cx, 20); x.lineTo(cx, 44); x.stroke(); x.fillStyle = '#ffd60a'; x.font = '600 17px ' + font; x.fillText(mal(z) + '×', cx, 64);
}
let dialT = 0; function showDial(on) { clearTimeout(dialT); if (on) { S.dial = true; $('dial').classList.add('on'); $('zoom').classList.add('off'); dial(); } else dialT = setTimeout(() => { S.dial = false; $('dial').classList.remove('on'); $('zoom').classList.remove('off'); }, 700); }
let slideT = 0; function slide(z) { if (now() - slideT < 45) return; slideT = now(); zoomTo(limit(z, S.hw ? S.zmin : 1, S.hw ? S.zmax : 6), 0); }
async function hardware(z) {
  const light = S.lamp ? { torch: true } : {};
  try {
    await S.track.applyConstraints({ ...S.base, advanced: [{ zoom: z, ...light }] }); let is = S.track.getSettings?.().zoom;
    if (is != null && Math.abs(is - z) > .12 * z) { await S.track.applyConstraints({ ...S.base, zoom: z, ...(S.lamp ? { advanced: [light] } : {}) }); is = S.track.getSettings?.().zoom; }
    S.z = is ?? z; S.zoomFails = 0;
  } catch (e) { if (++S.zoomFails > 2) { console.warn('Zoom', e); S.hw = false; } }
}
// Ziel z insgesamt: erst echte Linse, was fehlt macht der Ausschnitt. at: Ausschnitt, auf den gezielt wird (nur ohne echten Zoom)
async function zoomTo(z, ms = 620, at = null) {
  const my = ++zoomRun, F = fullView();
  if (!S.hw) { const c = at ? clampCrop(at) : (() => { const s = cropSize(As(), Ao(), 1 / limit(z / S.z, 1, 6)), m = mid(S.view); return clampCrop({ x: m.x - s.w / 2, y: m.y - s.h / 2, ...s }); })(); setView(c, ms); zoomUi(); await wait(ms + 40); return my === zoomRun; }
  const to = limit(z, S.zmin, S.zmax), from = S.z, t0 = now(); if (digital() > 1.01) setView(F, ms);
  for (let k = ms ? 0 : 1; ; ) { k = ms ? Math.min(1, (now() - t0) / ms) : 1; const e = k * k * (3 - 2 * k); await hardware(from * (to / from) ** e); if (my !== zoomRun) return false; zoomUi(); if (k >= 1 || !S.hw) break; await wait(16); }
  await wait(120); return my === zoomRun;
}
// Start wie gewohnt bei 1×. Sucht die App allein, dann mit dem weitesten Blick.
const home = () => S.hw && S.zmin < 1 && S.mode === 'motiv' && (set.find || set.auto) ? S.zmin : 1;
function manual() { S.run++; if (S.phase !== 'still') phase('still'); }

/* ---------- Kamera starten ---------- */
export async function start() {
  const my = ++gen, here = !$('cam').hidden; ghost(); stop(false); if (S.still) S.mode = S.was || S.mode; S.still = false; hooks.show('cam'); $('cam').classList.remove('off'); $('nocam').hidden = true; $('cam').dataset.mode = S.mode; layout(here);
  if (!navigator.mediaDevices?.getUserMedia) return none('unavailable');
  // Mit echtem Foto reicht ein kleineres Livebild, das läuft flüssiger
  const vid = S.mode === 'video', [vw, vh] = video.SIZES[set.res] || video.SIZES[1080], size = vid ? { width: { ideal: vw }, height: { ideal: vh }, frameRate: { ideal: set.fps } } : SHARP && !S.noPhoto ? { width: { ideal: 1920 }, height: { ideal: 1440 } } : { width: { ideal: 4032 }, height: { ideal: 3024 } }, who = { facingMode: S.front ? 'user' : 'environment' };
  const ask = (video, audio) => navigator.mediaDevices.getUserMedia({ video, audio }), sound = vid && set.mic ? { echoCancellation: false, noiseSuppression: false } : false; let st = null, err;
  for (const [v, a] of [[{ ...who, ...size }, sound], ...(sound ? [[{ ...who, ...size }, false]] : []), [who, false]]) { try { st = await ask(v, a); S.mute = !!sound && !a; break; } catch (e) { err = e; if (my !== gen) return; if (!a && (e.name === 'NotAllowedError' || e.name === 'NotFoundError')) break; } }
  if (!st) return my === gen && none(err.name === 'NotFoundError' ? 'missing' : 'denied');
  if (my !== gen) return st.getTracks().forEach(t => t.stop());
  const v = $('video'); v.srcObject = S.stream = st; v.hidden = false; $('still').hidden = true; await v.play().catch(() => { });
  for (let i = 0; i < 80 && !v.videoWidth; i++) await wait(50);
  if (my !== gen) return; if (!v.videoWidth) return none('denied');
  const tr = S.track = st.getVideoTracks()[0], info = tr.getSettings?.() || {}, cap = tr.getCapabilities?.() || {};
  S.front = info.facingMode ? info.facingMode === 'user' : S.front; S.base = size; S.torch = !!cap.torch; S.zoomFails = 0; S.lamp = false; S.fps = Math.round(info.frameRate || set.fps);
  S.hw = !!(cap.zoom && cap.zoom.max > cap.zoom.min * 1.5); S.zmin = S.hw ? cap.zoom.min : 1; S.zmax = S.hw ? cap.zoom.max : 5; S.z = S.hw ? info.zoom || 1 : 1;
  tr.onended = () => S.on && !document.hidden && none('denied');
  const z0 = vid ? 1 : home(); begin(v, v.videoWidth, v.videoHeight, my); if (S.hw && Math.abs(S.z - z0) > .02) await zoomTo(z0, 0); if (my !== gen) return;
  if (S.mute) hint('Ohne Ton: Das Mikrofon ist nicht freigegeben.', 3200);
  enter(my);
}
// Was der Modus gleich am Anfang tut
function enter(my) { if (S.mode === 'motiv' && (set.find || set.auto)) scan(); if (S.mode === 'portrait') portrait(my); }
// Einzelbild statt Live-Kamera: gleiche Suche, nur ohne Schwenken
export function startStill(img) {
  const my = ++gen; stop(false); if (!S.still) S.was = S.mode; S.still = true; S.mode = 'motiv'; hooks.show('cam'); $('cam').dataset.mode = 'motiv'; const c = $('still'), w = img.naturalWidth || img.width, h = img.naturalHeight || img.height, k = Math.min(1, 4096 / Math.max(w, h));
  c.width = Math.round(w * k); c.height = Math.round(h * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  $('video').hidden = true; c.hidden = false; S.front = S.hw = false; S.z = S.zmin = 1; S.track = null; begin(c, c.width, c.height, my); scan();
}
function begin(e, w, h, my) {
  Object.assign(S, { src: e, sw: w, sh: h, on: true, faces: [], sharp: 1, prev: null, last: null, hintTill: 0, st: null, fix: null }); fixT = 0; $('cam').classList.remove('off'); $('cam').classList.toggle('pic', S.still); $('nocam').hidden = true;
  $('mirror').classList.toggle('on', S.front); layout(true); S.view = fullView(); setView(S.view); zoomUi(); if (ki()) models(); phase('still'); develop(); applySettings(); S.st = eyesOn(e); tint(S.st); refine(S.st); setTimeout(() => my === gen && $('ghost').classList.remove('on'), 90); loop(my);
}
// hide: Die Kamera macht Pause. Ihr letztes Bild bleibt unscharf stehen, bis sie wieder läuft.
export function stop(hide = true) { if (hide) ghost(); if (S.rec) finish(); endFocus(); S.on = false; endLive(); S.run++; zoomRun++; if (hide) gen++; S.stream?.getTracks().forEach(t => t.stop()); S.stream = S.track = null; $('video').srcObject = null; if (S.ahead) S.ahead.stop = true; S.ahead = null; S.lamp = false; }
function none(why) {
  S.on = false; phase('still'); $('cam').classList.add('off'); $('ghost').classList.remove('on'); $('nocam').hidden = false; hint('');
  const T = {
    unavailable: ['Live geht hier nicht', 'Dieser Browser gibt die Live-Kamera nicht frei. Öffne die App in Safari oder Chrome. Ein einzelnes Foto kannst du trotzdem machen, Motiv findet darin den besten Ausschnitt.'],
    denied: ['Kein Zugriff auf die Kamera', 'Erlaube den Zugriff, damit Motiv sehen kann, was du siehst. Das Livebild bleibt auf deinem Gerät.'],
    missing: ['Keine Kamera gefunden', 'Nimm ein Foto aus der Mediathek, Motiv findet darin den besten Ausschnitt.'],
  }[why]; $('ncT').textContent = T[0]; $('ncP').textContent = T[1]; $('ncRetry').hidden = why !== 'denied';
}
function models() {
  const go = (k, f) => { if (got[k] === undefined) got[k] = 0; return f(n => { got[k] += n; }).then(ok => { if (ok) got[k] = TOTAL[k]; return ok; }); };
  auge.lost ??= () => { S.models = null; got.auge = 0; if (S.on && ki()) models(); };
  if (!S.models) S.models = cacheReady.then(() => Promise.all([go('auge', loadAuge).then(ok => { if (!ok) S.models = null; }), (eyes.failed.objects ? Promise.resolve() : go('objects', f => eyes.load('objects', f))).then(() => eyes.failed.face || go('face', f => eyes.load('face', f)))]));
}
const progress = () => Math.min(99, Math.round((got.auge || 0) / TOTAL.auge * 100));

/* ---------- Suchen ---------- */
const PATIENCE = 700; // nach so vielen ms gilt das Beste bis dahin, aber erst ab fünf Blicken (der erste gilt dem ganzen Bild). Langsame Geräte kommen nach und nach mit weniger aus.
const needed = age => age > PATIENCE * 3 ? 2 : age > PATIENCE * 2 ? 3 : age > PATIENCE * 1.5 ? 4 : age > PATIENCE ? 5 : 99;
// Ein Blick auf die Szene: merkt sich das Bild und sucht darin los
function glance(tap = null) {
  const st = eyesOn(S.src), view = snapshot(), a = { t: now(), st, sig: sig(st), view: { ...S.view }, z: total(), ratio: S.ratio, front: S.front, stop: false }, scene = () => a.scene ??= sceneOf(view);
  a.hunt = auge.ready ? search(view, scene, { tap, alive: () => S.on && !a.stop, zoom: a.z }) : null; if (!a.hunt) scene(); return a;
}
const fits = a => !!a?.hunt && !a.stop && a.ratio === S.ratio && a.front === S.front && Math.abs(a.z / total() - 1) < .05 && changed(a.sig) < .07;
// Vorausschauen: Hältst du die Kamera ruhig, sucht das Auge schon. Beim Tippen ist das Ergebnis dann da.
function peek() {
  if (S.ahead && !fits(S.ahead)) { S.ahead.stop = true; S.ahead = null; S.skip = []; }
  if (!S.ahead && S.steady > .5 && now() - (S.peeked || 0) > 400) { S.peeked = now(); S.ahead = glance(); }
}
// Lässt sich im Bild nichts festhalten, bleibt das Ziel in der Mitte, bis dort etwas auftaucht oder sich das Bild ändert
const FLAT = .0003, fixed = (box, flat) => { let old = null; return { box, find: () => true, step(st) { return S.phase === 'ziel' || (flat ? new Tracker(st, this.box).contrast < FLAT * 6 : changed(old ??= sig(st)) < .1); } }; };
export async function scan(tap = null) {
  if (!S.on || !ki()) return; if (S.busy) { const r = S.run; while (S.busy) await wait(30); if (r !== S.run || !S.on) return; } // erst das Foto fertig aufnehmen
  const my = ++S.run, alive = () => S.on && my === S.run; pref.set('scans', pref.get('scans', 0) + (S.phase === 'still' ? 1 : 0)); phase('suche'); S.hintTill = 0;
  if (!auge.ready) models(); const t0 = now(); let a = !tap && fits(S.ahead) ? S.ahead : null, missed = 0; if (!a && S.ahead) S.ahead.stop = true;
  // Ist die Bild-KI noch nicht da, warte ich kurz. Dauert es länger, müssen die einfachen Augen reichen.
  while (alive() && !auge.ready && !auge.failed && now() - t0 < (S.still ? 9e5 : progress() > 97 ? 6000 : 1500)) { hint(`Die Bild-KI lädt noch, ${progress()} %`); await wait(60); }
  while (alive()) {
    hint(tap ? 'Ich schaue mir das genauer an.' : 'Ich suche das beste Motiv.'); a ??= glance(tap); if (!tap) S.ahead = a;
    while (alive() && a.hunt && !a.hunt.done && (S.still || a.hunt.n < needed(now() - a.t))) await wait(12);
    if (!alive()) return; const scene = a.scene, at = a.view, r = a.hunt?.best(set.auto ? S.taken : S.skip) || simple(scene), w = r.name ? r : words(r.j, scene, r.crop, r.full?.j), box = { x: at.x + r.crop.x * at.w, y: at.y + r.crop.y * at.h, w: r.crop.w * at.w, h: r.crop.h * at.h };
    // Es gibt immer ein Bestes. Ausnahmen: „Nur gute Motive“ ist an, oder der Selbstauslöser hatte diese Ansicht schon und sieht an keiner anderen Stelle etwas Neues.
    const seen = set.auto && S.shotSig && apart(a.sig, S.shotSig) <= .1, same = seen && S.shotBox && Math.max(share(box, S.shotBox), share(S.shotBox, box)) > .3, fresh = r.ok && !r.old && !same && w.name !== BEST;
    if (set.strict ? (set.auto ? fresh : r.ok) : !seen || fresh) {
      if (r.old) S.skip = []; const t = new Tracker(a.st, box), goal = { ...w, j: r.j || null, sub: spotIn(r) }, flat = t.contrast < FLAT;
      if (S.still || (!flat && t.find(eyesOn(S.src), 1, .55))) S.goal = { ...goal, track: t };
      else if (!flat && ++missed < 3) { a = null; await wait(60); continue; } // Kamera war in Bewegung, noch mal hinsehen
      else { const v = S.view; S.goal = { ...goal, track: fixed({ x: v.x + (v.w - box.w) / 2, y: v.y + (v.h - box.h) / 2, w: box.w, h: box.h }, flat) }; } // Leere Wand: nichts zum Festhalten, also die Mitte
      return S.still ? arrive() : lead();
    }
    hint(seen || (set.auto && r.old) ? 'Das habe ich schon. Schwenk weiter.' : `${r.full?.j ? why(r.full.j) : 'Hier ist gerade kein gutes Motiv.'} ${S.still ? 'Nimm ein anderes Bild.' : 'Schwenk langsam weiter.'}`);
    if (S.still) { await wait(2600); break; }
    const t2 = now(), old = a.sig; a = null; tap = null; while (alive() && now() - t2 < 4000 && !(now() - t2 > 400 && changed(old) > .045 && S.steady > .45)) await wait(60);
    if (now() - t0 > (set.find || set.auto ? 9e5 : 45000)) break;
  }
  if (alive()) { phase('still'); if (!S.still) hint('Nichts Gutes gefunden. Such dir eine andere Ecke.', 3500); }
}
function snapshot(w = 768) { const c = document.createElement('canvas'), v = S.view; c.width = w; c.height = Math.round(w / Ao()); c.getContext('2d', { willReadFrequently: true }).drawImage(S.src, v.x * S.sw, v.y * S.sh, v.w * S.sw, v.h * S.sh, 0, 0, c.width, c.height); return c; }
function eyesOn(src) { eyes.grab(src, S.sw, S.sh); return eyes.stats(null); }
function sceneOf(view) { eyes.grab(view, view.width, view.height); const st = eyes.stats(null), faces = eyes.detectFaces() || [], objects = eyes.detectObjects() || []; return { Ao: Ao(), faces, objects, sal: saliency(st), horizon: horizon(st), st }; }
// Ohne Bild-KI: Gesichter, bekannte Dinge, sonst die auffälligste Stelle
function simple(scene) {
  const sub = mainSubject({ ...scene, area: scene.sal.area }), p = sub && propose({ As: Ao(), subject: sub, others: [], ...scene.sal, horizon: scene.horizon }, { Ao: Ao() });
  return { ok: !!p && p.score > .6 && sub.kind !== 'area', crop: p?.crop || { x: .14, y: .14, w: .72, h: .72 }, name: !sub || sub.kind === 'area' ? BEST : sub.label, hint: 'Fokussiere auf die Mitte des Rahmens.', j: null, box: sub && sub.kind !== 'area' ? sub.box : null };
}
const sig = st => { const o = []; for (let j = 0; j < 16; j++) for (let i = 0; i < 12; i++) o.push(st.g[Math.floor((j + .5) / 16 * st.h) * st.w + Math.floor((i + .5) / 12 * st.w)]); return o; };
const apart = (a, b) => a.reduce((s, v, i) => s + Math.abs(v - b[i]), 0) / a.length, changed = a => S.st ? apart(a, sig(S.st)) : 1;
// Nach dem Zoomen hängt das Livebild kurz nach. Erst wenn es steht, merke ich mir die Ansicht.
async function settled() { let a = sig(eyesOn(S.src)); for (let i = 0; i < 8; i++) { await wait(80); const b = sig(eyesOn(S.src)); if (apart(a, b) < .012 && i) return b; a = b; } return a; }

/* ---------- Hinführen und heranzoomen ---------- */
function lead() { phase('ziel'); S.ease = null; const r = onView(S.goal.track.box), q = .45, from = (a, b) => ({ x: a + (b - a) * q, v: 0 }); track(r, { x: from(0, r.x), y: from(0, r.y), w: from(1, r.w), h: from(1, r.h) }); hint(S.goal.hint); draw(); }
async function arrive() {
  const g = S.goal, my = S.run; if (S.phase !== 'ziel') track(onView(g.track.box)); phase('zoom'); hint(S.under ? g.hint : ''); // oben ist jetzt Platz für das Schild
 
  const box = g.track.box, z = total() * S.view.w / box.w; S.back = total(); plate(g.name, ''); run();
  if (set.zoom || S.still) { if (!await zoomTo(z, 560, box) || my !== S.run || !S.on) return; } else if (!S.hw) await wait(200);
  if (!S.still) { // Nach dem Zoom dasselbe Motiv wiederfinden, damit ich merke, wenn du wegschwenkst
    const st = S.st = eyesOn(S.src); if (S.hw || !set.zoom) { const k = set.zoom ? z / total() : 1, v = S.view, w = set.zoom ? v.w / k : g.track.box.w, h = set.zoom ? v.h / k : g.track.box.h, m = mid(set.zoom ? v : g.track.box); g.track.box = { x: m.x - w / 2, y: m.y - h / 2, w, h }; if (!g.track.find(st, .3)) g.track = new Tracker(st, { x: m.x - w / 2, y: m.y - h / 2, w, h }); }
  }
  phase('bereit'); S.ease = null; draw(); ping(); develop(); fixT = 0; if (set.fix) { S.st = eyesOn(S.src); S.faces = eyes.detectFaces() || []; S.fix = null; refine(S.st); }
  const tips = pref.get('posen', 0); if (!S.still && !S.pose && tips < 2 && /(Person|Gesicht|Porträt|Paar|Freunde|Gruppe)$/.test(g.name)) { pref.set('posen', tips + 1); hint('Tipp: Das Männchen oben zeigt dir Posen.', 3400); }
}
async function retreat() { S.run++; const my = S.run; phase('suche'); await zoomTo(S.back || home(), 420); if (my === S.run && S.on) scan(); }
const DIR = [['rechts', 1, 0], ['links', -1, 0], ['unten', 0, 1], ['oben', 0, -1]];
function draw() { // Wo ist das Motiv jetzt, und was ist davon zu sehen? An die richtige Stelle bringt es dann paint()
  const g = S.goal; if (!g || (S.phase !== 'ziel' && S.phase !== 'bereit')) return; const r = onView(g.track.box);
  const e = S.ease = S.ease ? Object.fromEntries(Object.keys(r).map(k => [k, S.ease[k] + (r[k] - S.ease[k]) * .5])) : r, W = S.W, H = S.H, c = mid(e), dx = c.x - .5, dy = c.y - .5, far = Math.hypot(dx, dy / (W / H)); M.r = r;
  if (S.phase === 'ziel') {
    $('frame').hidden = false; $('dash').style.opacity = far > .05 ? 1 : 0; plate(g.name, 'arrow');
    $('cross').classList.toggle('ok', far < .085);
  } else {
    const ok = S.centered = far < .17; $('cross').classList.toggle('ok', ok); $('shutter').classList.toggle('free', ok || !set.strict); $('cam').classList.toggle('spot', ok);
    plate(g.name, ok ? 'ready' : 'arrow');
    if (!S.still) { const way = [...DIR].sort((a, b) => b[1] * dx + b[2] * dy - a[1] * dx - a[2] * dy)[0][0]; hint(ok ? g.name === BEST ? g.hint : S.under ? `${g.hint} Halte still.` : '' : `Etwas weiter nach ${way}.`); } else hint(S.under ? g.hint : '');
  }
  run(); return far;
}
// Schild mit Name und Pfeil oder „Bereit“. Ändert sich etwas, gleitet die Breite mit.
function plate(name, kind) {
  const e = $('tag'), i = $('tagState'), key = name + kind; if (M.key === key && !e.hidden) return; const w = e.hidden ? 0 : e.offsetWidth; M.morph?.cancel(); M.key = key; e.hidden = false;
  $('tagName').textContent = name; i.hidden = !kind; i.className = kind; i.textContent = kind === 'ready' ? 'Bereit' : ''; M.w = e.offsetWidth; if (w && w !== M.w) M.morph = move(e, [{ width: w + 'px' }, { width: M.w + 'px' }], 420);
}
// Die Kamera wird rund 25-mal je Sekunde ausgewertet, gezeichnet wird mit jedem Bildschirmbild. Dazwischen führen Federn die Anzeige weich weiter.
let M = { p: {} }; const track = (r, p = {}) => { const t = now(); M = { on: M.on, t, t0: t, r, p }; }, run = () => { if (!M.on) { M.on = true; M.t = now(); paint(M.t); } };
function paint(t) {
  const g = S.goal, p = S.phase; if (!S.on || !g || !LED.includes(p)) { M.on = false; return; }
  const dt = limit((t - M.t) / 1000, 0, .05), W = S.W, H = S.H, P = M.p, to = (k, v, w) => feder(P[k] ??= { x: v, v: 0 }, v, w, dt); M.t = t;
  if (p !== 'bereit') { // Der Rahmen zieht sich aufs Motiv zusammen, folgt ihm und wächst beim Heranzoomen mit dem Bild
    const r = p === 'zoom' && (set.zoom || S.still) ? { x: 0, y: 0, w: 1, h: 1 } : M.r, k = p === 'zoom' ? 13 : 12 + 14 * limit((t - M.t0 - 250) / 450, 0, 1), x = to('x', r.x, k) * W, y = to('y', r.y, k) * H, w = to('w', r.w, k) * W, h = to('h', r.h, k) * H, lx = x + w / 2 - W / 2, ly = y + h / 2 - H / 2;
    Object.assign($('frame').style, { transform: `translate(${x.toFixed(2)}px,${y.toFixed(2)}px)`, width: w.toFixed(1) + 'px', height: h.toFixed(1) + 'px' }); Object.assign($('dash').style, { width: Math.hypot(lx, ly).toFixed(1) + 'px', transform: `rotate(${Math.atan2(ly, lx).toFixed(4)}rad)` });
  }
  const r = M.r, c = mid(r), top = S.top + 50, low = S.low - 104, under = (r.y + r.h) * H + 10, half = Math.min(W / 2, M.w / 2 + 8), led = p === 'ziel', q = led ? 20 : 13;
  const X = to('tx', led ? limit(c.x * W, half, W - half) : W / 2, q), Y = to('ty', led ? limit(under > low ? r.y * H - 44 : under, top, low) : S.top + 12, q); $('tag').style.transform = `translate(${X.toFixed(2)}px,${Y.toFixed(2)}px) translateX(-50%)`;
  const dx = (c.x - .5) * W, dy = (c.y - .5) * H; if (Math.hypot(dx, dy) > 5) { const was = P.a?.x ?? Math.atan2(dy, dx), a = Math.atan2(dy, dx); $('tagState').style.setProperty('--a', to('a', was + Math.atan2(Math.sin(a - was), Math.cos(a - was)), 16) + 'rad'); }
  if (S.want) { const v = S.view; if (!P.vx) { P.vx = { x: v.x, v: 0 }; P.vy = { x: v.y, v: 0 }; } setView({ ...v, x: to('vx', S.want.x, 15), y: to('vy', S.want.y, 15) }); } else P.vx = null; // digital herangezoomt: Der Ausschnitt bleibt am Motiv
  requestAnimationFrame(paint);
}

/* ---------- Laufende Beobachtung ---------- */
async function loop(my) {
  let t = now(), n = 0;
  while (S.on && my === gen) {
    const t0 = now(), dt = Math.min(300, t0 - t); t = t0; const fast = S.phase === 'ziel' || S.phase === 'bereit' || S.phase === 'suche';
    if (!document.hidden && !S.busy && !$('cam').hidden && !S.still && !covered()) try { S.mode === 'video' ? watch(++n) : step(dt, ++n); if (n % 6 === 0) dusk(); } catch (e) { console.warn('Analyse', e); }
    await wait(Math.max(12, (fast ? 40 : 110) - (now() - t0)));
  }
}
// Wenig Licht: Mond oben in der Leiste, das Foto entsteht dann aus vielen Bildern
function dusk() { const m = S.st?.mean ?? 1, d = S.mode !== 'video' && !S.still && (S.dim ? m < .2 : m < .15); if (d !== S.dim) { S.dim = d; hooks.changed?.(); } }
export const night = () => set.night && S.dim && set.flash !== 'on';
function watch(n) { if (n % 8 === 0) tint(S.st = eyesOn(S.src)); } // im Videomodus nur auf lesbare Knöpfe achten
function step(dt, n) {
  if (S.phase === 'zoom') return; eyes.grab(S.src, S.sw, S.sh); const st = eyes.stats(S.prev, dt); S.prev = S.st = st; S.steady = (S.steady ?? 1) * .6 + st.steady * .4; S.sharp = Math.max(st.sharp, S.sharp * .995); if (n % 8 === 0) tint(st); refine(st);
  if (S.focus && now() - S.focus.t > 900 && changed(S.focus.sig) > .11) endFocus(); // andere Szene, wieder automatisch
  if (ki() && S.phase === 'still' && auge.ready && n % 2) peek();
  if (vorbild.active() && n % 3 === 0) { // Köpfe für den Umriss. Ist ein Gesicht nicht zu sehen, hilft die Größe der ganzen Person, wenn ihre Füße mit im Bild sind.
    if (S.phase === 'still') S.faces = eyes.detectFaces() || []; let L = S.faces.map(f => f.box).filter(b => b.w > .025);
    if (L.length < vorbild.active().bodies.length && eyes.objects && n % 6 === 0) { const P = eyes.detectObjects().filter(o => o.person && o.score > .5 && o.box.y + o.box.h < .995).map(({ box: b }) => ({ x: b.x + b.w / 2 - b.h * .05, y: b.y, w: b.h * .1, h: b.h * .132 })); if (P.length >= vorbild.active().bodies.length) L = P; }
    if (L.length || n % 6 === 0) vorbild.aim(L.map(onView).map(b => ({ x: b.x * S.W, y: b.y * S.H, w: b.w * S.W, h: b.h * S.H })));
  }
  const g = S.goal; if (!g || (S.phase !== 'ziel' && S.phase !== 'bereit') || S.closing === S.run) return; // closing: Das Foto ist gemacht, gleich geht es zurück
  if (!g.j && auge.ready && S.phase === 'ziel') return scan(); // die Bild-KI ist inzwischen da und kann es besser
  if (!g.track.step(st)) { hint('Verloren. Ich suche neu.', 900); return S.phase === 'bereit' ? retreat() : scan(); }
  if (S.phase === 'bereit' && !S.hw && set.zoom) { const b = clampCrop(g.track.box), v = S.view; if (iou(v, b) > .5) S.want = { x: limit(b.x, 0, 1 - v.w), y: limit(b.y, 0, 1 - v.h) }; }
  const far = draw();
  if (S.phase === 'ziel') { S.hold = far < .085 ? S.hold + dt : 0; if (S.hold > 130) arrive(); return; }
  if (far > .5) return retreat();
  if (n % 6 === 0) S.faces = eyes.detectFaces() || S.faces;
  const calm = S.centered && S.steady > .5 && st.sharp > S.sharp * .5 && !S.faces.some(f => f.blink > .55);
  S.arm = set.auto && calm && (g.j || auge.failed) ? S.arm + dt : 0; if (S.arm > 650) { S.arm = 0; capture(true); }
}

/* ---------- Foto ---------- */
let FC = null;
async function countdown() { // false, wenn abgebrochen
  const my = S.run, c = $('count'); S.counting = true; $('cam').classList.add('counting');
  try { for (let i = set.timer; i > 0; i--) { c.textContent = i; c.hidden = false; c.classList.remove('go'); void c.offsetWidth; c.classList.add('go'); tone(i < 4 ? 1400 : 1000, 60, .12); await wait(1000); if (my !== S.run || !S.on || !S.counting) return false; } return true; } finally { c.hidden = true; S.counting = false; $('cam').classList.remove('counting'); }
}
async function press() {
  if (S.busy || !S.on) return; const sh = $('shutter'); if (S.counting) { S.counting = false; return hint('Abgebrochen', 900); } if (S.mode === 'video') return record();
  const strict = set.strict && ki(); if (S.phase !== 'bereit') { // Ohne gefundenes Motiv: das ganze Sucherbild, mit „Nur gute Motive“ erst nachsehen
    S.run++; const my = S.run; if (S.phase !== 'still') phase('still');
    if (strict && !auge.ready && !auge.failed) { models(); return hint(`Die Bild-KI lädt noch, ${progress()} %`, 1500); }
    const a = ki() && fits(S.ahead) ? S.ahead : strict && auge.ready ? S.ahead = glance() : null; if (strict) while (a && a.hunt.n < 2 && !a.hunt.done) await wait(12); if (my !== S.run) return;
    const r = a?.hunt.best(), j = r?.full?.j; if (strict && r && !r.ok) { sh.classList.remove('no'); void sh.offsetWidth; sh.classList.add('no'); return hint(`${why(j || r.j)} Kein Foto.`, 2600); } S.judge = j;
  } else if (strict && !S.centered && !S.still) return hint('Erst wieder in die Mitte schwenken.', 1200);
  if (set.timer && !S.still && !await countdown()) return;
  capture(false);
}
const dark = () => (S.st || eyesOn(S.src)).mean < .13, flashing = () => set.flash === 'on' || (set.flash === 'auto' && dark() && !(night() && S.st?.mean > .045)); // fast schwarz: lieber Blitz als Nachtfoto
// Bild übernehmen. Wird das Handy quer gehalten, während der Bildschirm hochkant gesperrt ist, drehe ich das Foto richtig.
const quarter = () => S.still ? 0 : S.front ? -S.turn : S.turn;
function keep(src, w, h) {
  const k = Math.min(1, 4096 / Math.max(w, h)), W = Math.round(w * k), H = Math.round(h * k), q = quarter(), x = FC.getContext('2d'); S.shotTurn = q; FC.width = q ? H : W; FC.height = q ? W : H;
  x.setTransform(1, 0, 0, 1, 0, 0); if (q > 0) { x.translate(H, 0); x.rotate(Math.PI / 2); } else if (q < 0) { x.translate(0, W); x.rotate(-Math.PI / 2); } x.drawImage(src, 0, 0, W, H);
}
const turned = (v, q) => q > 0 ? { x: 1 - v.y - v.h, y: v.x, w: v.h, h: v.w } : q < 0 ? { x: v.y, y: 1 - v.x - v.w, w: v.h, h: v.w } : { ...v };
async function photo(quick, shown) { // shown: So soll es aussehen, das zeigt der Sucher gerade
  // Foto in voller Auflösung, sonst das beste Bild aus einer kurzen Serie
  FC ??= document.createElement('canvas'); S.merged = S.exact = false; if (quick) return keep(S.src, S.sw, S.sh); const flash = !S.still && flashing();
  if (!S.still && !flash && night()) { hint('Ruhig halten'); $('cam').classList.add('long'); try { const c = await merge($('video'), S.sw, S.sh, { lift: !set.fix ? 1 : shown ? 0 : .4, alive: () => S.on }); if (c) { keep(c, c.width, c.height); nightOff(); S.merged = true; S.exact = shown; return; } } finally { hint(''); $('cam').classList.remove('long'); } }
  if (flash && S.front) { $('blink').classList.add('light'); await wait(260); }
  try {
    if (SHARP && !S.noPhoto && S.track) try {
      const ic = new ImageCapture(S.track), cap = await Promise.race([ic.getPhotoCapabilities().catch(() => null), wait(600)]), o = { imageWidth: Math.min(4032, cap?.imageWidth?.max || 4032), imageHeight: Math.min(3024, cap?.imageHeight?.max || 3024) }, late = ms => wait(ms).then(() => { throw new Error('zu langsam'); });
      const blob = await Promise.race([ic.takePhoto({ ...o, fillLightMode: flash && !S.front ? 'flash' : 'off' }).catch(() => ic.takePhoto()), late(4500)]), u = URL.createObjectURL(blob), i = new Image(); i.src = u;
      try { await i.decode(); if (Math.abs(i.naturalWidth / i.naturalHeight / As() - 1) > .03) throw new Error('anderes Format'); keep(i, i.naturalWidth, i.naturalHeight); } finally { URL.revokeObjectURL(u); } return;
    } catch (e) { console.warn('Foto, nehme das Livebild', e); S.noPhoto = true; }
    if (flash && S.torch && !S.front) { await torch(true); await wait(420); }
    // Der beste Moment: das schärfste von drei Bildern. Blinzelt jemand oder wackelt es gerade, warte ich noch einen Augenblick auf ein besseres.
    let best = -1, prev = null, more = true, t = now(); const t0 = t; for (let i = 0; i < (S.still ? 1 : 3) || (!S.still && more && i < 10 && now() - t0 < 900); i++) {
      if (i) await wait(60); eyes.grab(S.src, S.sw, S.sh); const st = eyes.stats(prev, now() - t); t = now(); let q = st.sharp; more = !!prev && st.steady < .3; prev = st;
      if (S.faces.length) { const f = eyes.detectFaces() || [], shut = f.filter(v => v.blink > .5).length; if (f.length) { q *= (1.5 - shut / f.length) * (1 + .12 * f.reduce((a, v) => a + v.smile, 0) / f.length); more ||= shut > 0; } } if (q > best) { best = q; keep(S.src, S.sw, S.sh); }
    } S.exact = !flash;
  } finally { if (S.lamp) torch(false); $('blink').classList.remove('light'); }
}
function torch(on) { S.lamp = on; return S.track?.applyConstraints({ ...S.base, advanced: [{ torch: on, ...(S.hw ? { zoom: S.z } : {}) }] }).catch(() => { }); }
// Welcher Stil passt? Nach Rubrik des Motivs und Licht
const tip = (j, st) => { const r = j?.word.r, blue = st && bluish(st); return st && st.mean < .17 ? 'nacht' : r === 4 ? 'pfirsich' : r === 6 ? 'honig' : r === 7 ? 'ahorn' : r === 3 ? 'daemmer' : r <= 1 ? blue ? 'kueste' : 'daemmer' : r === 2 ? 'linde' : 'honig'; };
function bluish(st) { let b = 0, n = 0; for (let i = 0; i < st.rgba.length; i += 400) { if (st.rgba[i + 2] > st.rgba[i] * 1.12) b++; n++; } return b / n > .4; }
// Dunkle Ausschnitte etwas heben, Nacht bleibt Nacht
const light = m => { const v = m < .17 ? .08 : limit(Math.log2(.45 / m) * .34, -.12, .3); return Math.abs(v) < .05 ? 0 : Math.round(v * 100) / 100; };
const part2 = (c, v, w = 320) => { const o = document.createElement('canvas'), x = o.getContext('2d'); o.width = w; o.height = Math.max(8, Math.round(w * v.h * c.height / (v.w * c.width))); x.imageSmoothingQuality = 'high'; x.drawImage(c, v.x * c.width, v.y * c.height, v.w * c.width, v.h * c.height, 0, 0, o.width, o.height); return o; }; // Ausschnitt klein
const newId = t => t + '-' + Math.random().toString(36).slice(2, 6);
async function capture(auto, quick = false) {
  if (S.busy || !S.on) return; S.busy = true; const no = S.shots = (S.shots || 0) + 1, run0 = S.closing = S.run, free = () => { if (mine) { mine = S.busy = false; $('shutter').classList.remove('busy'); } }; let mine = true; const g = S.goal, j = g?.j || S.judge, ready = S.phase === 'bereit'; S.judge = null; const fix = set.fix, lies = fix && subject(), seen = fix && ready && !S.still && S.fix ? { ...S.fix } : null, tilt = fix && !quick && ki() && !S.still && Math.abs(S.tilt) > .5 && Math.abs(S.tilt) < 6 ? S.tilt : 0; $('shutter').classList.add('busy'); click();
  try {
    const exp = S.still || quick ? 0 : Math.round(ev() / 1.6 * 100) / 100, shot = photo(quick, !!seen && seen.exp < .96), b = $('blink'); b.classList.remove('go'); void b.offsetWidth; b.classList.add('go'); await shot;
    const blob = await toBlob(FC, .93), v = S.view, style = tip(j, S.st || eyesOn(S.src)), id = Date.now(), own = set.style !== 'auto' && !quick, crop = clampCrop(turned(v, S.shotTurn)), sub = lies ? turned(lies, S.shotTurn) : null, small = part2(FC, crop); eyes.grab(small, small.width, small.height); const mean = eyes.stats(null).mean, look = { ...LOOK0, seed: 1 + Math.floor(Math.random() * 90), date: set.date, film: quick ? 'natur' : own ? set.style : style };
    if (fix) { const k = blend(seen && S.exact ? { ...seen, sharp: S.merged ? 0 : seen.sharp } : perfect(...pixels(small, small.width, small.height, { x: 0, y: 0, w: 1, h: 1 }), { ...about(ready || ki() ? j : null, quick ? [] : (eyes.detectFaces() || []).map(f => f.box), sub), done: S.merged, ...(quick ? { own: false } : {}) }), look.film); for (const i of KEYS) k[i] = Math.round(k[i] * 100) / 100 || 0; Object.assign(look, k, { exp: limit(k.exp + exp, -1, 1) }); } else look.exp = limit(exp + (own || quick ? 0 : light(mean)), -1, 1);
    S.shotBox = S.still ? null : { ...v }; if (j?.f) S.taken = [...S.taken.slice(-11), j.f];
    const s = { id: newId(id), ts: id, blob, w: FC.width, h: FC.height, crop, rot: 0, flip: S.front && set.mirror, label: ready && g ? g.name === BEST ? 'Foto' : g.name.replace(/^(Der|Die|Das) /, '') : j && j.dull < .5 ? j.word.n : 'Foto', auto, score: Math.round(100 * (j?.score || .5)), tip: style, look }; if (sub) s.sub = outside(crop, sub);
    if (fix) s.fix = Object.fromEntries(KEYS.map(k => [k, look[k]])); if (tilt) { s.orig = { crop: { ...crop }, flip: s.flip }; s.rot = Math.round((S.front ? tilt : -tilt) * 10) / 10; keepIn(s); } // schief gehalten: gerade rücken
    // Porträt: Das Foto ist sofort sicher, die Unschärfe kommt einen Moment später dazu. So kannst du gleich weiter auslösen.
    const edit = S.still || (set.edit && !auto && !quick), mini = S.mode === 'portrait' && !quick && tiefe.ready ? shrink(FC, 1100) : null, soft = mini && blurred(s, v, mini); free();
    if (soft && edit) await soft; await hooks.shot(s, mini || FC, edit, !!soft); if (edit) return; if (soft) { await soft; return await hooks.shot(s, mini, false); }
  } catch (e) { console.warn('Aufnahme', e); hint('Das ging schief. Versuch es noch mal.', 2000); } finally { free(); if (S.shots === no) S.closing = null; }
  if (!S.on || quick || S.mode === 'video' || S.run !== run0 || S.shots !== no) return; // inzwischen weitergesucht, gezoomt oder noch ein Foto gemacht: dann bleibt es dabei
  const on = S.mode === 'motiv' && (set.auto || set.find); if (!ready && !on) return; // eigener Ausschnitt bleibt stehen, wie man es von der Kamera kennt
  S.run++; phase(on ? 'suche' : 'still'); const my = S.run; await zoomTo(home(), 420); if (on) S.shotSig = await settled(); if (my === S.run && S.on && on) scan();
}

// Porträt: Tiefe des fertigen Fotos schätzen. Sie bleibt beim Foto, darum lassen sich Blende und Schärfe später noch ändern.
async function blurred(s, v, mini) {
  S.work++; try {
    const c = snapshot(300), q = S.shotTurn, spot = deep.t && target(c, deep.t), t = await Promise.race([depth(mini, 392), wait(20000).then(() => null)]); if (!t) return; const [x, y] = spot || target(c, t), p = turned({ x: v.x + x * v.w, y: v.y + y * v.h, w: 0, h: 0 }, q), k = Math.min(s.crop.w * s.w, s.crop.h * s.h) / Math.min(s.w, s.h);
    s.tiefe = { w: t.w, h: t.h, d: t.d }; Object.assign(s.look, { f: set.f, fd: depthAt(t, p.x, p.y), soft: Math.round(k * 100) / 100 }); s.portrait = true; if (s.label === 'Foto') s.label = 'Porträt';
  } catch (e) { console.warn('Porträt', e); } finally { S.work--; }
}

/* ---------- Video ---------- */
let clockT = 0, awake = null;
async function record() {
  if (S.rec) return finish(); if (!video.can()) return hint('Dieser Browser kann keine Videos aufnehmen.', 2400); if (set.timer && !await countdown()) return; if (!S.stream) return;
  try { S.poster = snapshot(720); S.rec = video.begin(S.stream, S.sw, S.sh, S.fps); } catch (e) { console.warn('Video', e); S.rec = null; return hint('Die Aufnahme ließ sich nicht starten.', 2400); }
  tone(1100, 90, .2); $('cam').dataset.rec = 'on'; navigator.wakeLock?.request('screen').then(w => { awake = w; if (!S.rec) w.release(); }).catch(() => { }); const show = () => { $('clock').textContent = video.clock(S.rec?.ms() || 0); }; show(); clockT = setInterval(show, 250);
}
async function finish() {
  const r = S.rec; if (!r) return; S.rec = null; clearInterval(clockT); delete $('cam').dataset.rec; $('clock').textContent = '00:00:00'; awake?.release?.(); awake = null; const w = S.sw, h = S.sh, p = S.poster, front = S.front, ts = Date.now(); tone(800, 110, .2);
  S.busy = true; try {
    const { blob, ms } = await r.stop(); if (!blob.size) return hint('Die Aufnahme ist leer geblieben.', 2400);
    await hooks.shot({ id: newId(ts), ts, kind: 'video', blob, mime: blob.type, dur: ms, w, h, front, crop: { x: 0, y: 0, w: 1, h: 1 }, rot: 0, flip: false, label: 'Video', look: { ...LOOK0 } }, p, false);
  } finally { S.busy = false; }
}
function pause() { if (!S.rec) return; S.rec.pause(); $('cam').dataset.rec = S.rec.paused ? 'pause' : 'on'; put($('pause'), S.rec.paused ? 'film' : 'pause'); $('pause').setAttribute('aria-label', S.rec.paused ? 'Weiter aufnehmen' : 'Aufnahme anhalten'); }
export function mode(m) { if (m === S.mode && !S.still) return; if (S.rec || S.busy || (m === 'video' && !video.can())) return hooks.changed?.(); manual(); endFocus(); const quick = S.on && !S.still && S.mode !== 'video' && m !== 'video', old = home(); S.mode = m; pref.set('mode', m); S.dim = false;
  if (!quick) { ghost(); hooks.changed?.(); return start(); } // Foto, Porträt und Motiv teilen sich das Kamerabild
  const my = gen; $('cam').dataset.mode = m; if (S.ahead) S.ahead.stop = true; S.ahead = null; S.skip = []; S.pending = false; if (ki()) models(); phase('still'); develop(); applySettings(); const go = () => my === gen && S.mode === m && enter(my); home() !== old && Math.abs(total() - old) < .05 ? zoomTo(home(), 420).then(go) : go();
}
export const MODES = [['video', 'Video'], ['foto', 'Foto'], ['portrait', 'Porträt'], ['motiv', 'Motiv']].filter(([m]) => m !== 'video' || video.can());

/* ---------- Töne, Lage des Handys, Wasserwaage ---------- */
let ac = null; const wake = () => { if (!set.sound) return; try { ac ??= new (window.AudioContext || window.webkitAudioContext)(); if (ac.state !== 'running') ac.resume()?.catch?.(() => { }); } catch { } }; // Ton gibt der Browser nur nach einem Tippen frei
const tone = (f, ms, v) => { if (!set.sound || !ac) return; const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime; o.frequency.value = f; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0001, t + ms / 1000); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + ms / 1000); };
const click = () => { tone(1900, 40, .25); setTimeout(() => tone(900, 50, .2), 55); }, ping = () => tone(1320, 220, .16);
let sensing = false, sign = -1;
export async function level() { // braucht auf dem iPhone eine Erlaubnis, die nur nach einem Tippen gefragt werden darf
  if (sensing || !set.level || typeof DeviceMotionEvent === 'undefined') return; sensing = true;
  try { if (DeviceMotionEvent.requestPermission && await DeviceMotionEvent.requestPermission() !== 'granted') { setting('level', false); sensing = false; return; } } catch { sensing = false; return; }
  let a = 0, since = 0, want = 0; addEventListener('devicemotion', e => {
    const g = e.accelerationIncludingGravity, L = $('level'); if (!g || g.x == null || $('cam').hidden) return;
    if (Math.abs(g.y) > 7) sign = Math.sign(g.y); // iPhone und Android zählen andersherum. Hochkant zeigt, welches es ist.
    // Quer gehalten, Bildschirm aber hochkant gesperrt: Symbole und Foto drehen mit
    const ux = g.x * sign, uy = g.y * sign, flat = Math.hypot(g.x, g.y) < 3.2, locked = !(screen.orientation?.angle ?? window.orientation ?? 0), q = !locked ? 0 : flat ? want : Math.abs(ux) > 6.5 && Math.abs(uy) < 5.5 ? Math.sign(ux) : Math.abs(uy) > 6 ? 0 : want;
    if (q !== want) { want = q; since = now(); } if (want !== S.turn && now() - since > 220) { S.turn = want; document.documentElement.style.setProperty('--turn', want * 90 + 'deg'); }
    L.hidden = !set.level || flat || !S.on || S.still; if (L.hidden) { S.tilt = 0; return; }
    const s = g.y < 0 ? 1 : -1; let r = Math.atan2(g.x * s, -g.y * s) * 180 / Math.PI; r = ((r + 45) % 90 + 90) % 90 - 45; a += (r - a) * .25; S.tilt = Math.hypot(g.x, g.y) > 8.2 ? a : 0; const even = Math.abs(a) < 1; L.classList.toggle('even', even); L.classList.toggle('far', Math.abs(a) > 16); L.style.setProperty('--r', (even ? 0 : -a) + 'deg'); L.style.setProperty('--q', S.turn * 90 + 'deg');
  });
}
function applySettings(k) {
  $('raster').hidden = !set.grid; if (!set.level) $('level').hidden = true; const lit = S.mode === 'video' ? S.lamp : set.flash !== 'off'; put($('flash'), S.mode === 'video' ? 'torch' : { on: 'flash', off: 'flashOff', auto: 'flashAuto' }[set.flash]); $('flash').classList.toggle('lit', S.mode === 'video' ? lit : set.flash === 'on'); $('flash').setAttribute('aria-label', S.mode === 'video' ? 'Licht' : 'Blitz'); open(); hooks.changed?.();
  if (k === 'level' && set.level) level(); if (k === 'sound' && set.sound) { wake(); ping(); } if (k === 'style' || k === 'ev') develop(); if (k === 'fix') { S.fix = null; fixT = 0; develop(true); }
  if ((k === 'auto' || k === 'find') && set[k]) S.pending = true; if (k === 'auto' && !set.auto) S.taken = [];
  if (['res', 'fps', 'mic'].includes(k) && S.mode === 'video' && S.on && !S.rec) start();
}
// Nach dem Schließen von Menü oder Einstellungen gleich loslegen, wenn das eingeschaltet wurde
export function resume() { if (S.pending && S.on && !S.still && S.mode === 'motiv' && S.phase === 'still') scan(); S.pending = false; }
export function flip() { if (S.rec || S.busy) return; manual(); S.front = !S.front; start(); }
export function flash() { // Kopfleiste: weiterschalten, im Videomodus Licht an und aus
  if (S.mode === 'video') { if (!S.torch) return hint('Dieses Gerät gibt das Licht hier nicht frei.', 2000); torch(!S.lamp); return applySettings(); }
  const v = { auto: 'on', on: 'off', off: 'auto' }[set.flash]; setting('flash', v); hint(`Blitz: ${{ auto: 'Automatisch', on: 'Ein', off: 'Aus' }[v]}`, 1100); blind();
}
export function blind() { if (set.flash === 'on' && !S.front && !S.torch && !SHARP && S.on && !S.still) hint('Dieses Gerät gibt den Blitz hier nicht frei.', 2200); }
export function ratio(r) { if (r === S.ratio) return; S.ratio = r; pref.set('ratio', r); hooks.changed?.(); if (!S.src || !S.on) return layout();
  // Das Bild bleibt stehen, nur die Ränder fahren auf oder zu
  const o = S.at; manual(); layout(true); S.view = fullView(); setView(S.view); const n = S.at, k = o.W / n.W; move(S.src, [{ transform: `translate(${o.x}px,${o.y}px) scale(${o.s * k})` }, { transform: `translate(${n.x}px,${n.y}px) scale(${n.s})` }], GLIDE); zoomUi(); if (S.still) scan();
}
// Pose als Vorbild in den Sucher legen. Ohne Angabe verschwindet sie.
export function pose(id) { const p = vorbild.show(id); S.pose = id || null; if (p) { hint(p.tip, 4600); if (!eyes.face && !eyes.failed.face) cacheReady.then(() => eyes.load('face')).catch(() => { }); } hooks.changed?.(); }
export const frame = w => S.on && S.src ? snapshot(w) : null;

/* ---------- Bedienung ---------- */
function gestures() {
  const st = $('stage'), P = new Map(); let from = null, axis = '', pinch = 0, z0 = 1, drag0 = 0;
  const at = e => { const r = st.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  st.addEventListener('pointerdown', e => { if (e.target.closest('button') || e.target.closest('#zoom') || !S.on) return; if (hooks.tray?.()) { hooks.tray(false); return; } try { st.setPointerCapture(e.pointerId); } catch { } P.set(e.pointerId, at(e)); axis = ''; if (P.size === 1) { from = { ...at(e), t: now() }; drag0 = S.focus?.drag || 0; } else if (P.size === 2) { const [a, b] = [...P.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); z0 = total(); from = null; if (S.phase !== 'still') manual(); } });
  st.addEventListener('pointermove', e => {
    if (!P.has(e.pointerId)) return; const p = at(e); P.set(e.pointerId, p); if (P.size === 2 && pinch) { const [a, b] = [...P.values()]; if (S.hw || S.mode !== 'video') { if (!S.dial) showDial(true); slide(z0 * Math.hypot(a.x - b.x, a.y - b.y) / pinch); } return; }
    if (!from) return; const dx = p.x - from.x, dy = p.y - from.y; if (!axis && Math.hypot(dx, dy) > 12) axis = Math.abs(dx) > Math.abs(dy) ? 'quer' : S.focus ? 'licht' : 'hoch'; if (axis === 'licht' && S.focus) dragFocus(drag0 - dy / 85);
  });
  const end = e => {
    const p = P.get(e.pointerId); P.delete(e.pointerId); if (P.size < 2 && pinch) { pinch = 0; showDial(false); } if (!from || !p || e.type === 'pointercancel') { from = null; return; } const f = from, dx = p.x - f.x, dy = p.y - f.y; from = null;
    if (axis === 'quer') { if (Math.abs(dx) > 48 && !S.still) { const i = MODES.findIndex(([v]) => v === S.mode) + (dx > 0 ? -1 : 1); if (MODES[i]) mode(MODES[i][0]); } return; } if (axis === 'hoch') { if (dy < -40 && !S.still) hooks.tray(true); return; } if (axis || now() - f.t > 600 || S.busy) return;
    const x = p.x / S.W, y = p.y / S.H; if (S.still || S.phase === 'ziel' || S.phase === 'suche') scan({ x: S.front ? 1 - x : x, y }); else if (S.mode !== 'video') focusAt(x, y);
  };
  st.addEventListener('pointerup', end); st.addEventListener('pointercancel', end);
  // Zoomknöpfe: tippen springt, ziehen öffnet das Zoomrad
  const Z = $('zoom'); let zx = null, zz = 1, moved = false, holdT = 0, hit = null;
  Z.addEventListener('pointerdown', e => { zx = e.clientX; zz = total(); moved = false; hit = e.target.closest('button'); try { Z.setPointerCapture(e.pointerId); } catch { } holdT = setTimeout(() => { moved = true; if (S.phase !== 'still') manual(); showDial(true); }, 380); });
  Z.addEventListener('pointermove', e => { if (zx == null) return; const d = e.clientX - zx; if (!moved && Math.abs(d) < 9) return; if (!moved) { moved = true; clearTimeout(holdT); if (S.phase !== 'still') manual(); showDial(true); } slide(zz * 2 ** (-d / 95)); });
  const off = e => { clearTimeout(holdT); if (zx == null) return; zx = null; if (moved) return showDial(false); if (e.type === 'pointerup' && hit) { const v = steps()[[...Z.children].indexOf(hit)]; if (v) { if (S.phase !== 'still') manual(); zoomTo(v, 380); } } };
  Z.addEventListener('pointerup', off); Z.addEventListener('pointercancel', off); Z.addEventListener('click', e => { if (e.detail === 0) { const v = steps()[[...Z.children].indexOf(e.target.closest('button'))]; if (v) zoomTo(v, 380); } }); // Tastatur
}
export function init(h) {
  hooks = h; document.addEventListener('click', wake, true); if (!LIVE.some(([v]) => v === S.ratio)) S.ratio = '3:4'; gestures(); new ResizeObserver(layout).observe($('cam')); applySettings();
  $('scan').onclick = () => { level(); if (S.phase === 'still') { if (!auge.ready) models(); const f = S.focus; scan(f && now() - f.t < 8000 ? { x: S.front ? 1 - f.x : f.x, y: f.y } : null); } else if (S.phase === 'bereit') { if (S.still) scan(); else { if (S.goal?.j) S.skip = [...S.skip, S.goal.j.f]; S.back = home(); retreat(); } } else { manual(); if (!S.still && Math.abs(total() - home()) > .05 && S.phase === 'still' && S.back) zoomTo(S.back, 300); } };
  $('shutter').onclick = () => { level(); press(); }; $('snap').onclick = () => S.rec && capture(false, true); $('pause').onclick = pause; $('ncRetry').onclick = () => start();
  $('video').addEventListener('resize', () => { const v = $('video'); if (!S.on || S.still || !v.videoWidth || (v.videoWidth === S.sw && v.videoHeight === S.sh)) return; S.sw = v.videoWidth; S.sh = v.videoHeight; if (S.phase !== 'still') manual(); S.prev = null; S.st = null; layout(); S.view = fullView(); setView(S.view); zoomUi(); }); // Handy gedreht
  document.addEventListener('visibilitychange', () => { if (document.hidden) { if (S.rec) finish(); return; } if (!S.on || S.still) return; if (S.track?.readyState === 'ended') start(); else $('video').play().catch(() => { }); });
}
