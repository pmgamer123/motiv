// Motivsuche: schlägt Ausschnitte vor, lässt das Auge urteilen und nimmt den besten.
// Alle Ausschnitte haben das Format des Suchers, Angaben in Anteilen 0..1.
import { look, same, title, aim, words as vocabulary, GOOD } from './auge.js';
import { detail, iou, mainSubject, propose, rate } from './compose.js';

const at = (cx, cy, s) => ({ x: Math.min(1 - s, Math.max(0, cx - s / 2)), y: Math.min(1 - s, Math.max(0, cy - s / 2)), w: s, h: s });
// Anteil von a, der in b liegt
export const share = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)) / (a.w * a.h);
// Wie weit wäre nach dem Heranzoomen herangezoomt (z)? Landschaft wirkt bei 1x bis 2x, Dinge und Menschen bis 3x. Ganz weit wirkt alles klein.
const size = (z, r) => { const [a, b] = r < 2 ? [.95, 1.9] : [1.1, 3]; return z < a ? Math.max(0, 1 - Math.log2(a / z) * .8) : z > b ? Math.max(0, 1 - Math.log2(z / b)) : 1; };

// Sucht im Hintergrund und wird mit jedem Blick besser. best() gibt jederzeit das Beste, was bis dahin da ist.
// view: Canvas mit dem Sucherbild. getScene: liefert { Ao, faces, objects, sal, horizon }. tap: angetippter Punkt. zoom: jetziger Zoom
export function search(view, getScene, { tap, alive = () => true, min = .28, zoom = 1 } = {}) {
  const seen = [], h = { n: 0, done: false, best }; let scene = null;
  const run = async (r, bonus = 0) => {
    if (!alive() || seen.some(c => iou(c.crop, r) > .86)) return; const c = { crop: r, s: r.w, bonus }; seen.push(c);
    try { c.j = await look(view, view.width, view.height, r); c.comp = rate(r, scene); h.n++; } catch (e) { seen.splice(seen.indexOf(c), 1); throw e; }
  };
  // Immer zwei unterwegs: während das Auge rechnet, wird der nächste Ausschnitt schon vorbereitet
  const all = async L => { const q = [...L], go = async () => { while (q.length) await run(...q.shift()); }; await Promise.all([go(), go()]); };
  function ranked() {
    const L = seen.filter(c => c.j);
    // Liegt dasselbe Motiv auch deutlich außerhalb, ist es angeschnitten
    const spill = c => { let v = 0; if (c.s > .9 || c.bonus > .04 || c.j.word.r < 2) return 0; for (const d of L) if (d.s < .9 && share(d.crop, c.crop) < .26) v = Math.max(v, d.j.all[c.j.index]); return v; };
    // Was in vielen Ausschnitten auftaucht, ist wahrscheinlich das eigentliche Motiv
    const votes = c => L.reduce((a, d) => a + d.j.all[c.j.index], 0) / L.length;
    // Ein Haus, das nur als Rand in den Himmel ragt, ist keins. Himmel, Meer und Landschaft dürfen leer sein. Gemessen an der ganzen Szene, sonst fiele im Dunkeln alles durch.
    const st = scene.st, all = at(.5, .5, 1), least = Math.min(.28, detail(st, all) * .7), hard = detail(st, all, .08) || 1;
    const empty = c => c.j.word.r < 2 ? 0 : Math.max(0, least - detail(st, c.crop)) * 1.2 + (c.j.word.r === 3 ? Math.max(0, 1 - detail(st, c.crop, .08) / hard) * .45 : 0);
    // Das ganze Bild nur ungern, es soll ja herangezoomt werden. Ausnahme: Ein Ding füllt es schon aus
    const whole = c => c.s < 1 ? 0 : c.j.score < GOOD ? .16 : c.j.word.r < 4 ? .13 : .04 * Math.max(0, 1 - votes(c) * 1.5);
    // Füllt ein Ding, Tier oder Mensch die Szene, lieber mehr davon zeigen als etwas abzuschneiden
    const fill = c => c.j.word.r < 4 ? 0 : votes(c) ** 2 * c.s * .3;
    for (const c of L) c.total = c.j.score * .66 + c.comp * .2 + size(zoom / c.s, c.j.word.r) * .12 + c.bonus + votes(c) * .2 - spill(c) * .2 - empty(c)
      + (c.j.word.r < 2 ? 0 : .06) - whole(c) + fill(c); // lieber die Palme als der ganze Strand, lieber heranzoomen als alles nehmen
    return L.sort((a, b) => b.total - a.total);
  }
  // avoid: Merkmale von Ausschnitten, die nicht noch mal drankommen sollen
  function best(avoid = []) {
    const list = ranked(), full = list.find(c => c.s === 1), fresh = list.filter(c => !avoid.some(f => same(c.j.f, f) > .88)), top = fresh[0] || list[0]; if (!top) return null;
    const ok = top.j.score >= (full?.j.dull > .6 ? GOOD + .14 : GOOD) && top.j.dull < .5;
    // Beim Namen mitreden dürfen auch Ausschnitte, die dasselbe zeigen. Ein einzelner verguckt sich eher.
    const W = vocabulary(), around = list.filter(d => d !== top && (share(top.crop, d.crop) > .6 || share(d.crop, top.crop) > .8)); let b = top.j.index, bv = 0, j = top.j;
    W.forEach((w, i) => { if (w.g === 'x') return; const v = j.all[i] + (around.length ? 1.6 * around.reduce((a, d) => a + d.j.all[i], 0) / around.length : 0); if (v > bv) { bv = v; b = i; } });
    if (b !== j.index) j = { ...j, index: b, word: W[b], p: j.all[b], also: j.also === W[b] ? null : j.also };
    return { ...top, j, full, list, ok, old: !fresh.length };
  }
  h.end = (async () => {
    const first = run(at(.5, .5, 1)); scene = getScene(); const { faces = [], objects = [], Ao, sal } = scene, f = sal?.area?.focus; // das Auge rechnet schon, während die Detektoren laufen
    const sub = mainSubject({ faces, objects }), sure = !sub ? 0 : sub.kind === 'person' ? 1 : Math.min(1, Math.max(0, ((objects.find(o => o.box === sub.box)?.score || 0) - .35) / .25)), P = sub && propose({ As: Ao, subject: sub, others: [], ...sal, horizon: scene.horizon }, { Ao });
    // Die Stelle mit den meisten festen Kanten: Häuser, Palmen, Boote. Kommt früh dran, damit es auch stimmt, wenn nur wenige Blicke drin sind.
    let solid = null, most = .02; if (!tap && scene.st) for (const y of [.3, .4, .5, .6, .7]) for (const x of [.3, .4, .5, .6, .7]) { const c = at(x, y, .56), v = detail(scene.st, c, .08) * (1 - .3 * Math.hypot(x - .5, y - .5)); if (v > most) { most = v; solid = c; } }
    const near = tap ? [.5, .34, .7].map(s => [at(tap.x, tap.y, s)]) : [...(P ? P.ideas.slice(0, 2).map(i => [i.crop, .08 * sure]) : []), ...(solid ? [[solid]] : []), ...(f ? [[at(f.x, f.y, .5)], [at(f.x, f.y, .7)]] : []), [at(.5, .48, .76)]];
    await Promise.all([first, all(near)]);
    if (!tap) { // Die vielversprechendsten Stellen zuerst, möglichst verschieden
      const grid = []; for (const y of [.25, .5, .75]) for (const x of [.25, .5, .75]) grid.push(at(x, y, .5)); if (zoom > .7) grid.push(at(.5, .4, .74), at(.5, .6, .74));
      const P = grid.map(r => ({ r, v: rate(r, scene) })).sort((a, b) => b.v - a.v), pick = []; for (const k of [.3, .6]) for (const { r } of P) if (pick.length < 6 && !pick.includes(r) && ![...pick, ...seen.filter(c => c.s < .9).map(c => c.crop)].some(q => iou(q, r) > k)) pick.push(r);
      await all(pick.map(r => [r]));
    }
    // Rund um die besten Treffer genauer hinsehen
    const top = []; for (const c of ranked()) if (top.length < 2 && c.s < 1 && !top.some(b => iou(b.crop, c.crop) > .4)) top.push(c);
    await all(top.flatMap((b, i) => { const x = b.crop.x + b.s / 2, y = b.crop.y + b.s / 2, k = b.s; return (i ? [[0, 0, .72]] : [[0, 0, .7], [-.14, 0, .8], [.14, 0, .8], [0, -.14, .8], [0, .14, .8], [0, 0, 1.3]]).map(([dx, dy, z]) => [at(x + dx * k, y + dy * k, Math.min(.85, Math.max(min, k * z)))]); }));
  })().catch(e => console.warn('Suche', e)).then(() => { h.done = true; return best(); });
  return h;
}

export const BEST = 'Bester Ausschnitt'; // wenn sich nichts Bestimmtes erkennen lässt
export function words(j, scene, crop) {
  const face = scene?.faces?.some(f => iou(f.box, crop) > .08), person = !face && scene?.objects?.some(o => o.person && iou(o.box, crop) > .2), human = j.word.r === 4;
  if (!face && !person && (j.dull > .5 || j.p < .12)) return { name: BEST, hint: 'Hier ist wenig los. Das ist der beste Ausschnitt.' };
  const w = (face || person) && !human ? face ? { g: 'n', n: 'Gesicht', r: 4 } : { g: 'f', n: 'Person', r: 4 } : j.word;
  const extra = j.also && j.also.r !== w.r ? ` ${title(j.also)} ${j.also.g === 'p' ? 'dürfen' : 'darf'} mit drauf.` : '';
  return { name: title(w), hint: `Fokussiere auf ${aim(w)}.${extra}` };
}
