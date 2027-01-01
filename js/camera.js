// Kamera: Live-Bild, automatischer Ausschnitt, Regie, Posen und Auto-Auslöser.
import { Eyes, saliency, horizon, Tracker } from './vision.js';
import { propose, direct, mainSubject, cropSize, clampCrop, iou } from './compose.js';
import { POSES, GROUPS, byId, drawPose, match, fitTo } from './poses.js';
import { LOOK0, toBlob } from './film.js';
import { pref } from './store.js';

const $ = id => document.getElementById(id), wait = ms => new Promise(r => setTimeout(r, ms));
export const RATIOS = { '3:4': 3 / 4, '4:5': 4 / 5, '1:1': 1, '9:16': 9 / 16, '4:3': 4 / 3, '16:9': 16 / 9 };
const LIVE = ['3:4', '4:5', '1:1', '9:16'];
export const eyes = new Eyes();
const TOTAL = { face: 5010997, objects: 6137176, pose: 7703465 };

const S = { // Zustand
  on: false, src: null, sw: 0, sh: 0, still: false, front: false, stream: null, lens: null, wide: null,
  mode: 'auto', ratio: pref.get('ratio', '3:4'), auto: pref.get('auto', true), pose: byId(pref.get('pose', 'locker')) || POSES[0], flipPose: false, zoom: 1,
  view: { x: 0, y: 0, w: 1, h: 1 }, target: null, settled: 0, arm: 0, busy: false, last: null, count: 0,
  faces: [], objects: [], area: null, horizon: null, pick: null, lock: null, seenAt: 0, match: 0, msgUntil: 0, got: {}, sharp: 1,
};
let hooks = {}, tick = 0, gen = 0;
export const state = S;
const Ao = () => RATIOS[S.ratio], As = () => S.sw / S.sh;
const fullView = () => { const c = cropSize(As(), Ao(), 1); return clampCrop({ x: (1 - c.w) / 2, y: (1 - c.h) / 2, ...c }); };

/* ---------- Anzeige ---------- */
function layout() {
  const room = document.querySelector('.room'), say = document.querySelector('.say').offsetHeight || 64;
  const W = room.clientWidth - 28 - 20, H = room.clientHeight - 8 - 10 - say; if (W < 50 || H < 50) return;
  const w = Math.min(W, H * Ao()), h = w / Ao(), st = $('stage');
  st.style.width = Math.round(w) + 'px'; st.style.height = Math.round(h) + 'px'; S.W = Math.round(w); S.H = Math.round(h);
  const d = Math.min(2, devicePixelRatio || 1), o = $('over'); o.width = S.W * d; o.height = S.H * d; S.d = d;
  if (S.src) setView(S.view, false);
}
function setView(v, glide = true) {
  S.view = v; const el = S.src; if (!el || !S.W) return;
  const s = 1 / v.w, h0 = S.W / As();
  el.classList.toggle('glide', glide); el.style.width = S.W + 'px'; el.style.height = h0 + 'px';
  el.style.transform = `translate(${-v.x * s * S.W}px,${-v.y * s * h0}px) scale(${s})`;
  if (glide) S.glideTill = performance.now() + 750;
  brackets(glide);
}
// Kamerabild-Koordinate -> Punkt auf der Bühne
const toStage = p => { let x = (p.x - S.view.x) / S.view.w * S.W; const y = (p.y - S.view.y) / S.view.h * S.H; return { x, y }; };
function fromStage(px, py) { if (S.front) px = S.W - px; return { x: S.view.x + px / S.W * S.view.w, y: S.view.y + py / S.H * S.view.h }; }
function brackets(slow) {
  const b = $('brackets'), t = S.target; b.hidden = !t || S.mode === 'pose'; if (b.hidden) return;
  const a = toStage(t), z = toStage({ x: t.x + t.w, y: t.y + t.h }), m = 7;
  const l = Math.max(m, a.x), r = Math.min(S.W - m, z.x), o = Math.max(m, a.y), u = Math.min(S.H - m, z.y);
  b.classList.toggle('slow', !!slow); b.style.left = (S.front ? S.W - r : l) + 'px'; b.style.top = o + 'px'; b.style.width = Math.max(44, r - l) + 'px'; b.style.height = Math.max(44, u - o) + 'px';
}
let saidAt = 0, said = '';
function say(t, sub, hold = 0) {
  const now = performance.now(); if (now < S.msgUntil && !hold) return;
  if (t !== said && (hold || now - saidAt > 550)) { $('say').textContent = said = t; saidAt = now; }
  if (sub != null) $('sub').textContent = sub; if (hold) S.msgUntil = now + hold;
}
function ring(v, ok) { $('ring').style.strokeDashoffset = 100 - Math.max(0, Math.min(1, v)) * 100; $('shutter').classList.toggle('ok', !!ok); $('brackets').classList.toggle('ok', !!ok); }

/* ---------- Kamera starten ---------- */
export async function start() {
  const my = ++gen; stop(false); S.still = false; show('cam');
  say('Einen Moment.', 'Kamera startet', 400);
  if (!navigator.mediaDevices?.getUserMedia) return none('unavailable');
  pref.set('wantcam', Date.now());
  const size = { width: { ideal: 4032 }, height: { ideal: 3024 } }, who = S.lens ? { deviceId: { exact: S.lens } } : { facingMode: S.front ? 'user' : 'environment' };
  let st;
  try { st = await navigator.mediaDevices.getUserMedia({ audio: false, video: { ...who, ...size } }); }
  catch (e) {
    if (e.name === 'OverconstrainedError' || e.name === 'NotReadableError' || e.name === 'AbortError') { S.lens = null; try { st = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: S.front ? 'user' : 'environment' } }); } catch (e2) { e = e2; } }
    if (!st) { const perms = await Promise.race([Promise.resolve(window.claude?.use?.('permissions')).catch(() => null), wait(1500)]); const q = await Promise.resolve(perms?.state?.('camera')).catch(() => null); return my === gen && none(q === 'unavailable' ? 'unavailable' : e.name === 'NotFoundError' ? 'missing' : 'denied'); }
  }
  if (my !== gen) { st.getTracks().forEach(t => t.stop()); return; }
  const v = $('video'); v.srcObject = S.stream = st; v.hidden = false; $('still').hidden = true;
  await v.play().catch(() => { }); for (let i = 0; i < 60 && !v.videoWidth; i++) await wait(50);
  if (my !== gen) return; if (!v.videoWidth) return none('denied');
  const tr = st.getVideoTracks()[0], set = tr.getSettings?.() || {}, cap = tr.getCapabilities?.() || {};
  S.front = set.facingMode ? set.facingMode === 'user' : S.front; $('torch').hidden = !cap.torch; $('torch').setAttribute('aria-pressed', 'false');
  tr.onended = () => S.on && !document.hidden && none('denied');
  const devs = await navigator.mediaDevices.enumerateDevices().catch(() => []);
  S.wide = S.front ? null : devs.find(d => d.kind === 'videoinput' && /ultra/i.test(d.label) && !/triple|dual/i.test(d.label))?.deviceId || null;
  pref.set('wantcam', 0); begin(v, v.videoWidth, v.videoHeight, my);
}
// Einzelbild statt Live-Kamera: gleiche Logik, nur ohne Auto-Auslöser
export async function startStill(img) {
  const my = ++gen; stop(false); show('cam'); const c = $('still'), w = img.naturalWidth || img.width, h = img.naturalHeight || img.height, k = Math.min(1, 4096 / Math.max(w, h));
  c.width = Math.round(w * k); c.height = Math.round(h * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  $('video').hidden = true; c.hidden = false; S.still = true; S.front = false; $('torch').hidden = true;
  begin(c, c.width, c.height, my);
}
function begin(el, w, h, my) {
  Object.assign(S, { src: el, sw: w, sh: h, on: true, target: null, settled: 0, arm: 0, last: null, faces: [], objects: [], area: null, horizon: null, pick: null, lock: null, seenAt: 0, zoom: 1, sharp: 1, match: 0 });
  $('cam').classList.remove('off'); $('nocam').hidden = true; $('mirror').classList.toggle('on', S.front); $('selfie').hidden = S.still; $('flip').hidden = S.still;
  S.view = fullView(); layout(); setView(fullView(), false); zoomUi(); dropUi(); loadModels(); loop(my);
}
export function stop(hide = true) { S.on = false; if (hide) gen++; S.stream?.getTracks().forEach(t => t.stop()); S.stream = null; $('video').srcObject = null; }
function none(why) {
  S.on = false; $('cam').classList.add('off'); $('nocam').hidden = false;
  const T = {
    unavailable: ['Live geht hier nicht.', (window.claude ? 'Die Claude-App gibt Seiten keine Live-Kamera.' : 'Dieser Browser gibt die Live-Kamera nicht frei.') + ' Öffne diese Seite in Safari oder Chrome, dann läuft alles automatisch. Hier kannst du trotzdem ein Foto machen, und Motiv findet den besten Ausschnitt.'],
    denied: ['Kamera ist noch aus.', 'Erlaube den Zugriff, damit Motiv sehen kann, was du siehst. Das Live-Bild bleibt auf deinem Gerät.'],
    missing: ['Keine Kamera gefunden.', 'Nimm ein Foto aus der Mediathek, Motiv findet darin den besten Ausschnitt.'],
  }[why]; $('ncT').textContent = T[0]; $('ncP').textContent = T[1]; $('ncRetry').hidden = why !== 'denied';
}
function show(v) { hooks.show?.(v); }

function loadModels() {
  const go = k => { if (eyes.loading[k]) return eyes.loading[k]; S.got[k] = 0; return eyes.load(k, n => { S.got[k] += n; }).then(ok => { delete S.got[k]; return ok; }); };
  go('face').then(() => go('objects')); if (S.mode === 'pose') go('pose');
}
const loadingText = () => { const k = Object.keys(S.got); if (!k.length) return ''; const a = k.reduce((s, x) => s + S.got[x], 0), b = k.reduce((s, x) => s + TOTAL[x], 0); return `KI lädt, ${Math.min(99, Math.round(a / b * 100))} %`; };

/* ---------- Sehen und entscheiden ---------- */
async function loop(my) {
  let prev = null, tPrev = performance.now();
  while (S.on && my === gen) {
    const t0 = performance.now(), dt = Math.min(500, t0 - tPrev); tPrev = t0;
    if (!document.hidden && !S.busy && $('cam').hidden === false) { try { prev = step(prev, dt); } catch (e) { console.warn('Analyse', e); } }
    await wait(Math.max(30, 120 - (performance.now() - t0)));
  }
}
function step(prev, dt) {
  tick++; eyes.grab(S.src, S.sw, S.sh); const st = eyes.stats(prev, dt), now = performance.now(); S.st = st;
  if (S.still) st.steady = 1; S.sharp = Math.max(st.sharp, S.sharp * .995);
  const posing = S.mode === 'pose';
  // reihum, damit das Bild flüssig bleibt
  const turn = posing ? 9 : tick % 3; let f;
  if (turn === 0 || (turn === 9 && tick % 5 === 0)) { f = eyes.detectFaces(); if (f) { if (f.length || ++S.noFace > 2) S.faces = f; if (f.length) S.noFace = 0; } }
  else if (turn === 1) { const o = eyes.detectObjects(); if (o) { if (o.length || ++S.noObj > 2) S.objects = o; if (o.length) S.noObj = 0; } }
  else if (turn === 2 || !S.sal) { S.sal = saliency(st); S.horizon = horizon(st); }
  const steadyEma = S.steady = (S.steady ?? 1) * .6 + st.steady * .4;
  const face = S.faces[0], flags = { mirror: S.front, steady: S.still ? 1 : steadyEma, dark: st.mean < .09, blink: S.faces.some(x => x.blink > .55), smile: S.faces.length ? S.faces.reduce((a, x) => a + x.smile, 0) / S.faces.length : 0, backlit: !!face && backlit(st, face.box) };
  if (posing) return poseStep(st, flags, dt, now), st;

  // Motiv
  if (S.pick) { if (!S.pick.step(st)) { S.pick = null; dropUi(); say('Motiv verloren.', '', 1200); } }
  if (S.lock?.tracker) { if (!S.lock.tracker.step(st)) { if (S.lock.hunt) { S.lock.tracker = null; } else { S.lock = null; dropUi(); } } }
  else if (S.lock) { hunt(st); }
  let scene, prop;
  if (S.lock) {
    const b = S.lock.tracker?.box; if (!b) { S.target = null; $('tag').hidden = true; brackets(); say(S.lock.say || 'Schwenk zurück zum Motiv.', 'Vergleich unten rechts'); ring(.15); S.arm = 0; if (iou(S.view, fullView()) < .97 && now > (S.glideTill || 0)) setView(fullView()); return st; }
    const crop = clampCrop(b); prop = { crop, off: { x: (b.x - crop.x) / b.w, y: (b.y - crop.y) / b.h }, need: 1, score: .86, s: 1, shot: { name: S.lock.title }, subject: { kind: 'thing', label: S.lock.title } };
    scene = { subject: prop.subject, horizon: null };
  } else {
    let faces = S.faces, objects = S.objects, pick = null;
    if (S.pick) { const b = S.pick.box, c = { x: b.x + b.w / 2, y: b.y + b.h / 2 }, has = o => c.x > o.box.x && c.x < o.box.x + o.box.w && c.y > o.box.y && c.y < o.box.y + o.box.h; faces = faces.filter(has).slice(0, 1); objects = objects.filter(has).sort((p, q) => p.box.w * p.box.h - q.box.w * q.box.h).slice(0, 1); if (!faces.length && !objects.length) pick = { kind: 'thing', count: 1, label: 'Dein Motiv', box: b, focus: c, yaw: 0 }; }
    const subject = mainSubject({ faces, objects, area: S.sal?.area, pick });
    scene = { As: As(), subject, others: subject ? S.objects.map(o => o.box).filter(b => iou(b, subject.box) < .2) : [], sal: S.sal?.sal, sw: S.sal?.sw, sh: S.sal?.sh, horizon: S.horizon };
    prop = propose(scene, { Ao: Ao(), last: S.target });
  }
  S.prop = prop; S.scene = scene;
  if (prop) { const old = S.target, n = prop.crop, k = old && iou(old, n) > .55 ? .45 : 1; S.target = k < 1 ? { x: old.x + (n.x - old.x) * k, y: old.y + (n.y - old.y) * k, w: old.w + (n.w - old.w) * k, h: old.h + (n.h - old.h) * k } : n; S.seenAt = now; S.settled = old && iou(old, S.target) > .8 ? S.settled + dt : 0; }
  else if (now - S.seenAt > 1400) { S.target = null; S.settled = 0; if (S.mode === 'auto' && iou(S.view, fullView()) < .97) setView(fullView()); }
  const moving = now < (S.glideTill || 0);
  if (S.mode === 'auto' && S.target && !moving && S.settled > 480) { const o = iou(S.view, S.target); if (o < (S.lock ? .9 : .84)) setView({ ...S.target }); }
  if (!moving) brackets();

  const d = S.still ? { ok: !!prop, id: 'bild', t: prop ? 'So würde ich’s nehmen.' : 'Ich nehme alles.' } : direct(scene, prop, flags), near = S.target ? iou(S.view, S.target) : 0;
  const light = Math.max(0, 1 - st.clipHi * 3 - Math.max(0, .22 - st.mean) * 3), expr = scene.subject?.kind === 'person' && S.faces.length ? (flags.blink ? 0 : .7) + .3 * flags.smile : .8;
  const M = S.score = prop ? .45 * prop.score + .2 * light + .15 * flags.steady + .2 * expr : 0;
  const what = scene.subject ? scene.subject.label : '', x = S.view.w ? fullView().w / S.view.w : 1;
  const tag = $('tag'); tag.hidden = !what || what === 'Motiv' || !!S.lock || !!S.pick; if (!tag.hidden) tag.textContent = what;
  say(d.t, loadingText() || (prop && d.ok ? [prop.shot.name, x > 1.05 ? x.toFixed(1).replace('.', ',') + '×' : ''].filter(Boolean).join(' · ') : prop?.shot.note && d.id === 'still' ? prop.shot.name : ''));
  const ok = d.ok && (S.still || st.sharp > S.sharp * .6) && (S.mode === 'frei' || near > .78) && !moving; ring(prop ? Math.max(.08, (M - .3) / .6) : 0, ok);
  // Auto-Auslöser
  if (ok && S.auto && !$("sheet").open && !S.still && S.mode === 'auto' && M > (scene.subject.kind === 'area' ? .74 : .68) && awake() && fresh(st, flags, now)) { S.arm += dt; if (S.arm > 650) { S.arm = 0; capture(true); } } else S.arm = 0;
  overlay(null); return st;
}
const awake = () => ['face', 'objects'].every(k => eyes[k] || eyes.failed[k]); // erst auslösen, wenn die Erkennung wirklich da ist
function backlit(st, b) { let a = 0, n = 0; for (let y = Math.floor(b.y * st.h); y < (b.y + b.h) * st.h; y++) for (let x = Math.floor(b.x * st.w); x < (b.x + b.w) * st.w; x++) if (x >= 0 && y >= 0 && x < st.w && y < st.h) { a += st.g[y * st.w + x]; n++; } return n > 6 && a / n < .2 && st.mean > a / n * 1.9; }
// Nicht zehnmal dasselbe Bild: erst wieder auslösen, wenn sich etwas getan hat
const sig = st => { const o = []; for (let j = 0; j < 16; j++) for (let i = 0; i < 12; i++) o.push(st.g[Math.floor((j + .5) / 16 * st.h) * st.w + Math.floor((i + .5) / 12 * st.w)]); return o; };
function fresh(st, fl, now) { const l = S.last; if (!l) return true; if (now - l.at < 2200) return false; const s = sig(st); let d = 0; for (let i = 0; i < s.length; i++) d += Math.abs(s[i] - l.sig[i]); return d / s.length > .055 || fl.smile > l.smile + .3; }

function poseStep(st, fl, dt, now) {
  const lm = eyes.detectPose(); S.lm = lm; const P = S.pose;
  if (lm) {
    let x0 = 1, y0 = 1, x1 = 0, y1 = 0; lm.forEach((p, i) => { if ((p.visibility ?? 1) < .4) return; x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); void i; });
    const hh = Math.abs((lm[11].y + lm[12].y) / 2 - lm[0].y) * 1.5 || .1; y0 = Math.max(0, y0 - hh * .6);
    const box = { x: Math.max(0, x0), y: y0, w: Math.min(1, x1) - Math.max(0, x0), h: Math.min(1, y1) - y0 };
    const sub = { kind: 'person', count: P.bodies.length, label: 'Person', box, head: { x: lm[0].x - hh * .4, y: lm[0].y - hh * .5, w: hh * .8, h: hh }, headH: hh, focus: { x: box.x + box.w / 2, y: lm[0].y }, yaw: 0 };
    const s = Math.min(1, Math.max(.4, P.frame === 'halb' ? hh / cropSize(As(), Ao(), 1).h / .17 : Math.max(box.h / cropSize(As(), Ao(), 1).h / .76, box.w / cropSize(As(), Ao(), 1).w / .8))), z = cropSize(As(), Ao(), s);
    const want = P.frame === 'halb' ? { x: sub.focus.x - z.w / 2, y: lm[0].y - z.h * .3, ...z } : { x: sub.focus.x - z.w / 2, y: box.y + box.h / 2 - z.h * .52, ...z }, c = clampCrop(want);
    S.target = S.target && iou(S.target, c) > .5 ? { x: S.target.x * .7 + c.x * .3, y: S.target.y * .7 + c.y * .3, w: S.target.w * .7 + c.w * .3, h: S.target.h * .7 + c.h * .3 } : c;
    if (now > (S.glideTill || 0) && iou(S.view, S.target) < .8) setView({ ...S.target });
    const m = match(P, lm, As(), S.flipPose); S.match = S.match * .5 + m.score * .5;
    const ok = S.match > .84; ring(Math.max(0, (S.match - .35) / .6), ok); say(ok ? 'Halten.' : m.hint, loadingText() || `${P.name} · ${Math.round(S.match * 100)} %`);
    if (ok && S.auto && !$("sheet").open && !S.still && !fl.blink && (!S.last || now - S.last.at > 3000)) { S.arm += dt; if (S.arm > 600) { S.arm = 0; capture(true); } } else S.arm = 0;
  } else { S.match = 0; ring(0); say(eyes.pose || eyes.failed.pose ? P.name + '.' : 'Gleich geht’s los.', loadingText() || P.tip); if (now > (S.glideTill || 0) && iou(S.view, fullView()) < .97) setView(fullView()); }
  overlay(lm);
}
function overlay(lm) {
  const o = $('over'), c = o.getContext('2d'); if (S.mode !== 'pose') { if (S.inked) { c.clearRect(0, 0, o.width, o.height); S.inked = false; } return; }
  c.clearRect(0, 0, o.width, o.height); S.inked = true; const d = S.d;
  const fit = lm && S.pose.bodies.length === 1 && performance.now() > (S.glideTill || 0) ? fitTo(S.pose, lm, p => { const q = toStage(p); return { x: q.x * d, y: q.y * d }; }, S.flipPose) : null;
  const half = S.pose.frame === 'halb', r = half ? { x: o.width * .05, y: o.height * .1, w: o.width * .9, h: o.height * 1.55 } : { x: o.width * .1, y: o.height * .1, w: o.width * .8, h: o.height * .84 };
  if (!fit && performance.now() < (S.glideTill || 0)) return;
  drawPose(c, S.pose, r, { color: S.match > .84 ? '#9ef0b7' : '#ffffff', style: 'ghost', mirror: S.flipPose, line: 2.5 * d, fit });
}

/* ---------- Auslösen ---------- */
let FC = null;
export async function capture(auto = false) {
  if (S.busy || !S.on) return; S.busy = true; $('shutter').classList.add('busy');
  try {
    FC ??= document.createElement('canvas'); const k = Math.min(1, 4096 / Math.max(S.sw, S.sh)); FC.width = Math.round(S.sw * k); FC.height = Math.round(S.sh * k);
    const x = FC.getContext('2d'), n = S.still ? 1 : auto ? 5 : 3, people = S.faces.length > 0; let best = -1, smile = 0, prev = null, keep = null;
    for (let i = 0; i < n; i++) { // kurze Serie, nur das beste Bild bleibt
      if (i) await wait(70); eyes.grab(S.src, S.sw, S.sh); const st = eyes.stats(prev); prev = st; let q = st.sharp / (S.sharp || 1);
      if (people && !S.still) { const f = eyes.detectFaces() || []; if (f.length) { const b = Math.max(...f.map(v => v.blink)), s = f.reduce((a, v) => a + v.smile, 0) / f.length; q += (1 - b) * .9 + s * .5; smile = Math.max(smile, s); } }
      if (q > best + .02) { best = q; x.drawImage(S.src, 0, 0, FC.width, FC.height); keep = st; }
    }
    const b = $('blink'); b.classList.remove('go'); void b.offsetWidth; b.classList.add('go'); say(auto ? 'Hab’s.' : 'Im Kasten.', '', 1100);
    S.last = { at: performance.now(), sig: sig(keep), smile };
    const crop = clampCrop({ ...S.view }), label = S.mode === 'pose' ? S.pose.name : S.lock ? S.lock.title : S.prop?.subject?.label && S.prop.subject.label !== 'Motiv' ? S.prop.subject.label : S.prop?.shot?.name || 'Foto';
    const blob = await toBlob(FC, .92), person = S.mode === 'pose' || S.prop?.subject?.kind === 'person';
    const shot = { id: Date.now() + '-' + Math.random().toString(36).slice(2, 6), ts: Date.now(), blob, w: FC.width, h: FC.height, crop, rot: 0, flip: false, label, auto, score: Math.round(100 * (S.mode === 'pose' ? .5 + S.match / 2 : S.score || .5)), tip: S.lock?.film || (keep.mean < .2 ? 'nacht' : person ? 'pfirsich' : bluish(keep) ? 'kueste' : 'honig'), look: { ...LOOK0, seed: 1 + Math.floor(Math.random() * 90) } };
    await hooks.shot?.(shot, FC, S.still);
  } catch (e) { console.warn('Aufnahme', e); say('Das ging schief.', 'Versuch es noch mal', 1500); }
  finally { S.busy = false; $('shutter').classList.remove('busy'); }
}
function bluish(st) { let b = 0, n = 0; for (let i = 0; i < st.rgba.length; i += 400) { if (st.rgba[i + 2] > st.rgba[i] * 1.12) b++; n++; } return b / n > .4; }

/* ---------- Motiv wählen, Rahmen zeichnen, Ideen übernehmen ---------- */
function dropUi() { const b = $('drop'); b.hidden = !(S.pick || S.lock); b.textContent = S.lock ? (S.lock.own ? 'Rahmen lösen' : 'Idee verwerfen') : 'Motiv lösen'; $('ref').hidden = !S.lock?.thumb; }
export function release() { S.pick = S.lock = null; S.settled = 0; dropUi(); }
function aspectBox(a, b) { const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2, f = cropSize(As(), Ao(), 1), s = Math.min(1, Math.max(.3, Math.abs(a.x - b.x) / f.w, Math.abs(a.y - b.y) / f.h)), z = cropSize(As(), Ao(), s); return clampCrop({ x: cx - z.w / 2, y: cy - z.h / 2, ...z }); }
// Ausschnitt einer Idee im aktuellen Bild wiederfinden (das Handy hat sich inzwischen bewegt)
function hunt(st) {
  const L = S.lock, t = L.probe; if (!t || tick % 2) return; let best = { c: 1e9 };
  for (const z of [.72, .85, 1, 1.18, 1.38]) { const w = L.crop.w * z, h = L.crop.h * z; for (let y = -.25 * h; y <= 1 - .75 * h; y += .03) for (let x = -.25 * w; x <= 1 - .75 * w; x += .04) { const s = t.sample(st, { x, y, w, h }); let c = 0; for (let i = 0; i < s.length; i += 5) c += Math.abs(s[i] - t.t[i]); c /= s.length / 5; if (c < best.c) best = { c, b: { x, y, w, h } }; } }
  const B = best.b; if (!B) return; // grob gefunden, jetzt genau nachsehen
  for (const z of [.9, .95, 1, 1.05, 1.1]) for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) { const w = B.w * z, h = B.h * z, b = { x: B.x + (B.w - w) / 2 + i / st.w, y: B.y + (B.h - h) / 2 + j / st.h, w, h }, s = t.sample(st, b); let c = 0; for (let n = 0; n < s.length; n += 2) c += Math.abs(s[n] - t.t[n]); c /= s.length / 2; if (c < (best.fine ?? 1e9)) { best.fine = c; best.b = b; } }
  if (best.fine < .095) { L.tracker = new Tracker(st, best.b); L.tracker.t = t.t.slice(); S.settled = 0; }
}
export function adopt(idea, snap, thumb) {
  release(); if (idea.pose && S.mode === 'pose') choosePose(byId(idea.pose));
  const probe = new Tracker(snap, idea.crop); S.lock = { title: idea.title, say: idea.say, film: idea.film, crop: idea.crop, probe, hunt: true, thumb: !!thumb };
  if (S.still) { S.lock.tracker = probe; S.lock.thumb = false; }
  if (thumb) { const c = $('ref').querySelector('canvas'); c.width = thumb.width; c.height = thumb.height; c.getContext('2d').drawImage(thumb, 0, 0); }
  if (S.mode !== 'auto') setMode('auto', true); dropUi(); say(idea.say || idea.title, idea.title, 1800);
}
export function snapshot(max = 1024) { if (!S.on) return null; const k = Math.min(1, max / Math.max(S.sw, S.sh)), c = document.createElement('canvas'); c.width = Math.round(S.sw * k); c.height = Math.round(S.sh * k); c.getContext('2d').drawImage(S.src, 0, 0, c.width, c.height); eyes.grab(S.src, S.sw, S.sh); return { canvas: c, st: eyes.stats(null), As: As(), Ao: Ao(), ratio: S.ratio, local: S.prop?.ideas || [] }; }

/* ---------- Bedienung ---------- */
function setMode(m, keep) {
  S.mode = m; document.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-selected', b.dataset.mode === m)); $('posebar').hidden = m !== 'pose'; if (!keep) release();
  S.target = null; S.settled = S.arm = S.match = 0; S.zoom = 1; $('tag').hidden = true; if (m === 'pose') { loadModels(); $('posebar').querySelector('[aria-pressed=true]')?.scrollIntoView({ inline: 'center', block: 'nearest' }); }
  layout(); if (S.src) setView(fullView()); zoomUi(); overlay(null);
}
function choosePose(p) { if (S.pose === p) S.flipPose = !S.flipPose; else { S.pose = p; S.flipPose = false; } pref.set('pose', p.id); S.match = 0; S.last = null; $('posebar').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.p === p.id)); say(p.name + '.', p.tip, 2200); }
function zoomUi() {
  const z = $('zoom'); z.replaceChildren(); if (S.mode !== 'frei' || S.still && false) return;
  const L = [...(S.wide || S.lens ? [['wide', '0,5']] : []), [1, '1×'], [2, '2×'], [3, '3×']];
  for (const [v, t] of L) { const b = document.createElement('button'); b.textContent = t; b.setAttribute('aria-pressed', v === 'wide' ? !!S.lens : !S.lens && Math.abs(S.zoom - v) < .05); b.onclick = () => { if (v === 'wide') { S.lens = S.wide; S.zoomNext = 1; start().then(() => setMode('frei')); } else if (S.lens) { S.lens = null; start().then(() => { setMode('frei'); setZoom(v); }); } else setZoom(v); }; z.append(b); }
}
function setZoom(v, glide = true) { S.zoom = Math.min(5, Math.max(1, v)); const c = cropSize(As(), Ao(), 1 / S.zoom), o = S.view; setView(clampCrop({ x: glide ? (1 - c.w) / 2 : o.x + (o.w - c.w) / 2, y: glide ? (1 - c.h) / 2 : o.y + (o.h - c.h) / 2, ...c }), glide); const z = $('zoom'); [...z.children].forEach(b => b.setAttribute('aria-pressed', !S.lens && Math.abs(parseFloat(b.textContent.replace(',', '.')) - S.zoom) < .05)); $('sub').textContent = S.zoom.toFixed(1).replace('.', ',') + '×'; }

function gestures() {
  const st = $('stage'), P = new Map(); let from = null, pinch = 0, z0 = 1, drawing = false;
  const at = e => { const r = st.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }, dr = $('draw');
  st.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; try { st.setPointerCapture(e.pointerId); } catch { } P.set(e.pointerId, at(e)); if (P.size === 1) { from = at(e); drawing = false; } else if (P.size === 2) { const [a, b] = [...P.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); from = null; dr.hidden = true; if (S.mode !== 'frei') { const v = fullView().w / S.view.w, view = S.view; setMode('frei'); S.zoom = v; setView(view, false); } z0 = S.zoom; } });
  st.addEventListener('pointermove', e => { if (!P.has(e.pointerId)) return; const p = at(e); P.set(e.pointerId, p); if (P.size === 2 && pinch) { const [a, b] = [...P.values()]; setZoom(z0 * Math.hypot(a.x - b.x, a.y - b.y) / pinch, false); } else if (from && S.mode !== 'pose') { if (Math.hypot(p.x - from.x, p.y - from.y) > 24) drawing = true; if (drawing) Object.assign(dr.style, { left: Math.min(p.x, from.x) + 'px', top: Math.min(p.y, from.y) + 'px', width: Math.abs(p.x - from.x) + 'px', height: Math.abs(p.y - from.y) + 'px' }); dr.hidden = !drawing; } });
  const end = e => {
    const p = P.get(e.pointerId); P.delete(e.pointerId); if (P.size < 2) pinch = 0; if (!from || !p || e.type === 'pointercancel') { from = null; dr.hidden = true; return; }
    const a = fromStage(from.x, from.y), b = fromStage(p.x, p.y); from = null; dr.hidden = true; if (S.mode === 'pose' || !S.st) return;
    if (drawing) { release(); const c = aspectBox(a, b); S.lock = { own: true, title: 'Dein Rahmen', crop: c, tracker: new Tracker(S.st, c) }; if (S.mode !== 'auto') setMode('auto', true); say('Dein Rahmen.', 'Ich halte ihn fest', 1400); }
    else if (S.mode === 'frei' && S.target && b.x > S.target.x && b.x < S.target.x + S.target.w && b.y > S.target.y && b.y < S.target.y + S.target.h && iou(S.view, S.target) < .8) { S.zoom = fullView().w / S.target.w; setView({ ...S.target }); return; }
    else { S.lock = null; const hit = [...S.faces.map(f => f.box), ...S.objects.map(o => o.box)].filter(q => b.x > q.x && b.x < q.x + q.w && b.y > q.y && b.y < q.y + q.h).sort((m, n) => m.w * m.h - n.w * n.h)[0], w = .2; S.pick = new Tracker(S.st, hit || { x: b.x - w / 2, y: b.y - w / 2 * As(), w, h: w * As() }); S.target = null; say('Darum geht’s.', 'Dein Motiv', 1100); }
    S.settled = 0; S.last = null; dropUi();
  };
  st.addEventListener('pointerup', end); st.addEventListener('pointercancel', end);
}
export function init(h) {
  hooks = h; gestures(); new ResizeObserver(layout).observe(document.querySelector('.room'));
  const bar = $('posebar'); POSES.forEach((p, i) => { if (!i || POSES[i - 1].group !== p.group) { const s = document.createElement('span'); s.textContent = GROUPS[p.group]; bar.append(s); } const b = document.createElement('button'), c = document.createElement('canvas'); c.width = 100; c.height = 140; drawPose(c.getContext('2d'), p, { x: 6, y: 6, w: 88, h: 128 }); b.append(c); b.dataset.p = p.id; b.setAttribute('aria-label', p.name); b.setAttribute('aria-pressed', p === S.pose); b.onclick = () => { choosePose(p); b.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }); }; bar.append(b); });
  document.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => setMode(b.dataset.mode));
  const ratio = $('ratio'); if (!LIVE.includes(S.ratio)) S.ratio = '3:4'; ratio.textContent = S.ratio; ratio.onclick = () => { S.ratio = LIVE[(LIVE.indexOf(S.ratio) + 1) % LIVE.length]; ratio.textContent = S.ratio; pref.set('ratio', S.ratio); S.target = null; S.settled = 0; if (S.lock) release(); if (S.src) { S.view = fullView(); layout(); setView(fullView(), false); } };
  const au = $('selfie'); au.setAttribute('aria-pressed', S.auto); au.onclick = () => { S.auto = !S.auto; S.last = null; au.setAttribute('aria-pressed', S.auto); pref.set('auto', S.auto); };
  $('flip').onclick = () => { S.front = !S.front; S.lens = null; start(); };
  $('torch').onclick = e => { const b = e.currentTarget, on = b.getAttribute('aria-pressed') !== 'true'; S.stream?.getVideoTracks()[0].applyConstraints({ advanced: [{ torch: on }] }).then(() => b.setAttribute('aria-pressed', on)).catch(() => { b.hidden = true; }); };
  $('shutter').onclick = () => capture(false); $('drop').onclick = release; $('ncRetry').onclick = () => start();
  document.addEventListener('visibilitychange', () => { if (!document.hidden && S.on && !S.still && S.stream && S.stream.getVideoTracks()[0]?.readyState === 'ended') start(); else if (!document.hidden && S.on && !S.still) $('video').play().catch(() => { }); });
}
