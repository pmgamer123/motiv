// Motivsuche: schlägt Ausschnitte vor, lässt das Auge urteilen und nimmt den besten.
// Alle Ausschnitte haben das Format des Suchers, Angaben in Anteilen 0..1.
import { look, same, title, aim, words as vocabulary, GOOD } from './auge.js';
import { iou, mainSubject, propose, rate } from './compose.js';

const at = (cx, cy, s) => ({ x: Math.min(1 - s, Math.max(0, cx - s / 2)), y: Math.min(1 - s, Math.max(0, cy - s / 2)), w: s, h: s });
// Anteil von a, der in b liegt
const share = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)) / (a.w * a.h);
// Wie weit wäre nach dem Heranzoomen herangezoomt (z)? Landschaft wirkt bei 1x bis 2x, Dinge und Menschen bis 3x. Ganz weit wirkt alles klein.
const size = (z, r) => { const [a, b] = r < 2 ? [.95, 1.9] : [1.1, 3]; return z < a ? Math.max(0, 1 - Math.log2(a / z) * .8) : z > b ? Math.max(0, 1 - Math.log2(z / b)) : 1; };

// view: Canvas mit dem Sucherbild. scene: { Ao, faces, objects, sal, horizon }. tap: angetippter Punkt. avoid: Merkmale schon gemachter Fotos. zoom: jetziger Zoom
export async function search(view, scene, { tap, alive = () => true, min = .28, avoid = [], zoom = 1 } = {}) {
  const seen = [], run = async (r, bonus = 0) => {
    if (!alive() || seen.some(c => iou(c.crop, r) > .86)) return;
    seen.push({ crop: r, j: await look(view, view.width, view.height, r), comp: rate(r, scene), s: r.w, bonus });
  };
  // Liegt dasselbe Motiv auch deutlich außerhalb, ist es angeschnitten
  const spill = c => { let v = 0; if (c.s > .9 || c.bonus || c.j.word.r < 2) return 0; for (const d of seen) if (d.s < .9 && share(d.crop, c.crop) < .26) v = Math.max(v, d.j.all[c.j.index]); return v; };
  // Was in vielen Ausschnitten auftaucht, ist wahrscheinlich das eigentliche Motiv
  const votes = c => seen.reduce((a, d) => a + d.j.all[c.j.index], 0) / seen.length;
  const ranked = () => { for (const c of seen) c.total = c.j.score * .66 + c.comp * .2 + size(zoom / c.s, c.j.word.r) * .12 + c.bonus + votes(c) * .2 - spill(c) * .2; return [...seen].sort((a, b) => b.total - a.total); };
  const near = [];
  const { faces = [], objects = [], Ao } = scene, sub = mainSubject({ faces, objects }), P = sub && propose({ As: Ao, subject: sub, others: [], ...scene.sal, horizon: scene.horizon }, { Ao });
  if (P) near.push(...P.ideas.map(i => i.crop));
  if (tap) for (const s of [.34, .5, .7]) near.push(at(tap.x, tap.y, s));
  await run({ x: 0, y: 0, w: 1, h: 1 });
  for (const c of near) await run(c, tap ? 0 : .08);
  if (!tap && zoom > .7) for (const c of [at(.5, .4, .74), at(.5, .6, .74)]) await run(c);
  if (!tap) for (const y of [.25, .5, .75]) for (const x of [.25, .5, .75]) await run(at(x, y, .5));
  // Rund um die besten Treffer genauer hinsehen
  const best = []; for (const c of ranked()) { if (best.length < 3 && c.s < 1 && !best.some(b => iou(b.crop, c.crop) > .4)) best.push(c); }
  for (const [i, b] of best.entries()) {
    const m = { x: b.crop.x + b.s / 2, y: b.crop.y + b.s / 2 }, k = b.s;
    for (const [dx, dy, z] of i ? [[0, 0, .72], [0, 0, 1.3]] : [[0, 0, .7], [-.14, 0, .8], [.14, 0, .8], [0, -.14, .8], [0, .14, .8], [0, 0, 1.3]]) await run(at(m.x + dx * k, m.y + dy * k, Math.min(.85, Math.max(min, k * z))));
  }
  const all = ranked(), full = seen.find(c => c.s === 1), list = all.filter(c => !avoid.some(f => same(c.j.f, f) > .88)), top = list[0]; if (!top) return all.length ? { ok: false, old: true, full, list: all } : null;
  const ok = c => c.j.score >= (full?.j.dull > .6 ? GOOD + .14 : GOOD) && c.j.dull < .5;
  // Beim Namen mitreden dürfen auch Ausschnitte, die dasselbe zeigen. Ein einzelner verguckt sich eher.
  const L = vocabulary(), around = seen.filter(d => d !== top && share(top.crop, d.crop) > .6 || share(d.crop, top.crop) > .8 && d !== top); let b = top.j.index, bv = 0;
  L.forEach((w, i) => { if (w.g === 'x') return; const v = top.j.all[i] + (around.length ? 1.6 * around.reduce((a, d) => a + d.j.all[i], 0) / around.length : 0); if (v > bv) { bv = v; b = i; } });
  if (b !== top.j.index) top.j = { ...top.j, index: b, word: L[b], p: top.j.all[b], also: top.j.also === L[b] ? null : top.j.also };
  return { ...top, full, list, ok: ok(top), old: !ok(top) && ok(all[0]) };
}

export function words(j, scene, crop) {
  const face = scene?.faces?.some(f => iou(f.box, crop) > .08), person = !face && scene?.objects?.some(o => o.person && iou(o.box, crop) > .2), human = j.word.r === 4;
  const w = (face || person) && !human ? face ? { g: 'n', n: 'Gesicht', r: 4 } : { g: 'f', n: 'Person', r: 4 } : j.word;
  const extra = j.also && j.also.r !== w.r ? ` ${title(j.also)} ${j.also.g === 'p' ? 'dürfen' : 'darf'} mit drauf.` : '';
  return { name: title(w), hint: `Fokussiere auf ${aim(w)}.${extra}` };
}
