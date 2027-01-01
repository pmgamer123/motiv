// Kamera: suchen, hinführen, heranzoomen, auslösen.
// Ablauf (S.phase): still -> suche -> ziel -> zoom -> bereit. Koordinaten beziehen sich auf das ganze Kamerabild, 0..1.
import { Eyes, saliency, horizon, Tracker } from './vision.js';
import { mainSubject, propose, cropSize, clampCrop, iou } from './compose.js';
import { auge, load as loadAuge, why, SIZE } from './auge.js';
import { BEST, search, share, words } from './suche.js';
import { LOOK0, toBlob } from './film.js';
import { pref, cacheReady } from './store.js';

const $ = id => document.getElementById(id), wait = ms => new Promise(r => setTimeout(r, ms)), now = () => performance.now();
const limit = (v, a, b) => Math.min(b, Math.max(a, v)), mal = z => String(Math.round(z * 10) / 10).replace(/^0/, '');
export const RATIOS = { '3:4': 3 / 4, '4:5': 4 / 5, '1:1': 1, '9:16': 9 / 16, '4:3': 4 / 3, '16:9': 16 / 9 };
export const LIVE = ['3:4', '4:5', '1:1', '9:16'];
export const eyes = new Eyes();
const TOTAL = { auge: SIZE, objects: 6137176, face: 5010997 }, got = {};
const SHARP = typeof ImageCapture === 'function' && !!ImageCapture.prototype.takePhoto; // echtes Foto statt Videobild

export const set = { auto: false, find: false, strict: false, zoom: true, edit: true, look: true, grid: true, level: true, mirror: false, date: false, sound: false, timer: 0, flash: false, ...pref.get('set', {}) };
export function setting(k, v) { set[k] = v; pref.set('set', set); applySettings(k); }

const S = {
  on: false, src: null, sw: 0, sh: 0, still: false, front: false, stream: null, track: null, base: {}, ratio: pref.get('ratio', '3:4'),
  hw: false, z: 1, zmin: 1, zmax: 5, view: { x: 0, y: 0, w: 1, h: 1 }, phase: 'still', goal: null, hold: 0, arm: 0, busy: false, taken: [], skip: [], ahead: null, shotSig: null, shotBox: null, W: 0, H: 0, faces: [], sharp: 1, run: 0,
};
export const state = S;
let hooks = {}, gen = 0, zoomRun = 0;
const Ao = () => RATIOS[S.ratio], As = () => S.sw / S.sh;
const fullView = () => { const c = cropSize(As(), Ao(), 1); return clampCrop({ x: (1 - c.w) / 2, y: (1 - c.h) / 2, ...c }); };
const digital = () => fullView().w / S.view.w, total = () => S.z * digital();
const mid = b => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });
// Lage einer Box im Sucher, 0..1, bei der Frontkamera gespiegelt wie das Bild
const onView = b => { const v = S.view, w = b.w / v.w, x = (b.x - v.x) / v.w; return { x: S.front ? 1 - x - w : x, y: (b.y - v.y) / v.h, w, h: b.h / v.h }; };

/* ---------- Anzeige ---------- */
function layout() {
  const room = document.querySelector('.room'), W = room.clientWidth, H = room.clientHeight; if (W < 50 || H < 50) return;
  const w = Math.min(W - 16, H * Ao()); S.W = Math.round(w); S.H = Math.round(w / Ao());
  $('stage').style.width = S.W + 'px'; $('stage').style.height = S.H + 'px'; if (S.src) setView(S.view, 0);
}
function setView(v, ms = 0) {
  S.view = v; const el = S.src; if (!el || !S.W) return; const s = 1 / v.w, h = S.W / As();
  el.style.transition = ms ? `transform ${ms}ms cubic-bezier(.3,.05,.15,1)` : 'none'; el.style.width = S.W + 'px'; el.style.height = h + 'px';
  el.style.transform = `translate(${-v.x * s * S.W}px,${-v.y * s * h}px) scale(${s})`;
}
export function hint(t, hold = 0) { if (now() < S.hintTill && !hold) return; if ($('hint').textContent !== t) $('hint').textContent = t; S.hintTill = hold ? now() + hold : 0; }
const IDLE = 'Richte die Kamera aus und tippe auf ✦';
function phase(p) {
  S.phase = p; S.hold = S.arm = 0; $('cam').dataset.phase = p;
  $('scan').setAttribute('aria-label', p === 'still' ? 'Motiv suchen' : p === 'bereit' ? 'Neu suchen' : 'Abbrechen');
  $('bubScan').hidden = p !== 'still' || S.intro || pref.get('scans', 0) > 2; $('bubShoot').hidden = p !== 'bereit';
  if (p === 'still') { S.goal = null; hint(IDLE); } else if (p === 'suche') hint('Ich suche das beste Motiv.'); if (p !== 'ziel' && p !== 'bereit') $('tag').hidden = true;
  if (p !== 'ziel') { $('frame').hidden = true; $('dash').style.opacity = 0; } $('cross').hidden = p !== 'ziel' && p !== 'bereit'; $('cross').classList.remove('ok'); open();
}
// Grau ist der Auslöser nur mit „Nur gute Motive“, solange noch keins gefunden ist
function open() { $('shutter').classList.toggle('free', S.phase === 'bereit' || !set.strict); }

/* ---------- Glas ---------- */
// Gleitende Linse in Zoom und Reitern
export function lens(box, b) { let l = box.querySelector('.lens'); if (!l) { l = document.createElement('i'); l.className = 'lens'; box.append(l); } if (!b?.offsetWidth) return; const v = `translateX(${b.offsetLeft}px)`; if (l.style.transform !== v || l.style.width !== b.offsetWidth + 'px') { l.style.width = b.offsetWidth + 'px'; l.style.transform = v; } }
// Farben des Bilds weich hinter der Oberfläche. Winzige Leinwand, das kostet fast nichts.
const au = $('aura').getContext('2d'), ap = document.createElement('canvas'); ap.width = 6; ap.height = 10;
export function aura(src, sw, sh, k = 1) { const a = ap.getContext('2d'); a.imageSmoothingQuality = 'high'; a.drawImage(src, 0, 0, sw, sh, 0, 0, 6, 10); au.imageSmoothingQuality = 'high'; au.globalAlpha = k; au.drawImage(ap, .5, .5, 5, 9, 0, 0, 24, 48); au.globalAlpha = 1; }
// Liegt Glas über hellem Bild, wird es dunkler getönt, damit die Schrift lesbar bleibt
function tint(st) { const v = S.view, mean = (a, b) => { let s = 0, n = 0; for (let y = Math.floor((v.y + a * v.h) * st.h); y < (v.y + b * v.h) * st.h; y += 2) for (let x = Math.floor((v.x + v.w * .25) * st.w); x < (v.x + v.w * .75) * st.w; x += 2) { s += st.g[y * st.w + x] || 0; n++; } return s / n; }; for (const [id, a, b] of [['tag', 0, .14], ['zoom', .86, 1]]) { const e = $(id), m = mean(a, b), on = e.classList.contains('dim'); if (on ? m < .42 : m > .5) e.classList.toggle('dim', !on); } }

/* ---------- Zoom ---------- */
function zoomUi() {
  const L = S.hw ? [S.zmin < 1 ? S.zmin : null, 1, 2, 4.5, 9].filter(z => z && z <= S.zmax + .01) : [1, 2, 4.5], box = $('zoom');
  if (box.dataset.l !== L.join()) { box.dataset.l = L.join(); box.replaceChildren(...L.map(v => { const b = document.createElement('button'); b.onclick = () => { manual(); zoomTo(v, 380); }; return b; })); }
  const z = total(); let n = 0; L.forEach((v, i) => { if (Math.abs(Math.log(v / z)) < Math.abs(Math.log(L[n] / z))) n = i; });
  L.forEach((v, i) => { const b = box.children[i], t = mal(i === n ? z : v) + (i === n && mal(z) !== mal(v) ? '×' : 'x'); if (b.textContent !== t) b.textContent = t; b.setAttribute('aria-pressed', i === n); });
  lens(box, box.children[n]);
}
async function hardware(z) {
  const light = S.lamp ? { torch: true } : {};
  try {
    await S.track.applyConstraints({ ...S.base, advanced: [{ zoom: z, ...light }] }); let is = S.track.getSettings?.().zoom;
    if (is != null && Math.abs(is - z) > .12 * z) { await S.track.applyConstraints({ ...S.base, zoom: z, ...(S.lamp ? { advanced: [light] } : {}) }); is = S.track.getSettings?.().zoom; }
    S.z = is ?? z; S.zoomFails = 0;
  } catch (e) { if (++S.zoomFails > 2) { console.warn('Zoom', e); S.hw = false; } }
}
// Ziel z insgesamt: erst echte Linse, was fehlt macht der Ausschnitt. at: Ausschnitt, auf den gezielt wird (nur ohne echten Zoom)
async function zoomTo(z, ms = 650, at = null) {
  const my = ++zoomRun, F = fullView();
  if (!S.hw) { const c = at ? clampCrop(at) : (() => { const s = cropSize(As(), Ao(), 1 / limit(z / S.z, 1, 6)), m = mid(S.view); return clampCrop({ x: m.x - s.w / 2, y: m.y - s.h / 2, ...s }); })(); setView(c, ms); zoomUi(); await wait(ms + 40); return my === zoomRun; }
  const to = limit(z, S.zmin, S.zmax), from = S.z, t0 = now(); if (digital() > 1.01) setView(F, ms);
  for (let k = ms ? 0 : 1; ; ) { k = ms ? Math.min(1, (now() - t0) / ms) : 1; const e = k * k * (3 - 2 * k); await hardware(from * (to / from) ** e); if (my !== zoomRun) return false; zoomUi(); if (k >= 1 || !S.hw) break; await wait(16); }
  await wait(120); return my === zoomRun;
}
const home = () => S.hw && S.zmin < 1 ? S.zmin : 1;
function manual() { S.run++; if (S.phase !== 'still') phase('still'); }

/* ---------- Kamera starten ---------- */
export async function start() {
  const my = ++gen; stop(false); S.still = false; hooks.show('cam'); $('cam').classList.remove('off'); $('nocam').hidden = true; hint('Kamera startet'); layout();
  if (!navigator.mediaDevices?.getUserMedia) return none('unavailable');
  // Mit echtem Foto reicht ein kleineres Livebild, das läuft flüssiger
  const size = SHARP && !S.noPhoto ? { width: { ideal: 1920 }, height: { ideal: 1440 } } : { width: { ideal: 4032 }, height: { ideal: 3024 } }, who = { facingMode: S.front ? 'user' : 'environment' };
  let st; try { st = await navigator.mediaDevices.getUserMedia({ audio: false, video: { ...who, ...size } }); }
  catch (e) { try { if (e.name === 'NotAllowedError' || e.name === 'NotFoundError') throw e; st = await navigator.mediaDevices.getUserMedia({ audio: false, video: who }); } catch (e2) { return my === gen && none(e2.name === 'NotFoundError' ? 'missing' : 'denied'); } }
  if (my !== gen) return st.getTracks().forEach(t => t.stop());
  const v = $('video'); v.srcObject = S.stream = st; v.hidden = false; $('still').hidden = true; await v.play().catch(() => { });
  for (let i = 0; i < 80 && !v.videoWidth; i++) await wait(50);
  if (my !== gen) return; if (!v.videoWidth) return none('denied');
  const tr = S.track = st.getVideoTracks()[0], info = tr.getSettings?.() || {}, cap = tr.getCapabilities?.() || {};
  S.front = info.facingMode ? info.facingMode === 'user' : S.front; S.base = size; S.torch = !!cap.torch; S.zoomFails = 0;
  S.hw = !!(cap.zoom && cap.zoom.max > cap.zoom.min * 1.5); S.zmin = S.hw ? cap.zoom.min : 1; S.zmax = S.hw ? cap.zoom.max : 5; S.z = S.hw ? info.zoom || 1 : 1;
  tr.onended = () => S.on && !document.hidden && none('denied');
  begin(v, v.videoWidth, v.videoHeight, my); if (S.hw && Math.abs(S.z - home()) > .02) await zoomTo(home(), 0);
  if (my === gen && (set.find || set.auto) && !S.intro) scan();
}
// Einzelbild statt Live-Kamera: gleiche Suche, nur ohne Schwenken
export function startStill(img) {
  const my = ++gen; stop(false); hooks.show('cam'); const c = $('still'), w = img.naturalWidth || img.width, h = img.naturalHeight || img.height, k = Math.min(1, 4096 / Math.max(w, h));
  c.width = Math.round(w * k); c.height = Math.round(h * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  $('video').hidden = true; c.hidden = false; S.still = true; S.front = S.hw = false; S.z = S.zmin = 1; S.track = null; begin(c, c.width, c.height, my); S.intro = false; $('intro').hidden = true; scan();
}
function begin(el, w, h, my) {
  Object.assign(S, { src: el, sw: w, sh: h, on: true, faces: [], sharp: 1, prev: null, last: null, hintTill: 0 }); $('cam').classList.remove('off'); $('nocam').hidden = true;
  $('mirror').classList.toggle('on', S.front); S.view = fullView(); layout(); setView(fullView()); zoomUi(); models(); phase('still'); aura(el, w, h); tint(eyesOn(el)); loop(my);
}
export function stop(hide = true) { S.on = false; S.run++; zoomRun++; if (hide) gen++; S.stream?.getTracks().forEach(t => t.stop()); S.stream = S.track = null; $('video').srcObject = null; S.ahead = null; }
function none(why) {
  S.on = false; phase('still'); $('cam').classList.add('off'); $('nocam').hidden = false; $('intro').hidden = true; hint('', 1);
  const T = {
    unavailable: ['Live geht hier nicht.', 'Dieser Browser gibt die Live-Kamera nicht frei. Öffne die App in Safari oder Chrome. Ein einzelnes Foto kannst du trotzdem machen, Motiv findet darin den besten Ausschnitt.'],
    denied: ['Kamera ist noch aus.', 'Erlaube den Zugriff, damit Motiv sehen kann, was du siehst. Das Livebild bleibt auf deinem Gerät.'],
    missing: ['Keine Kamera gefunden.', 'Nimm ein Foto aus der Mediathek, Motiv findet darin den besten Ausschnitt.'],
  }[why]; $('ncT').textContent = T[0]; $('ncP').textContent = T[1]; $('ncRetry').hidden = why !== 'denied';
}
function models() {
  const go = (k, f) => { if (got[k] === undefined) got[k] = 0; return f(n => { got[k] += n; }).then(ok => { if (ok) got[k] = TOTAL[k]; return ok; }); };
  if (!S.models) S.models = cacheReady.then(() => Promise.all([go('auge', loadAuge).then(ok => { if (!ok) S.models = null; }), (eyes.failed.objects ? Promise.resolve() : go('objects', f => eyes.load('objects', f))).then(() => eyes.failed.face || go('face', f => eyes.load('face', f)))]));
}
const progress = () => Math.min(99, Math.round((got.auge || 0) / TOTAL.auge * 100));

/* ---------- Suchen ---------- */
const PATIENCE = 600; // nach so vielen ms gilt das Beste bis dahin, aber erst ab zehn Blicken. Langsame Geräte kommen nach und nach mit weniger aus.
const needed = age => age > PATIENCE * 3 ? 1 : age > PATIENCE * 2 ? 4 : age > PATIENCE * 1.6 ? 7 : age > PATIENCE ? 10 : 99;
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
  if (!S.on || S.busy) return; const my = ++S.run, alive = () => S.on && my === S.run; pref.set('scans', pref.get('scans', 0) + (S.phase === 'still' ? 1 : 0)); phase('suche'); S.hintTill = 0;
  const t0 = now(); let a = !tap && fits(S.ahead) ? S.ahead : null, missed = 0; if (!a && S.ahead) S.ahead.stop = true;
  // Ist die Bild-KI noch nicht da, warte ich kurz. Dauert es länger, müssen die einfachen Augen reichen.
  while (alive() && !auge.ready && !auge.failed && now() - t0 < (S.still ? 9e5 : progress() > 97 ? 6000 : 1500)) { hint(`Die Bild-KI lädt noch, ${progress()} %`); await wait(60); }
  while (alive()) {
    hint(tap ? 'Ich schaue mir das genauer an.' : 'Ich suche das beste Motiv.'); a ??= glance(tap); if (!tap) S.ahead = a;
    while (alive() && a.hunt && !a.hunt.done && (S.still || a.hunt.n < needed(now() - a.t))) await wait(12);
    if (!alive()) return; const scene = a.scene, at = a.view, r = a.hunt?.best(set.auto ? S.taken : S.skip) || simple(scene), w = r.name ? r : words(r.j, scene, r.crop), box = { x: at.x + r.crop.x * at.w, y: at.y + r.crop.y * at.h, w: r.crop.w * at.w, h: r.crop.h * at.h };
    // Es gibt immer ein Bestes. Ausnahmen: „Nur gute Motive“ ist an, oder der Selbstauslöser hatte diese Ansicht schon und sieht an keiner anderen Stelle etwas Neues.
    const seen = set.auto && S.shotSig && changed(S.shotSig) <= .1, same = seen && S.shotBox && Math.max(share(box, S.shotBox), share(S.shotBox, box)) > .3, fresh = r.ok && !r.old && !same && w.name !== BEST;
    if (set.strict ? (set.auto ? fresh : r.ok) : !seen || fresh) {
      if (r.old) S.skip = []; const t = new Tracker(a.st, box), goal = { ...w, j: r.j || null }, flat = t.contrast < FLAT;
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
  if (alive()) { phase('still'); hint(S.still ? IDLE : 'Nichts Gutes gefunden. Such dir eine andere Ecke und tippe auf ✦', 3500); }
}
function snapshot(w = 768) { const c = document.createElement('canvas'), v = S.view; c.width = w; c.height = Math.round(w / Ao()); c.getContext('2d', { willReadFrequently: true }).drawImage(S.src, v.x * S.sw, v.y * S.sh, v.w * S.sw, v.h * S.sh, 0, 0, c.width, c.height); return c; }
function eyesOn(src) { eyes.grab(src, S.sw, S.sh); return eyes.stats(null); }
function sceneOf(view) { eyes.grab(view, view.width, view.height); const st = eyes.stats(null), faces = eyes.detectFaces() || [], objects = eyes.detectObjects() || []; return { Ao: Ao(), faces, objects, sal: saliency(st), horizon: horizon(st), st }; }
// Ohne Bild-KI: Gesichter, bekannte Dinge, sonst die auffälligste Stelle
function simple(scene) {
  const sub = mainSubject({ ...scene, area: scene.sal.area }), p = sub && propose({ As: Ao(), subject: sub, others: [], ...scene.sal, horizon: scene.horizon }, { Ao: Ao() });
  return { ok: !!p && p.score > .6 && sub.kind !== 'area', crop: p?.crop || { x: .14, y: .14, w: .72, h: .72 }, name: !sub || sub.kind === 'area' ? BEST : sub.label, hint: 'Fokussiere auf die Mitte des Rahmens.', j: null };
}
const sig = st => { const o = []; for (let j = 0; j < 16; j++) for (let i = 0; i < 12; i++) o.push(st.g[Math.floor((j + .5) / 16 * st.h) * st.w + Math.floor((i + .5) / 12 * st.w)]); return o; };
const changed = a => { if (!S.st) return 1; const b = sig(S.st); return a.reduce((s, v, i) => s + Math.abs(v - b[i]), 0) / a.length; };

/* ---------- Hinführen und heranzoomen ---------- */
function lead() { phase('ziel'); S.ease = null; $('tagName').textContent = S.goal.name; hint(S.goal.hint); draw(); }
async function arrive() {
  const g = S.goal, my = S.run; phase('zoom'); hint(g.hint);
  const box = g.track.box, z = total() * S.view.w / box.w; S.back = total();
  if (set.zoom || S.still) { if (!await zoomTo(z, 460, box) || my !== S.run || !S.on) return; } else if (!S.hw) await wait(200);
  if (!S.still) { // Nach dem Zoom dasselbe Motiv wiederfinden, damit ich merke, wenn du wegschwenkst
    const st = S.st = eyesOn(S.src); if (S.hw || !set.zoom) { const k = set.zoom ? z / total() : 1, v = S.view, w = set.zoom ? v.w / k : g.track.box.w, h = set.zoom ? v.h / k : g.track.box.h, m = mid(set.zoom ? v : g.track.box); g.track.box = { x: m.x - w / 2, y: m.y - h / 2, w, h }; if (!g.track.find(st, .3)) g.track = new Tracker(st, { x: m.x - w / 2, y: m.y - h / 2, w, h }); }
  }
  phase('bereit'); S.ease = null; $('tagName').textContent = g.name; $('tag').hidden = false; hint(g.hint); draw(); ping(); if (S.still) hint('So würde ich es nehmen.');
}
async function retreat() { S.run++; const my = S.run; phase('suche'); await zoomTo(S.back || home(), 300); if (my === S.run && S.on) scan(); }
const DIR = [['rechts', 1, 0], ['links', -1, 0], ['unten', 0, 1], ['oben', 0, -1]];
function draw() { // Rahmen, Strichlinie, Schild und Pfeil an ihre Stelle
  const g = S.goal; if (!g || (S.phase !== 'ziel' && S.phase !== 'bereit')) return; const r = onView(g.track.box);
  const e = S.ease = S.ease ? Object.fromEntries(Object.keys(r).map(k => [k, S.ease[k] + (r[k] - S.ease[k]) * .5])) : r, W = S.W, H = S.H, c = mid(e), dx = c.x - .5, dy = c.y - .5, far = Math.hypot(dx, dy / Ao());
  const tag = $('tag'), state = $('tagState'), arrow = a => { state.className = 'arrow'; state.textContent = ''; state.style.setProperty('--a', a + 'rad'); }, ang = Math.atan2(dy * H, dx * W);
  if (S.phase === 'ziel') {
    const f = $('frame'); f.hidden = false; f.style.transform = `translate(${e.x * W}px,${e.y * H}px)`; f.style.width = e.w * W + 'px'; f.style.height = e.h * H + 'px';
    const d = $('dash'); d.setAttribute('x1', W / 2); d.setAttribute('y1', H / 2); d.setAttribute('x2', c.x * W); d.setAttribute('y2', c.y * H); d.style.opacity = far > .05 ? 1 : 0;
    tag.hidden = false; tag.classList.remove('up'); const tw = tag.offsetWidth, x = limit(c.x * W - tw / 2, 8, W - tw - 8), under = (e.y + e.h) * H + 10; tag.style.transform = `translate(${x}px,${limit(under > H - 92 ? e.y * H - 44 : under, 10, H - 92)}px)`; arrow(ang);
    $('cross').classList.toggle('ok', far < .085);
  } else {
    const ok = S.centered = far < .17; tag.classList.add('up'); tag.style.transform = `translate(${(W - tag.offsetWidth) / 2}px,14px)`; $('cross').classList.toggle('ok', ok); $('bubShoot').hidden = !ok; $('shutter').classList.toggle('free', ok || !set.strict);
    if (ok) { state.className = 'ready'; state.textContent = 'Bereit'; } else arrow(ang);
    if (!S.still) { const way = [...DIR].sort((a, b) => b[1] * dx + b[2] * dy - a[1] * dx - a[2] * dy)[0][0]; hint(ok ? g.hint : `Etwas weiter nach ${way}.`); }
  }
  return far;
}

/* ---------- Laufende Beobachtung ---------- */
async function loop(my) {
  let t = now(), n = 0;
  while (S.on && my === gen) {
    const t0 = now(), dt = Math.min(300, t0 - t); t = t0; const fast = S.phase === 'ziel' || S.phase === 'bereit' || S.phase === 'suche';
    if (!document.hidden && !S.busy && !$('cam').hidden && !S.still) try { step(dt, ++n); } catch (e) { console.warn('Analyse', e); }
    await wait(Math.max(12, (fast ? 40 : 110) - (now() - t0)));
  }
}
function step(dt, n) {
  if (S.phase === 'zoom') return; eyes.grab(S.src, S.sw, S.sh); const st = eyes.stats(S.prev, dt); S.prev = S.st = st; S.steady = (S.steady ?? 1) * .6 + st.steady * .4; S.sharp = Math.max(st.sharp, S.sharp * .995); if (n % 2) aura(eyes.small, eyes.small.width, eyes.small.height, .3); else if (n % 8 === 0) tint(st);
  if (S.phase === 'still' && auge.ready && !S.intro && n % 2) peek();
  const g = S.goal; if (!g || (S.phase !== 'ziel' && S.phase !== 'bereit')) return;
  if (!g.j && auge.ready && S.phase === 'ziel') return scan(); // die Bild-KI ist inzwischen da und kann es besser
  if (!g.track.step(st)) { hint('Verloren. Ich suche neu.', 900); return S.phase === 'bereit' ? retreat() : scan(); }
  if (S.phase === 'bereit' && !S.hw && set.zoom) { const b = clampCrop(g.track.box), v = S.view; if (iou(v, b) > .5) setView({ x: v.x + (b.x - v.x) * .35, y: v.y + (b.y - v.y) * .35, w: v.w, h: v.h }); } // digital: Ausschnitt bleibt am Motiv
  const far = draw();
  if (S.phase === 'ziel') { S.hold = far < .085 ? S.hold + dt : 0; if (S.hold > 130) arrive(); return; }
  if (far > .5) return retreat();
  if (n % 6 === 0) S.faces = eyes.detectFaces() || S.faces;
  const calm = S.centered && S.steady > .5 && st.sharp > S.sharp * .5 && !S.faces.some(f => f.blink > .55) && !$('sheet').open;
  S.arm = set.auto && calm && (g.j || auge.failed) ? S.arm + dt : 0; if (S.arm > 650) { S.arm = 0; capture(true); }
}

/* ---------- Auslösen ---------- */
let FC = null;
async function press() {
  if (S.busy || !S.on) return; const sh = $('shutter');
  if (S.phase !== 'bereit') { // Ohne gefundenes Motiv: das ganze Sucherbild, mit „Nur gute Motive“ erst nachsehen
    S.run++; const my = S.run; if (S.phase !== 'still') phase('still');
    if (set.strict && !auge.ready && !auge.failed) { models(); return hint(`Die Bild-KI lädt noch, ${progress()} %`, 1500); }
    const a = fits(S.ahead) ? S.ahead : set.strict && auge.ready ? S.ahead = glance() : null; if (set.strict) while (a && !a.hunt.n && !a.hunt.done) await wait(12); if (my !== S.run) return;
    const r = a?.hunt.best(), j = r?.full?.j; if (set.strict && r && !r.ok) { sh.classList.remove('no'); void sh.offsetWidth; sh.classList.add('no'); return hint(`${why(j || r.j)} Kein Foto.`, 2600); } S.judge = j;
  } else if (set.strict && !S.centered && !S.still) return hint('Erst wieder in die Mitte schwenken.', 1200);
  if (set.timer && !S.still) { const my = S.run, c = $('count'); for (let i = set.timer; i > 0; i--) { c.textContent = i; c.hidden = false; await wait(1000); if (my !== S.run || !S.on) { c.hidden = true; return; } } c.hidden = true; }
  capture(false);
}
async function photo() { // Foto in voller Auflösung, sonst das beste Bild aus einer kurzen Serie
  const shrink = (src, w, h) => { const k = Math.min(1, 4096 / Math.max(w, h)); FC.width = Math.round(w * k); FC.height = Math.round(h * k); FC.getContext('2d').drawImage(src, 0, 0, FC.width, FC.height); };
  FC ??= document.createElement('canvas'); const flash = set.flash && !S.still;
  if (flash && S.front) { $('blink').classList.add('light'); await wait(260); }
  try {
    if (SHARP && !S.noPhoto && S.track) try {
      const ic = new ImageCapture(S.track), cap = await Promise.race([ic.getPhotoCapabilities().catch(() => null), wait(600)]), o = { imageWidth: Math.min(4032, cap?.imageWidth?.max || 4032), imageHeight: Math.min(3024, cap?.imageHeight?.max || 3024) }, late = ms => wait(ms).then(() => { throw new Error('zu langsam'); });
      const blob = await Promise.race([ic.takePhoto({ ...o, fillLightMode: flash && !S.front ? 'flash' : 'off' }).catch(() => ic.takePhoto()), late(4500)]), u = URL.createObjectURL(blob), i = new Image(); i.src = u;
      try { await i.decode(); if (Math.abs(i.naturalWidth / i.naturalHeight / As() - 1) > .03) throw new Error('anderes Format'); shrink(i, i.naturalWidth, i.naturalHeight); } finally { URL.revokeObjectURL(u); } return;
    } catch (e) { console.warn('Foto, nehme das Livebild', e); S.noPhoto = true; }
    if (flash && S.torch && !S.front) { S.lamp = true; await S.track.applyConstraints({ ...S.base, advanced: [{ torch: true, ...(S.hw ? { zoom: S.z } : {}) }] }).catch(() => { }); await wait(420); }
    let best = -1, prev = null; for (let i = 0; i < (S.still ? 1 : 3); i++) { if (i) await wait(60); eyes.grab(S.src, S.sw, S.sh); const st = eyes.stats(prev); prev = st; let q = st.sharp; if (S.faces.length) { const f = eyes.detectFaces() || []; if (f.length) q *= 1.6 - Math.max(...f.map(v => v.blink)); } if (q > best) { best = q; shrink(S.src, S.sw, S.sh); } }
    if (S.lamp) { S.lamp = false; S.track?.applyConstraints({ ...S.base, advanced: [{ torch: false, ...(S.hw ? { zoom: S.z } : {}) }] }).catch(() => { }); }
  } finally { $('blink').classList.remove('light'); }
}
// Welcher Look passt? Nach Rubrik des Motivs und Licht
const tip = (j, st) => { const r = j?.word.r, blue = st && bluish(st); return st && st.mean < .17 ? 'nacht' : r === 4 ? 'pfirsich' : r === 6 ? 'honig' : r === 7 ? 'ahorn' : r === 3 ? 'daemmer' : r <= 1 ? blue ? 'kueste' : 'daemmer' : r === 2 ? 'linde' : 'honig'; };
function bluish(st) { let b = 0, n = 0; for (let i = 0; i < st.rgba.length; i += 400) { if (st.rgba[i + 2] > st.rgba[i] * 1.12) b++; n++; } return b / n > .4; }
// Dunkle Ausschnitte etwas heben, Nacht bleibt Nacht
const light = m => { const v = m < .17 ? .08 : limit(Math.log2(.45 / m) * .34, -.12, .3); return Math.abs(v) < .05 ? 0 : Math.round(v * 100) / 100; };
async function capture(auto) {
  if (S.busy || !S.on) return; S.busy = true; const g = S.goal, j = g?.j || S.judge, ready = S.phase === 'bereit'; S.judge = null; $('shutter').classList.add('busy'); click();
  try {
    const shot = photo(), b = $('blink'); b.classList.remove('go'); void b.offsetWidth; b.classList.add('go'); hint('Hab’s.', 1100); await shot;
    const blob = await toBlob(FC, .93), v = S.view, film = tip(j, S.st || eyesOn(S.src)), id = Date.now(); eyes.grab(snapshot(320), 3, 4); const mean = eyes.stats(null).mean; S.shotBox = S.still ? null : { ...v }; if (j?.f) S.taken = [...S.taken.slice(-11), j.f];
    const s = { id: id + '-' + Math.random().toString(36).slice(2, 6), ts: id, blob, w: FC.width, h: FC.height, crop: clampCrop({ ...v }), rot: 0, flip: S.front && set.mirror, label: ready && g ? g.name === BEST ? 'Foto' : g.name.replace(/^(Der|Die|Das) /, '') : j && j.dull < .5 ? j.word.n : 'Foto', auto, score: Math.round(100 * (j?.score || .5)), tip: film, look: { ...LOOK0, seed: 1 + Math.floor(Math.random() * 90), date: set.date, ...(set.look ? { film, frame: 'buetten', exp: light(mean) } : {}) } };
    S.busy = false; $('shutter').classList.remove('busy'); const edit = S.still || (set.edit && !auto); await hooks.shot(s, FC, edit); if (edit) return;
  } catch (e) { console.warn('Aufnahme', e); hint('Das ging schief. Versuch es noch mal.', 2000); }
  S.busy = false; $('shutter').classList.remove('busy'); if (!S.on) return;
  S.run++; phase(set.auto || set.find ? 'suche' : 'still'); hint('Hab’s.', 900); const my = S.run; await zoomTo(home(), 300); S.shotSig = sig(eyesOn(S.src)); if (my === S.run && S.on && (set.auto || set.find)) scan();
}

/* ---------- Töne und Wasserwaage ---------- */
let ac = null; const tone = (f, ms, v) => { if (!set.sound || !ac) return; const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime; o.frequency.value = f; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0001, t + ms / 1000); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + ms / 1000); };
const click = () => { tone(1900, 40, .25); setTimeout(() => tone(900, 50, .2), 55); }, ping = () => tone(1320, 220, .16);
let levelOn = false;
async function level() { // braucht auf dem iPhone eine Erlaubnis, die nur nach einem Tippen gefragt werden darf
  if (levelOn || !set.level || typeof DeviceMotionEvent === 'undefined') return; levelOn = true;
  try { if (DeviceMotionEvent.requestPermission && await DeviceMotionEvent.requestPermission() !== 'granted') { setting('level', false); levelOn = false; return; } } catch { levelOn = false; return; }
  let a = 0; addEventListener('devicemotion', e => {
    const g = e.accelerationIncludingGravity, L = $('level'); if (!g || g.x == null || $('cam').hidden) return; const k = Math.round(limit(g.x * 7, -50, 50) / 4) * 4; if (k !== S.tilt && now() - (S.tiltAt || 0) > 70) { S.tilt = k; S.tiltAt = now(); document.documentElement.style.setProperty('--tilt', k + 'deg'); } const s = g.y < 0 ? 1 : -1, flat = Math.hypot(g.x, g.y) < 3.2; L.hidden = !set.level || flat; if (L.hidden) return;
    let r = Math.atan2(g.x * s, -g.y * s) * 180 / Math.PI; r = ((r + 45) % 90 + 90) % 90 - 45; a += (r - a) * .25; const even = Math.abs(a) < 1; L.classList.toggle('even', even); L.style.setProperty('--r', (even ? 0 : -a) + 'deg');
  });
}
function applySettings(k) {
  $('raster').hidden = !set.grid; if (!set.level) $('level').hidden = true; $('flash').setAttribute('aria-pressed', set.flash); open();
  if (k === 'level' && set.level) level(); if (k === 'sound' && set.sound) { ac ??= new (window.AudioContext || window.webkitAudioContext)(); ac.resume?.(); ping(); }
  if ((k === 'auto' || k === 'find') && set[k]) S.pending = true;
}
// Nach dem Schließen der Einstellungen gleich loslegen, wenn das eingeschaltet wurde
export function resume() { if (S.pending && S.on && !S.still && S.phase === 'still' && !S.intro) scan(); S.pending = false; }
export function flip() { S.front = !S.front; start(); }
export function ratio(r) { S.ratio = r; pref.set('ratio', r); showRatio(); if (S.src && S.on) { manual(); S.view = fullView(); layout(); setView(fullView()); if (S.hw) S.z = S.track.getSettings?.().zoom ?? S.z; zoomUi(); if (S.still) scan(); } else layout(); }
function showRatio() { const b = $('ratio'); b.querySelector('span').textContent = S.ratio; b.style.setProperty('--w', Math.round(18 * Math.min(1, Ao())) + 'px'); b.style.setProperty('--h', Math.round(18 / Math.max(1, Ao())) + 'px'); }

/* ---------- Bedienung ---------- */
function gestures() {
  const st = $('stage'), P = new Map(); let from = null, pinch = 0, z0 = 1, last = 0;
  const at = e => { const r = st.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  st.addEventListener('pointerdown', e => { if (e.target.closest('button') || S.intro || !S.on) return; try { st.setPointerCapture(e.pointerId); } catch { } P.set(e.pointerId, at(e)); if (P.size === 1) from = { ...at(e), t: now() }; else if (P.size === 2) { const [a, b] = [...P.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); z0 = total(); from = null; manual(); } });
  st.addEventListener('pointermove', e => { if (!P.has(e.pointerId)) return; P.set(e.pointerId, at(e)); if (P.size === 2 && pinch && now() - last > 45) { last = now(); const [a, b] = [...P.values()]; zoomTo(limit(z0 * Math.hypot(a.x - b.x, a.y - b.y) / pinch, S.hw ? S.zmin : 1, S.hw ? S.zmax : 6), 0); } });
  const end = e => { const p = P.get(e.pointerId); P.delete(e.pointerId); if (P.size < 2) pinch = 0; if (!from || !p || e.type === 'pointercancel') { from = null; return; } const tapped = Math.hypot(p.x - from.x, p.y - from.y) < 12 && now() - from.t < 500; from = null; if (tapped && !S.busy) { const x = p.x / S.W; scan({ x: S.front ? 1 - x : x, y: p.y / S.H }); } };
  st.addEventListener('pointerup', end); st.addEventListener('pointercancel', end);
}
export function init(h) {
  hooks = h; if (!LIVE.includes(S.ratio)) S.ratio = '3:4'; showRatio(); gestures(); new ResizeObserver(layout).observe(document.querySelector('.room')); applySettings();
  S.intro = !pref.get('intro', false); $('intro').hidden = !S.intro;
  $('letsgo').onclick = () => { S.intro = false; pref.set('intro', true); $('intro').hidden = true; level(); phase(S.phase); if ((set.find || set.auto) && S.on) scan(); };
  $('scan').onclick = () => { level(); if (S.phase === 'still') { if (!auge.ready) models(); scan(); } else if (S.phase === 'bereit') { if (S.still) scan(); else { if (S.goal?.j) S.skip = [...S.skip, S.goal.j.f]; S.back = home(); retreat(); } } else { manual(); if (!S.still && Math.abs(total() - home()) > .05 && S.phase === 'still' && S.back) zoomTo(S.back, 300); } };
  $('shutter').onclick = press; $('ncRetry').onclick = () => start();
  $('flash').onclick = () => { if (!set.flash && !S.still && !S.front && !S.torch && !SHARP) return hint('Dieses Gerät gibt den Blitz hier nicht frei.', 2000); setting('flash', !set.flash); hint(set.flash ? 'Blitz an.' : 'Blitz aus.', 900); };
  document.addEventListener('visibilitychange', () => { if (document.hidden || !S.on || S.still) return; if (S.track?.readyState === 'ended') start(); else $('video').play().catch(() => { }); });
}
