// Pose als Umriss im Sucher. Sie steht erst in der Mitte und rutscht auf die Person, sobald ein Gesicht zu sehen ist.
import { byId, drawPose, size, into, onto } from './posen.js';
import { feder, move } from './bewegung.js';
import { $, limit } from './ui.js';

const now = () => performance.now(); let pose = null, box = null, F = [], seen = 0, run = false, last = 0, P = {}, ink = null;
// Ohne Gesicht: ganze Figur im freien Teil des Suchers, bei Porträts groß von der Hüfte aufwärts
function rest() { const b = size(pose), r = { x: box.W * .08, y: box.top + 54, w: box.W * .84, h: box.low - box.top - 128 }, at = into(pose, r); if (pose.group !== 1) return at; const k = at.k * 1.75; return { k, x: box.W / 2 - (b.x + b.w / 2) * k, y: r.y - b.y * k }; }
function goal() {
  const at = F.length && now() - seen < 1600 && onto(pose, F); if (!at) return rest();
  const low = box.H / 165 * .3, top = box.H / 165 * 3.6; return at.k > low && at.k < top ? at : rest(); // winzige oder riesige Gesichter: lieber die Mitte
}
function sketch(k) { // Umriss in der Größe k zeichnen, mit Rand für den Schatten
  const c = $('pose'), d = Math.min(2, devicePixelRatio || 1), b = size(pose), e = 6, q = Math.min(1, 1500 / (Math.max(b.w, b.h) * k * d)); ink = { k, b, e };
  c.width = Math.ceil((b.w * k + 2 * e) * d * q); c.height = Math.ceil((b.h * k + 2 * e) * d * q); c.style.width = b.w * k + 2 * e + 'px'; c.style.height = b.h * k + 2 * e + 'px';
  drawPose(c.getContext('2d'), pose, { k: k * d * q, x: (e - b.x * k) * d * q, y: (e - b.y * k) * d * q }, { line: 2 * d * q, fill: .1 });
}
function paint(t) {
  if (!pose || !box) { run = false; return; } const to = goal(), dt = limit((t - last) / 1000, 0, .05); last = t; let calm = true;
  for (const i of ['x', 'y', 'k']) { const s = P[i] ??= { x: to[i], v: 0 }; feder(s, to[i], 7, dt); if (Math.abs(s.x - to[i]) > (i === 'k' ? .004 : .3)) calm = false; }
  const k = P.k.x, r = ink ? k / ink.k : 0; if (r < .7 || r > 1.4 || (calm && Math.abs(r - 1) > .1)) sketch(k); const s = k / ink.k;
  $('pose').style.transform = `translate(${(P.x.x + (ink.b.x * ink.k - ink.e) * s).toFixed(2)}px,${(P.y.x + (ink.b.y * ink.k - ink.e) * s).toFixed(2)}px) scale(${s.toFixed(4)})`;
  if (calm && !F.length) { run = false; return; } requestAnimationFrame(paint);
}
const go = () => { if (!run && pose && box) { run = true; last = now(); requestAnimationFrame(paint); } };
export const active = () => pose;
export function show(id) { const c = $('pose'), was = pose; pose = id ? byId(id) : null; ink = null; if (!pose) { F = []; P = {}; c.hidden = true; return null; } c.hidden = false; if (!was) P = {}; move(c, [{ opacity: 0 }, {}], 420); go(); return pose; }
// Größe des Suchers in Punkten, top und low: Grenzen des freien Teils
export function fit(W, H, top, low) { box = { W, H, top, low }; P = {}; ink = null; go(); }
// Gesichter im Sucher in Punkten
export function aim(L) { if (!pose) return; if (L.length >= pose.bodies.length) { F = [...L].sort((a, b) => b.h - a.h); seen = now(); } else if (now() - seen > 1600) F = []; go(); }
