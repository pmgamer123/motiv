// Motivsuche: sieht erst das ganze Bild an, umrahmt alles, was ein Motiv sein kann, schaut dann einzeln genau hin und nimmt das Beste.
// Alle Ausschnitte haben das Format des Suchers, Angaben in Anteilen 0..1.
import { look, survey, same, group, title, aim, words as vocabulary, GOOD } from './auge.js';
import { detail, iou, mainSubject, propose, rate } from './compose.js';

const at = (cx, cy, s) => ({ x: Math.min(1 - s, Math.max(0, cx - s / 2)), y: Math.min(1 - s, Math.max(0, cy - s / 2)), w: s, h: s });
// Anteil von a, der in b liegt
export const share = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)) / (a.w * a.h);
const both = (a, b) => { const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y); return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y, s: Math.max(a.s, b.s) * .96 }; };
const ALSO = { Laster: 'Lastwagen', Schaf: 'Schafe', Schirm: 'Regenschirm', Stoppschild: 'Verkehrsschild', Pflanze: 'Zimmerpflanze' }; // so heißen sie im Wortschatz
const AIR = .84; // so viel vom Foto füllt das Motiv, der Rest ist Luft drumherum
// Wie weit wäre nach dem Heranzoomen herangezoomt (z)? Landschaft wirkt bei 1x bis 2x, Dinge und Menschen bis 3x. Ganz weit wirkt alles klein.
const size = (z, r) => { const [a, b] = r < 2 ? [.95, 1.9] : [1.1, 3]; return z < a ? Math.max(0, 1 - Math.log2(a / z) * .8) : z > b ? Math.max(0, 1 - Math.log2(z / b)) : 1; };

// Sucht im Hintergrund und wird mit jedem Blick besser. best() gibt jederzeit das Beste, was bis dahin da ist.
// view: Canvas mit dem Sucherbild. getScene: liefert { Ao, faces, objects, sal, horizon }. tap: angetippter Punkt. zoom: jetziger Zoom
export function search(view, getScene, { tap, alive = () => true, min = .24, zoom = 1 } = {}) {
  const seen = [], h = { n: 0, done: false, best }, whole = { x: 0, y: 0, w: 1, h: 1 }; let scene = null, map = null, things = [], folk = [];
  // Ganzes Motiv mit etwas Luft. Füllt es das Bild schon fast, bleibt das Bild, wie es ist.
  const frame = b => { const s = Math.max(b.w, b.h) / AIR; return s > .94 ? { ...whole } : at(b.x + b.w / 2, b.y + b.h / 2, Math.max(min, s)); };
  const run = async (crop, box = null, bonus = 0) => {
    if (!alive() || seen.some(c => iou(c.crop, crop) > .86)) return; const c = { crop, s: crop.w, box, q: box?.s || 0, bonus }; seen.push(c);
    try { c.j = await look(view, view.width, view.height, crop); c.comp = rate(crop, scene); h.n++; } catch (e) { seen.splice(seen.indexOf(c), 1); throw e; }
  };
  // Immer zwei unterwegs: während das Auge rechnet, wird der nächste Ausschnitt schon vorbereitet
  const all = async L => { const q = [...L], go = async () => { while (q.length) await run(...q.shift()); }; await Promise.all([go(), go()]); };
  const big = b => b.w * b.h, cuts = crop => folk.some(b => { const p = share(b, crop); return p > .1 && p < .85; }); // schneidet der Ausschnitt jemanden an?
  // Ein Tier ist fast immer das Motiv, auch im Waschbecken. Nur Menschen gehen vor, wenn sie größer zu sehen sind.
  const pet = crop => things.reduce((a, o) => o.score > .6 && vocabulary()[o.k]?.r === 5 && share(o.box, crop) > .7 && !folk.some(b => big(b) > big(o.box) * 2) ? Math.max(a, o.score) : a, 0);
  function ranked() {
    const L = seen.filter(c => c.j), st = scene.st, least = Math.min(.28, detail(st, whole) * .7);
    for (const c of L) {
      const r = c.j.word.r, far = Math.hypot(c.crop.x + c.s / 2 - .5, c.crop.y + c.s / 2 - .5), land = r < 2;
      // Liegt ein umrahmtes Ding nur halb im Ausschnitt, ist er schlecht gewählt
      const cut = c.box && !land ? 0 : scene.objects.reduce((a, o) => { const p = share(o.box, c.crop); return Math.max(a, p > .15 && p < .85 ? o.score * Math.min(1, o.box.w * o.box.h / .05) : 0); }, 0);
      c.total = c.j.score * .5 + (land ? 0 : c.q * .34) + Math.min(1, group(c.j.all, c.j.index).p / .6) * .14 + c.comp * .12 + size(zoom / c.s, r) * .1 + c.bonus - far * .1 - c.j.dull * .25 * (1 - pet(c.crop)) + pet(c.crop) * .1
        + (land ? .16 : c.box ? Math.min(.06, c.box.w * c.box.h * .4) : 0) // große Dinge vor kleinen, ohne Rahmen nur Landschaft und Himmel
        - cut * .12 - (land ? 0 : Math.max(0, least - detail(st, c.crop)) * .8) - (c.s === 1 && !c.box && !land ? .1 : 0);
    }
    return L.sort((a, b) => b.total - a.total);
  }
  // Was der Dinge-Finder im Ausschnitt sicher sieht, stützt den Namen: Sagt er „Katze“, ist es eher die Katze als der Fuchs.
  const backed = (P, crop) => { for (const o of things) if (o.k >= 0 && share(o.box, crop) > .7) { const m = group(P, o.k).p, kin = P.map((_, i) => group.of(i) === group.of(o.k)); for (let i = 0; i < P.length; i++) if (kin[i]) P[i] = Math.min(.97, P[i] * (1 + 2.5 * o.score)); if (m < .05) P[o.k] += o.score * .12; } return P; };
  // avoid: Merkmale von Ausschnitten, die nicht noch mal drankommen sollen
  function best(avoid = []) {
    const list = ranked(), fresh = list.filter(c => !avoid.some(f => same(c.j.f, f) > .88)), sure = c => group(c.j.all, c.j.index).p; let top = fresh[0] || list[0]; if (!top) return null;
    // Weiß ich beim Besten nicht, was es ist, und gleich dahinter liegt etwas Eindeutiges, nehme ich das
    if (top.j.word.r > 1 && sure(top) < .25) top = fresh.find(c => c.box && sure(c) > .5 && c.total > top.total - .1 && c.j.dull < .3) || top;
    // Ist das, was den Namen gibt, auf dem Ausschnitt nur winzig zu sehen, geht es näher heran. Gibt es mehrere davon, bleiben alle drauf.
    if (top.j.word.r > 4 && top.j.word.r !== 10) {
      const A = big(top.crop), mass = c => group(c.j.all, top.j.index).p, near = fresh.filter(c => c !== top && c.box && big(c.box) < A * .05 && !cuts(c.crop) && !folk.some(b => big(b) > big(c.box) * 2) && share(c.box, top.crop) > .9 && mass(c) > Math.max(.6, mass(top)));
      if (near.length && near.every(c => share(c.box, near[0].box) > .3 || share(near[0].box, c.box) > .3)) { const c = near[0], s = Math.max(c.s, .34); top = { ...c, s, crop: at(c.crop.x + c.s / 2, c.crop.y + c.s / 2, s) }; }
    }
    const calm = 1 - pet(top.crop), ok = top.j.score >= (map.j.dull * calm > .6 ? GOOD + .14 : GOOD) && top.j.dull * calm < .5;
    // Beim Namen mitreden dürfen auch Ausschnitte, die dasselbe zeigen. Ein einzelner verguckt sich eher.
    const W = vocabulary(), around = list.filter(d => d.j !== top.j && (share(top.crop, d.crop) > .7 && share(d.crop, top.crop) > .4)); let b = top.j.index, bv = 0, j = top.j;
    const P = j.all.slice(0, W.length); if (around.length) for (let i = 0; i < P.length; i++) P[i] = (P[i] + .7 * around.reduce((a, d) => a + d.j.all[i], 0) / around.length) / 1.7; backed(P, top.crop);
    W.forEach((w, i) => { if (w.g !== 'x' && P[i] > bv) { bv = P[i]; b = i; } });
    // Espresso, Cappuccino und Tasse nehmen sich gegenseitig die Punkte weg. Zusammen schlagen sie den Tee, also zählt erst der Oberbegriff, dann das Wort.
    if (bv < .6) { let gp = group(P, b).p * 1.15; const lone = bv; W.forEach((w, i) => { if (w.g !== 'x' && P[i] > lone * .4 && group.of(i) !== group.of(b)) { const p = group(P, i).p; if (p > gp) { gp = p; b = i; } } }); W.forEach((w, i) => { if (group.of(i) === group.of(b) && P[i] > P[b]) b = i; }); }
    let g = group(P, b); // Tee oder Kaffee? Das sieht oft gleich aus. Im Zweifel ist es die Tasse.
    if (W[b].n === 'Tee') { const k = group(P, W.findIndex(w => w.n === 'Kaffee')), c = W.findIndex(w => w.n === 'Tasse'); if (k.p > P[b] * .9) g = k; else if (k.p > P[b] * .5) g = { i: c, p: k.p + P[b] }; }
    j = { ...j, dull: j.dull * calm, index: g.i, word: W[g.i], p: Math.min(1, g.p), also: j.also && j.also.r !== W[g.i].r ? j.also : null }; return { ...top, j, full: { j: map.j }, list, ok, old: !fresh.length };
  }
  h.end = (async () => {
    const first = survey(view, view.width, view.height); scene = getScene(); // das Auge rechnet schon, während die Detektoren laufen
    // things: was der Dinge-Finder sicher erkennt. Beim Essen sieht das Auge genauer hin, da zählt er nicht.
    const { faces = [], objects = [], Ao, sal } = scene, f = sal?.area?.focus; things = objects.filter(o => !o.person && !o.dull && o.score > .5).map(o => ({ ...o, k: vocabulary().findIndex(w => w.r !== 6 && w.n === (ALSO[o.label] || o.label)) })); folk = [...objects.filter(o => o.person && o.score > .5), ...faces].map(o => o.box); map = await first; h.n++;
    const B = [...map.boxes]; for (const o of objects) if (!o.dull && !B.some(b => iou(b, o.box) > .4)) B.push({ ...o.box, s: o.score * .7 });
    scene = { ...scene, objects: B.map(b => ({ box: b, score: b.s, person: false })) };
    // Menschen bekommen einen Porträt-Ausschnitt, der zu Kopf und Körper passt
    const sub = mainSubject({ faces, objects: objects.filter(o => o.person && o.score > .45) }), P = sub && propose({ As: Ao, subject: sub, others: [], ...sal, horizon: scene.horizon }, { Ao });
    const people = P ? P.ideas.slice(0, 2).map((i, k) => [i.crop, { ...sub.box, s: .62 - k * .08 }, .05]) : [];
    // Was groß, mittig und sicher ist, zuerst
    const order = b => b.s * (.5 + .5 * Math.min(1, b.w * b.h / .12)) * (1 - .4 * Math.hypot(b.x + b.w / 2 - .5, b.y + b.h / 2 - .5)); B.sort((a, b) => order(b) - order(a));
    if (tap) {
      const hit = B.filter(b => tap.x > b.x && tap.x < b.x + b.w && tap.y > b.y && tap.y < b.y + b.h && b.w * b.h < .8);
      await all([...hit.slice(0, 3).map(b => [frame(b), { ...b, s: b.s + .3 }]), ...[.5, .32, .72].map(s => [at(tap.x, tap.y, s), null, hit.length ? 0 : .1])]); return;
    }
    const small = B.slice(5).filter(b => things.some(o => o.box.w === b.w && o.box.h === b.h)).slice(0, 2), pick = [...B.slice(0, 5), ...small], scenic = map.j.word.r < 2 || map.j.all.reduce((a, p, i) => a + (vocabulary()[i]?.r < 2 ? p : 0), 0) > .3, weak = !pick.length || pick[0].s < .4;
    await all([...people.slice(0, 1), ...pick.slice(0, 3).map(b => [frame(b), b]), ...people.slice(1), ...pick.slice(3).map(b => [frame(b), b])]);
    if (scenic || weak) { // Landschaft und Himmel haben keinen Rahmen, da zählt der schönste Ausschnitt
      const grid = [at(.5, .48, .76), at(.5, .36, .74), at(.5, .64, .74), at(.34, .5, .66), at(.66, .5, .66), ...(f ? [at(f.x, f.y, .5), at(f.x, f.y, .7)] : []), ...(weak ? [.3, .7].flatMap(y => [.3, .7].map(x => at(x, y, .52))) : [])].map(r => ({ r, v: rate(r, scene) })).sort((a, b) => b.v - a.v);
      await all([[{ ...whole }], ...grid.slice(0, weak ? 7 : 4).map(g => [g.r])]);
    }
    // Gehört der Nachbar dazu? Zwei Zebras, ein Strauß aus mehreren Blumen: lieber alle aufs Bild
    const top = ranked()[0]; if (top?.box) { const near = seen.filter(c => c !== top && c.box && c.j && same(c.j.f, top.j.f) > .8 && share(c.box, top.box) < .7).slice(0, 2); if (near.length) { const u = near.reduce((a, c) => both(a, c.box), top.box); await run(frame(u), u, .03); } }
    else if (top && top.s < 1 && !scenic) { const x = top.crop.x + top.s / 2, y = top.crop.y + top.s / 2; await all([[at(x, y, Math.max(min, top.s * .75))], [at(x, y, Math.min(.9, top.s * 1.3))]]); }
  })().catch(e => console.warn('Suche', e)).then(() => { h.done = true; return scene && seen.length ? best() : null; });
  return h;
}

export const BEST = 'Bester Ausschnitt'; // wenn sich nichts Bestimmtes erkennen lässt
const DESK = /^(Computer|Laptop|Tastatur|Schreibtisch|Büro|Handy)$/, shown = (j, re = /^(Fernseher|Bildschirm)$/) => vocabulary().reduce((a, v, i) => a + (re.test(v.n) ? j.all[i] || 0 : 0), 0);
const APE = /^(Affe|Gorilla)$/;
export function words(j, scene, crop, whole) { // whole: was im ganzen Bild zu sehen ist
  const face = scene?.faces?.some(f => iou(f.box, crop) > .08), person = !face && scene?.objects?.some(o => o.person && o.score > .45 && iou(o.box, crop) > .2), r = j.word.r, human = r === 4;
  // Der Gesichtsfinder verwechselt manchmal Katzen mit Menschen. Sieht die Bild-KI sicher etwas anderes und keinen Menschen, gilt das.
  const people = j.all.reduce((a, p, i) => a + (vocabulary()[i]?.r === 4 ? p : 0), 0), other = !APE.test(j.word.n) && j.p > .35 && (people < .03 || (r === 5 && j.p > .6));
  if (!face && !person && (j.dull > .5 || j.p < (r > 3 ? .27 : .2))) { // Viele kleine Möglichkeiten, aber alle aus einer Rubrik? Dann heißt es wenigstens so.
    const sum = f => j.all.reduce((a, p, i) => a + (f(vocabulary()[i]?.r) ? p : 0), 0), kind = j.dull > .4 ? null : sum(r => r < 2) > .34 ? ['Die Landschaft', 'die Landschaft'] : sum(r => r === 5) > .7 ? ['Das Tier', 'das Tier'] : sum(r => r === 6) > .5 ? ['Das Essen', 'das Essen'] : sum(r => r === 2) > .5 ? ['Die Pflanze', 'die Pflanze'] : null;
    if (kind) return { name: kind[0], hint: `Fokussiere auf ${kind[1]}.` };
    return { name: BEST, hint: 'Hier ist wenig los. Das ist der beste Ausschnitt.' };
  }
  const w = (face || person) && !human && !other ? face ? { g: 'n', n: 'Gesicht', r: 4 } : { g: 'f', n: 'Person', r: 4 } : j.word;
  // Gesicht oder Mensch nur auf einem Bildschirm? Die Bild-KI sieht das am Rand des Motivs und im ganzen Bild.
  // Steht jemand vor dem Fernseher, ragt er darüber hinaus.
  const tv = scene?.objects?.find(o => o.label === 'Bildschirm' && o.score > .4), front = tv && [...(scene.faces || []), ...scene.objects.filter(o => o.person && o.score > .45)].some(o => iou(o.box, crop) > .08 && share(o.box, tv.box) < .6);
  const on = (face || person || human) && !other && !front && whole && shown(whole) > .09 && shown(j) > .025 && shown(whole) + shown(j) > .15 && shown(j, DESK) < .06 ? shown(j, /^Fernseher$/) > shown(j, /^Bildschirm$/) ? ' im Fernseher' : ' auf dem Bildschirm' : '';
  const extra = j.also && j.also.r !== w.r ? ` ${title(j.also)} ${j.also.g === 'p' ? 'dürfen' : 'darf'} mit drauf.` : '';
  return { name: title(w) + on, hint: `Fokussiere auf ${aim(w)}.${extra}` };
}
