// Posen-Bibliothek: Figuren aus Gelenkwinkeln, als Schablone im Sucher und zum Abgleich mit der echten Person.
// Winkel in Grad: 0 = hängt nach unten, 90 = nach rechts im Bild, -90 = nach links, 180 = nach oben. Optional [Winkel, Verkürzung].
// r/l = rechte/linke Seite im Bild. Arm: [Oberarm, Unterarm], Bein: [Oberschenkel, Unterschenkel].
const L = { neck: 10, torso: 46, sh: 14.5, hip: 8.5, ua: 27, la: 25, th: 41, sn: 41, head: 9.5 };
export const GROUPS = ['Stehend', 'Porträt', 'Sitzend', 'Bewegung', 'Zu zweit'];

const P = (id, name, group, tip, b, o = {}) => ({ id, name, group, tip, bodies: Array.isArray(b) ? b : [b], frame: 'ganz', ...o });
export const POSES = [
  P('locker', 'Ganz locker', 0, 'Gewicht auf ein Bein, Schultern fallen lassen.', { t: 3, h: -6, ar: [14, 6], al: [-12, -4], lr: [5, 2], ll: [-12, -6] }),
  P('tasche', 'Hand in der Tasche', 0, 'Nur den Daumen draußen lassen, Ellbogen weg vom Körper.', { t: -3, h: 6, ar: [34, [-32, .9]], al: [-10, -4], lr: [12, 5], ll: [-4, -1] }),
  P('huefte', 'Hand an der Hüfte', 0, 'Ellbogen nach hinten, Hüfte rausschieben.', { t: -4, h: 5, ar: [52, [-48, .9]], al: [-9, -5], lr: [9, -3], ll: [-7, -2] }),
  P('beide', 'Beide Hände an der Hüfte', 0, 'Breiter Stand, Brust raus, Kinn minimal runter.', { t: 0, h: 0, ar: [50, [-48, .9]], al: [-50, [48, .9]], lr: [13, 7], ll: [-13, -7] }),
  P('kreuz', 'Beine gekreuzt', 0, 'Ein Fuß vor den anderen, lange Linie machen.', { t: 2, h: -8, ar: [12, 4], al: [-38, [42, .9]], lr: [-7, -5], ll: [6, 3] }),
  P('arme', 'Arme verschränkt', 0, 'Hände locker, nicht festkrallen. Leicht zur Seite drehen.', { t: 2, h: 4, ar: [20, [-82, .85]], al: [-20, [78, .85]], lr: [9, 4], ll: [-8, -3] }),
  P('wand', 'An der Wand', 0, 'Schulter anlehnen, ein Fuß an die Wand.', { t: 9, h: -10, ar: [16, [-28, .9]], al: [-4, 8], lr: [[34, .75], [-36, .8]], ll: [-5, -2] }),
  P('haar', 'Hand im Haar', 0, 'Ellbogen nach außen, Finger locker durchs Haar.', { t: -3, h: 9, ar: [128, [-142, .75]], al: [-12, -4], lr: [8, 2], ll: [-8, -4] }),
  P('weitblick', 'Blick in die Weite', 0, 'Nicht in die Kamera schauen. Atmen.', { t: 1, h: 16, ar: [8, 3], al: [-8, -2], lr: [4, 1], ll: [-6, -2] }),

  P('kinn', 'Hand am Kinn', 1, 'Nur berühren, nicht abstützen. Schulter zur Kamera.', { t: -4, h: 8, ar: [26, [-150, .95]], al: [-24, [62, .85]], lr: [6, 2], ll: [-6, -2] }, { frame: 'halb' }),
  P('kragen', 'Griff an den Kragen', 1, 'Beide Hände hoch, Ellbogen nah am Körper.', { t: 0, h: -4, ar: [24, [-148, .78]], al: [-24, [148, .78]], lr: [6, 2], ll: [-6, -2] }, { frame: 'halb' }),
  P('schulter', 'Über die Schulter', 1, 'Körper wegdrehen, nur der Kopf kommt zurück.', { t: -5, h: 15, w: .62, ar: [10, 4], al: [-8, 2], lr: [5, 1], ll: [-5, 0] }, { frame: 'halb' }),
  P('kopf', 'Arme über dem Kopf', 1, 'Unterarme locker ablegen, Kinn leicht hoch.', { t: 2, h: -5, ar: [142, [-112, .8]], al: [-142, [112, .8]], lr: [7, 2], ll: [-7, -3] }, { frame: 'halb' }),

  P('stuhl', 'Auf der Stuhlkante', 2, 'Nach vorn lehnen, Unterarme auf die Knie.', { t: 0, h: 0, k: .86, ar: [20, [-22, .9]], al: [-20, [22, .9]], lr: [[38, .62], -6], ll: [[-38, .62], 6] }, { seat: 1 }),
  P('boden', 'Auf dem Boden', 2, 'Ein Knie hoch, Arm darüber legen.', { t: -14, h: 10, ar: [66, [84, .85]], al: [-34, -12], lr: [[132, .85], [22, 1]], ll: [[80, .95], [96, .9]] }, { seat: 1, low: 1 }),
  P('schneider', 'Schneidersitz', 2, 'Rücken lang, Hände locker auf die Knie.', { t: 0, h: 0, ar: [34, [44, .8]], al: [-34, [-44, .8]], lr: [[72, .9], [-82, .85]], ll: [[-72, .9], [82, .85]] }, { seat: 1, low: 1 }),
  P('treppe', 'Auf der Treppe', 2, 'Ein Bein lang, eins angewinkelt, Hände zusammen.', { t: 6, h: -8, ar: [16, [-42, .9]], al: [-30, [38, .85]], lr: [[58, .8], [14, 1]], ll: [[-34, .6], [8, .95]] }, { seat: 1 }),
  P('hocke', 'In der Hocke', 2, 'Tief runter, Ellbogen auf die Knie, Blick hoch.', { t: 3, h: -3, ar: [42, [-62, .8]], al: [-42, [62, .8]], lr: [[78, .78], [-22, .72]], ll: [[-78, .78], [22, .72]] }, { low: 1 }),

  P('gehen', 'Mitten im Schritt', 3, 'Wirklich gehen. Die Kamera wartet auf den Schritt.', { t: 3, h: 2, ar: [-24, -8], al: [24, 42], lr: [26, 8], ll: [-20, -42] }),
  P('lauf', 'Lauf los', 3, 'Große Schritte, Arme mitnehmen, lachen.', { t: 12, h: 4, ar: [-46, [34, .9]], al: [50, [132, .9]], lr: [62, -8], ll: [-26, -76] }),
  P('sprung', 'Sprung', 3, 'Arme hoch, Knie anziehen. Drei, zwei, eins.', { t: 0, h: 0, ar: [136, 152], al: [-136, -152], lr: [[48, .9], [-48, .85]], ll: [[-48, .9], [48, .85]] }),
  P('drehen', 'Dreh dich', 3, 'Einmal um dich selbst, Arme weit.', { t: -6, h: 12, ar: [98, 84], al: [-84, -98], lr: [16, 2], ll: [-8, -16] }),
  P('arme_hoch', 'Arme zum Himmel', 3, 'Strecken, auf die Zehen, Kopf in den Nacken.', { t: 2, h: -6, ar: [160, 172], al: [-158, -174], lr: [6, 2], ll: [-7, -3] }),

  P('arminarm', 'Arm in Arm', 4, 'Köpfe zusammen, kein Spalt zwischen euch.', [{ x: -17, t: 4, h: 12, ar: [38, [64, .9]], al: [-12, -4], lr: [3, 0], ll: [-9, -4] }, { x: 17, s: 1.05, t: -4, h: -12, al: [-36, [-60, .9]], ar: [34, [-36, .9]], lr: [9, 4], ll: [-3, 0] }]),
  P('hand', 'Hand in Hand', 4, 'Aufeinander zu schauen, leicht auseinander ziehen.', [{ x: -37, t: -4, h: 10, ar: [34, 46], al: [-10, -4], lr: [8, 4], ll: [-12, -6] }, { x: 37, s: 1.05, t: 4, h: -10, al: [-34, -46], ar: [10, 4], lr: [12, 6], ll: [-8, -4] }]),
  P('ruecken', 'Rücken an Rücken', 4, 'Anlehnen, Arme verschränken, einer lacht.', [{ x: -14, w: .7, t: 4, h: -4, ar: [14, [-76, .8]], al: [-22, [64, .8]], lr: [1, 0], ll: [-16, -5] }, { x: 14, s: 1.05, w: .7, t: -4, h: 4, ar: [22, [-64, .8]], al: [-14, [76, .8]], lr: [16, 5], ll: [-1, 0] }]),
  P('huckepack', 'Huckepack', 4, 'Springen, festhalten, lachen. Nicht posieren.', [{ x: 0, y: -30, t: 3, h: 12, ar: [20, [-30, .8]], al: [-20, [30, .8]], lr: [[66, .7], [30, .6]], ll: [[-66, .7], [-30, .6]] }, { x: 0, s: 1.05, t: 0, h: -4, ar: [30, [74, .5]], al: [-30, [-74, .5]], lr: [8, 3], ll: [-8, -3] }]),
];
export const byId = id => POSES.find(p => p.id === id);

const dir = (p, a, len) => { const [d, k] = Array.isArray(a) ? a : [a, 1], r = d * Math.PI / 180; return { x: p.x + Math.sin(r) * len * k, y: p.y + Math.cos(r) * len * k }; };
// Gelenkpunkte einer Figur; Ursprung = Hüftmitte
export function joints(b) {
  const w = b.w ?? 1, tl = L.torso * (b.k ?? 1), hip = { x: 0, y: 0 }, up = (b.t || 0) * Math.PI / 180;
  const neck = { x: Math.sin(up) * tl, y: -Math.cos(up) * tl };
  const sd = L.sh * w, tilt = up * .6, sr = { x: neck.x + Math.cos(tilt) * sd, y: neck.y + 3 + Math.sin(tilt) * sd }, sl = { x: neck.x - Math.cos(tilt) * sd, y: neck.y + 3 - Math.sin(tilt) * sd };
  const hr = { x: L.hip * w, y: 0 }, hl = { x: -L.hip * w, y: 0 }, ha = ((b.h || 0) + (b.t || 0)) * Math.PI / 180;
  const head = { x: neck.x + Math.sin(ha) * (L.neck + 7), y: neck.y - Math.cos(ha) * (L.neck + 7), a: ha };
  const er = dir(sr, b.ar[0], L.ua), el = dir(sl, b.al[0], L.ua), kr = dir(hr, b.lr[0], L.th), kl = dir(hl, b.ll[0], L.th);
  return { neck, head, sr, sl, hr, hl, er, el, wr: dir(er, b.ar[1], L.la), wl: dir(el, b.al[1], L.la), kr, kl, fr: dir(kr, b.lr[1], L.sn), fl: dir(kl, b.ll[1], L.sn), hip };
}
function place(pose, mirror) {
  const bs = pose.bodies.map(b => { const j = joints(b), s = b.s || 1, o = {}; for (const k in j) o[k] = { ...j[k], x: (j[k].x * s + (b.x || 0)) * (mirror ? -1 : 1), y: j[k].y * s + (b.y || 0), ...(k === 'head' ? { a: j[k].a * (mirror ? -1 : 1) } : {}) }; o.s = s; return o; });
  // gemeinsame Bodenlinie
  const foot = o => Math.max(o.fr.y, o.fl.y, o.hip.y + 6);
  const base = Math.max(...bs.map(foot));
  if (pose.id !== 'huckepack') for (const o of bs) { const d = base - foot(o); for (const k in o) if (o[k].y != null) o[k].y += d; }
  return bs;
}
function bounds(bs) { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const o of bs) for (const k in o) { if (o[k].x == null) continue; const r = k === 'head' ? 13 : 6; x0 = Math.min(x0, o[k].x - r); x1 = Math.max(x1, o[k].x + r); y0 = Math.min(y0, o[k].y - r); y1 = Math.max(y1, o[k].y + r); } return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }; }

// part: 0 = Körper, 1 = Arme (liegen vor dem Körper)
function body(c, j, g, part) {
  const s = j.s, seg = (a, b, w0, w1) => { // sich verjüngendes Glied
    const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l, A = (w0 / 2) * s + g, B = (w1 / 2) * s + g;
    c.beginPath(); c.moveTo(a.x + nx * A, a.y + ny * A); c.lineTo(b.x + nx * B, b.y + ny * B); c.lineTo(b.x - nx * B, b.y - ny * B); c.lineTo(a.x - nx * A, a.y - ny * A); c.fill();
    c.beginPath(); c.arc(a.x, a.y, A, 0, 7); c.fill(); c.beginPath(); c.arc(b.x, b.y, B, 0, 7); c.fill();
  };
  if (part) {
    seg(j.sr, j.er, 9, 7.5); seg(j.er, j.wr, 7.5, 5); seg(j.sl, j.el, 9, 7.5); seg(j.el, j.wl, 7.5, 5);
    for (const h of [j.wr, j.wl]) { c.beginPath(); c.arc(h.x, h.y, 3.6 * s + g, 0, 7); c.fill(); }
    return;
  }
  seg(j.hr, j.kr, 13, 10); seg(j.kr, j.fr, 9.5, 5.5); seg(j.hl, j.kl, 13, 10); seg(j.kl, j.fl, 9.5, 5.5);
  for (const [f, k] of [[j.fr, j.kr], [j.fl, j.kl]]) { const out = Math.sign(f.x - j.hip.x) || 1; c.beginPath(); c.ellipse(f.x + out * 3 * s, f.y + 2 * s, 6 * s + g, 3.2 * s + g, 0, 0, 7); c.fill(); void k; }
  // Rumpf mit Taille
  const m = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }), wr = m(j.sr, j.hr, .62), wl = m(j.sl, j.hl, .62), cx = (wr.x + wl.x) / 2;
  wr.x += (cx - wr.x) * .14; wl.x += (cx - wl.x) * .14;
  c.lineJoin = 'round'; c.lineWidth = 8 * s + 2 * g; c.beginPath(); c.moveTo(j.sl.x, j.sl.y); c.quadraticCurveTo(j.neck.x, j.neck.y - 5 * s, j.sr.x, j.sr.y); c.quadraticCurveTo(wr.x, wr.y, j.hr.x, j.hr.y); c.lineTo(j.hl.x, j.hl.y); c.quadraticCurveTo(wl.x, wl.y, j.sl.x, j.sl.y); c.closePath(); c.fill(); c.stroke();
  seg(j.neck, j.head, 8, 7);
  c.beginPath(); c.ellipse(j.head.x, j.head.y, 8.4 * s + g, 10.8 * s + g, j.head.a, 0, 7); c.fill();
}
const tmp = typeof document !== 'undefined' ? document.createElement('canvas') : null;
// Zeichnet die Pose in Rechteck r (Pixel). style: 'solid' | 'ghost'. Gibt Umrechnung zurück.
export function drawPose(ctx, pose, r, { color = '#1b1915', style = 'solid', mirror = false, line = 2, fit = null } = {}) {
  const bs = place(pose, mirror), b = bounds(bs);
  const k = fit ? fit.k : Math.min(r.w / b.w, r.h / b.h), ox = fit ? fit.x : r.x + (r.w - b.w * k) / 2 - b.x * k, oy = fit ? fit.y : r.y + (r.h - b.h * k) / 2 - b.y * k;
  const W = ctx.canvas.width, H = ctx.canvas.height;
  const t = style === 'solid' ? ctx : tmp.getContext('2d');
  if (t !== ctx) { tmp.width = W; tmp.height = H; }
  t.save(); t.setTransform(k, 0, 0, k, ox, oy); t.fillStyle = t.strokeStyle = color;
  const op = (o, j, g, part) => { t.globalCompositeOperation = o; body(t, j, g, part); };
  bs.forEach((j, i) => { for (const part of [0, 1]) {
    if (style === 'solid') { if (i || part) op('destination-out', j, 1.5, part); op('source-over', j, 0, part); }
    else { op('source-over', j, line / k, part); op('destination-out', j, 0, part); }
  } });
  t.restore();
  if (t !== ctx) { ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = line * 2.5; ctx.drawImage(tmp, 0, 0); ctx.restore(); }
  return { k, x: ox, y: oy, bodies: bs, bounds: b };
}

// Abgleich: lm = 33 MediaPipe-Punkte (normiert), ar = Breite/Höhe des Bilds
const LIMBS = [['sr', 'er', 'Arm', 1.2], ['er', 'wr', 'Arm', 1.2], ['sl', 'el', 'Arm', 1.2], ['el', 'wl', 'Arm', 1.2], ['hr', 'kr', 'Bein', .9], ['kr', 'fr', 'Bein', .7], ['hl', 'kl', 'Bein', .9], ['kl', 'fl', 'Bein', .7]];
const MAP = { r: { sr: 11, er: 13, wr: 15, hr: 23, kr: 25, fr: 27, sl: 12, el: 14, wl: 16, hl: 24, kl: 26, fl: 28 } };
MAP.l = Object.fromEntries(Object.entries(MAP.r).map(([k, v]) => [k, v % 2 ? v + 1 : v - 1]));
export function match(pose, lm, ar, mirror = false) {
  const j = place(pose, mirror)[0]; let best = null;
  for (const face of ['r', 'l']) { // zur Kamera gedreht oder abgewandt
    const M = MAP[face]; let sum = 0, W = 0, worst = null;
    for (const [a, b, limb, w] of LIMBS) {
      const p = lm[M[a]], q = lm[M[b]]; if ((p.visibility ?? 1) < .45 || (q.visibility ?? 1) < .45) continue;
      const ta = Math.atan2(j[b].x - j[a].x, j[b].y - j[a].y), la = Math.atan2((q.x - p.x) * ar, q.y - p.y);
      let d = Math.abs(ta - la); if (d > Math.PI) d = 2 * Math.PI - d;
      const sim = Math.max(0, 1 - Math.max(0, d - .16) / 1.1); sum += sim * w; W += w;
      if (!worst || (1 - sim) * w > worst.v) worst = { v: (1 - sim) * w, limb, side: M[a] % 2 ? 'Linker' : 'Rechter', up: j[b].y - j[a].y < 0 || Math.cos(ta) < Math.cos(la), out: Math.abs(j[b].x - j[a].x) > Math.abs(q.x - p.x) * ar };
    }
    if (W < 2.4) continue;
    const score = sum / W; if (!best || score > best.score) best = { score, worst };
  }
  if (!best) return { score: 0, hint: 'Ganzer Körper ins Bild.' };
  const w = best.worst;
  const hint = best.score > .86 ? 'Halten.' : w.limb === 'Arm' ? `${w.side} Arm ${w.up ? 'höher' : 'tiefer'}.` : `${w.side === 'Linker' ? 'Linkes' : 'Rechtes'} Bein ${w.out ? 'weiter raus' : 'mehr zur Mitte'}.`;
  return { score: best.score, hint };
}
// Schablone auf die erkannte Person legen (Schultern und Hüfte zur Deckung bringen)
export function fitTo(pose, lm, toPx, mirror) {
  const v = i => lm[i].visibility ?? 1; if (Math.min(v(11), v(12), v(23), v(24)) < .5) return null;
  const mid = (a, b) => toPx({ x: (lm[a].x + lm[b].x) / 2, y: (lm[a].y + lm[b].y) / 2 }), s = mid(11, 12), h = mid(23, 24);
  const j = place(pose, mirror)[0], jt = Math.hypot(j.neck.x - j.hip.x, j.neck.y - j.hip.y), k = Math.hypot(s.x - h.x, s.y - h.y) / jt;
  return { k, x: h.x - j.hip.x * k, y: h.y - j.hip.y * k };
}
