// Kompositions-Logik: bewertet mögliche Ausschnitte und schlägt den besten vor.
// Alle Koordinaten sind auf das volle Kamerabild normiert (0..1). As = Breite/Höhe des Kamerabilds.

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (v, a, b) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// Größter Ausschnitt mit Seitenverhältnis Ao, mal Faktor s
export function cropSize(As, Ao, s) {
  return Ao > As ? { w: s, h: s * As / Ao } : { w: s * Ao / As, h: s };
}
export function clampCrop(c) {
  const w = Math.min(1, c.w), h = Math.min(1, c.h);
  return { x: clamp(c.x, 0, 1 - w), y: clamp(c.y, 0, 1 - h), w, h };
}
export function iou(a, b) {
  const x = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x));
  const y = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
  const i = x * y; return i / (a.w * a.h + b.w * b.h - i || 1);
}
export function union(boxes) {
  const x = Math.min(...boxes.map(b => b.x)), y = Math.min(...boxes.map(b => b.y));
  return { x, y, w: Math.max(...boxes.map(b => b.x + b.w)) - x, h: Math.max(...boxes.map(b => b.y + b.h)) - y };
}

// Aus erkannten Gesichtern, Personen und Dingen das Hauptmotiv bilden
export function mainSubject({ faces = [], objects = [], area = null, pick = null }) {
  const people = objects.filter(o => o.person);
  const things = objects.filter(o => !o.person && !o.dull); // Tisch, Stuhl und Co. sind Umgebung
  if (pick) return pick;
  if (faces.length || people.length) {
    const big = Math.max(...faces.map(f => f.box.h), 0);
    const fs = faces.filter(f => f.box.h > big * 0.55);
    const bigP = Math.max(...people.map(p => p.box.h), 0);
    const ps = people.filter(p => p.box.h > bigP * 0.6);
    const count = Math.max(fs.length, ps.length);
    const face = fs.length ? union(fs.map(f => f.box)) : null;
    const near = ps.filter(p => !face || iou(p.box, face) > 0 || count > 1);
    const body = near.length ? union([...near.map(p => p.box), ...(face ? [face] : [])]) : null;
    const headH = fs.length ? fs.reduce((s, f) => s + f.box.h, 0) / fs.length : bigP * 0.15;
    const head = face || { x: body.x + body.w * 0.25, y: body.y, w: body.w * 0.5, h: headH };
    const focus = fs.length
      ? { x: fs.reduce((s, f) => s + f.eye.x, 0) / fs.length, y: fs.reduce((s, f) => s + f.eye.y, 0) / fs.length }
      : { x: body.x + body.w / 2, y: body.y + headH * 0.5 };
    return {
      kind: 'person', count, label: count > 2 ? 'Gruppe' : count === 2 ? 'Zu zweit' : fs.length ? 'Gesicht' : 'Person',
      box: body || face, head, headH, focus, yaw: count === 1 && fs[0] ? fs[0].yaw : 0,
    };
  }
  if (things.length) {
    const t = things.map(o => ({ o, v: o.score * Math.sqrt(o.box.w * o.box.h) * (1 - 0.5 * Math.hypot(o.box.x + o.box.w / 2 - .5, o.box.y + o.box.h / 2 - .5)) }))
      .sort((a, b) => b.v - a.v)[0].o;
    return { kind: 'thing', count: 1, label: t.label, box: t.box, focus: { x: t.box.x + t.box.w / 2, y: t.box.y + t.box.h / 2 }, yaw: 0 };
  }
  if (area) return { kind: 'area', count: 1, label: area.label || 'Motiv', box: area.box, focus: area.focus, yaw: 0 };
  return null;
}

// Wie viel Bildinteresse liegt in Rechteck r? (sal: normierte Karte sw×sh, Summe 1)
function salIn(sal, sw, sh, r) {
  const x0 = clamp(Math.floor(r.x * sw), 0, sw), x1 = clamp(Math.ceil((r.x + r.w) * sw), 0, sw);
  const y0 = clamp(Math.floor(r.y * sh), 0, sh), y1 = clamp(Math.ceil((r.y + r.h) * sh), 0, sh);
  let s = 0;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) s += sal[y * sw + x];
  return s;
}

const SHOTS = {
  person: [
    { id: 'nah', name: 'Ganz nah', by: 'head', ratio: 0.46, ay: [0.42], note: 'Nur das Gesicht, der Rest fällt weg.' },
    { id: 'portraet', name: 'Porträt', by: 'head', ratio: 0.27, ay: [0.36, 0.40], note: 'Nah am Gesicht, Augen auf der oberen Drittellinie.' },
    { id: 'halb', name: 'Halbfigur', by: 'head', ratio: 0.16, ay: [0.30, 0.34], note: 'Kopf bis Hüfte, etwas Luft über dem Haar.' },
    { id: 'ganz', name: 'Ganze Figur', by: 'box', ratio: 0.74, ay: [0.53], note: 'Von Kopf bis Fuß, nichts abgeschnitten.' },
    { id: 'weit', name: 'Weite', by: 'box', ratio: 0.42, ay: [0.60, 0.56], note: 'Mensch klein, Ort groß.' },
  ],
  thing: [
    { id: 'detail', name: 'Detail', by: 'box', ratio: 0.82, ay: [0.5], note: 'Ganz nah ran, Hintergrund weg.' },
    { id: 'motiv', name: 'Motiv', by: 'box', ratio: 0.55, ay: [0.5, 0.58, 0.62], note: 'Klar im Bild, mit Luft drumherum.' },
    { id: 'weit', name: 'Weite', by: 'box', ratio: 0.32, ay: [0.62, 0.5], note: 'Klein im Raum, der Ort erzählt mit.' },
  ],
  area: [
    { id: 'motiv', name: 'Motiv', by: 'scale', ratio: 0.72, ay: [0.38, 0.5, 0.62], note: 'Der stärkste Teil der Szene.' },
    { id: 'weit', name: 'Weite', by: 'scale', ratio: 1, ay: [0.5], note: 'Alles drauf, Linien auf den Dritteln.' },
    { id: 'detail', name: 'Detail', by: 'scale', ratio: 0.5, ay: [0.5, 0.38], note: 'Ein Stück herausgelöst.' },
  ],
};

export const MIN_SCALE = 0.3; // stärker wird digital nicht gezoomt

// scene: {As, subject, others:[box], sal, sw, sh, horizon}
// opt:   {Ao, last, only}
export function propose(scene, opt) {
  const { As, subject: S, others = [], sal, sw, sh, horizon } = scene, { Ao, last } = opt;
  if (!S) return null;
  const out = [];
  const person = S.kind === 'person';
  // Größe des Motivs relativ zur Ausschnittgröße bei s = 1
  const full = cropSize(As, Ao, 1);
  for (const T of SHOTS[S.kind]) {
    // Ganzkörper nur, wenn die Person wirklich ganz im Kamerabild steht
    if (person && T.by === 'box' && S.head && (S.box.y + S.box.h > 0.97 || S.box.y < 0.01 || S.box.h < S.headH * 4)) continue;
    if (T.by === 'head' && S.count > 1 && T.id === 'portraet' && S.head.w / S.headH > 3.2) continue;
    const need = T.by === 'head'
      ? Math.max(S.headH / full.h / T.ratio, S.count > 1 ? S.head.w / full.w / 0.66 : 0)
      : T.by === 'box' ? Math.max(S.box.h / full.h, S.box.w / full.w) / T.ratio : T.ratio;
    const s = clamp(need, MIN_SCALE, 1);
    const size = cropSize(As, Ao, s);
    const fx = S.focus.x, fy = T.by === 'head' ? S.focus.y : S.box.y + S.box.h / 2;
    const axs = S.count > 1 || T.id === 'portraet' || T.id === 'nah' ? [0.5, 0.42, 0.58] : T.id === 'detail' ? [0.5] : [1 / 3, 0.5, 2 / 3];
    for (const ax of axs) for (const ay of T.ay) {
      const want = { x: fx - ax * size.w, y: fy - ay * size.h, ...size };
      const crop = clampCrop(want);
      const off = { x: (want.x - crop.x) / size.w, y: (want.y - crop.y) / size.h };
      const p = {};
      // 1 Platzierung: wie nah liegt der Blickpunkt am gewünschten Punkt
      p.place = 1 - clamp(Math.hypot(off.x, off.y) / 0.4, 0, 1);
      // 2 Größe: passt das Motiv ohne Gewalt
      p.size = Math.exp(-((Math.log(need / s) / 0.45) ** 2));
      // 3 nichts angeschnitten
      const cut = b => { const ix = Math.max(0, Math.min(b.x + b.w, crop.x + crop.w) - Math.max(b.x, crop.x)), iy = Math.max(0, Math.min(b.y + b.h, crop.y + crop.h) - Math.max(b.y, crop.y)); return ix * iy / (b.w * b.h || 1); };
      const own = T.by === 'head' ? cut(S.head) : cut(S.box);
      const rest = others.map(cut).filter(v => v > 0.05 && v < 0.9).length;
      p.whole = own * Math.max(0.3, 1 - 0.25 * rest);
      // 4 Ruhe am Rand, Interesse in der Mitte
      if (sal) {
        const m = 0.1, inner = { x: crop.x + crop.w * m, y: crop.y + crop.h * m, w: crop.w * (1 - 2 * m), h: crop.h * (1 - 2 * m) };
        const a = salIn(sal, sw, sh, crop), b = salIn(sal, sw, sh, inner);
        p.calm = a ? clamp(b / a * 1.25 - 0.1, 0, 1) : 0.5;
        p.rich = clamp(a / (crop.w * crop.h) / 2, 0, 1);
      } else p.calm = p.rich = 0.6;
      // 5 Blickraum: Platz in Blickrichtung
      p.room = Math.abs(S.yaw) < 0.18 ? (T.id === 'weit' ? (ax === 0.5 ? 0.55 : 1) : ax === 0.5 ? 1 : 0.8) : (S.yaw > 0) === (ax < 0.5) && ax !== 0.5 ? 1 : 0.45;
      // 6 Horizont auf ein Drittel
      if (horizon && horizon.conf > 0.35) {
        const hy = (horizon.y - crop.y) / crop.h;
        p.level = hy > 0.02 && hy < 0.98 ? 1 - clamp(Math.min(Math.abs(hy - 1 / 3), Math.abs(hy - 2 / 3)) / 0.25, 0, 1) : 0.6;
      } else p.level = 0.6;
      // 7 Auflösung
      p.res = smooth(s, 0.2, 0.55);
      let v = p.place * .24 + p.size * .18 + p.whole * .2 + p.calm * .1 + p.rich * .06 + p.room * .08 + p.level * .06 + p.res * .08;
      if (person && T.id === 'halb') v += 0.02;
      if (person && S.count > 1 && T.id === 'ganz') v += 0.02;
      if (T.id === 'weit') v -= S.kind === 'area' ? 0 : 0.05;
      if (T.id === 'detail') v -= 0.03;
      if (T.id === 'nah') v -= 0.07;
      const stick = last ? 0.08 * iou(last, crop) : 0; // nicht ständig hin- und herspringen
      out.push({ crop, score: clamp(v, 0, 1), rank: v + stick, parts: p, shot: T, off, need, s, ax, ay });
    }
  }
  out.sort((a, b) => b.rank - a.rank);
  if (!out.length) return null;
  const best = out[0];
  // Bis zu drei deutlich verschiedene Bildideen
  const ideas = [];
  const byScore = [...out].sort((a, b) => b.score - a.score);
  for (const limit of [0.72, 0.9]) for (const c of byScore) {
    if (ideas.length === 3) break;
    if (ideas.length && (c.need > 1.3 || c.need < MIN_SCALE * 0.7)) continue;
    if (ideas.some(i => i.shot.id === c.shot.id || iou(i.crop, c.crop) > limit)) continue;
    ideas.push(c);
  }
  return { ...best, subject: S, ideas };
}

// Bildaufbau eines beliebigen Ausschnitts, 0 bis 1: Ruhe am Rand, Blickfang auf Drittel oder Mitte, Horizont, keine halben Köpfe
export function rate(c, { faces = [], objects = [], sal: S, horizon, st }) {
  let v = .6;
  if (S?.sal) {
    const { sal, sw, sh } = S, m = .09, all = salIn(sal, sw, sh, c), inn = salIn(sal, sw, sh, { x: c.x + c.w * m, y: c.y + c.h * m, w: c.w * (1 - 2 * m), h: c.h * (1 - 2 * m) });
    const calm = all ? clamp((inn / all - .55) / .4, 0, 1) : .5, rich = clamp(all / (c.w * c.h) / 1.6, 0, 1); let x = 0, y = 0, w = 0;
    for (let j = Math.floor(c.y * sh); j < (c.y + c.h) * sh; j++) for (let i = Math.floor(c.x * sw); i < (c.x + c.w) * sw; i++) { const q = (sal[j * sw + i] || 0) ** 2; x += q * (i + .5) / sw; y += q * (j + .5) / sh; w += q; }
    const fx = w ? (x / w - c.x) / c.w : .5, fy = w ? (y / w - c.y) / c.h : .5, near = (a, L) => Math.min(...L.map(t => Math.abs(a - t)));
    v = .35 * calm + .3 * rich + .35 * (1 - clamp(Math.hypot(near(fx, [1 / 3, .5, 2 / 3]), near(fy, [1 / 3, .5, 2 / 3])) / .2, 0, 1));
  }
  if (horizon?.conf > .35) { const h = (horizon.y - c.y) / c.h; if (h > .04 && h < .96) v = v * .7 + .3 * (1 - clamp(near3(h) / .2, 0, 1)); }
  for (const b of [...faces.map(f => [f.box, .7]), ...objects.filter(o => !o.dull).map(o => [o.box, .55 * Math.min(1, o.box.w * o.box.h / .04) * clamp(((o.score ?? 1) - .35) / .3, 0, 1)])]) {
    const [q, k] = b, ix = Math.max(0, Math.min(q.x + q.w, c.x + c.w) - Math.max(q.x, c.x)), iy = Math.max(0, Math.min(q.y + q.h, c.y + c.h) - Math.max(q.y, c.y)), part = ix * iy / (q.w * q.h || 1);
    if (part > .04 && part < .92) v -= k * Math.min(1, 1.6 * (1 - part));
  }
  if (st) v -= Math.max(0, .5 - detail(st, c)) * .9; // fast nur leerer Himmel oder leere Wand
  return clamp(v, 0, 1);
}
// Anteil der Fläche, auf der überhaupt etwas zu sehen ist. Mit .08 zählen nur harte Kanten, also Häuser, aber keine Wolken
export function detail(st, c, min = .035) {
  const { g, w, h } = st, e = (st.edge ??= {})[min] ??= g.map((v, i) => (i + 1) % w && i + w < g.length ? +(Math.abs(v - g[i + 1]) + Math.abs(v - g[i + w]) > min) : 0); let n = 0, k = 0;
  for (let y = Math.floor(c.y * h); y < (c.y + c.h) * h; y++) for (let x = Math.floor(c.x * w); x < (c.x + c.w) * w; x++) { n++; k += e[y * w + x] || 0; } return n ? k / n : 0;
}
const near3 = h => Math.min(Math.abs(h - 1 / 3), Math.abs(h - 2 / 3));
