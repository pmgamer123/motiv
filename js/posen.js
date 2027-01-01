// Posen: Umrisse im Sucher, in die sich jemand hineinstellt. Die Figuren entstehen aus Gelenkwinkeln.
// Winkel in Grad: 0 hängt nach unten, 90 zeigt nach rechts, -90 nach links, 180 nach oben. Dazu wahlweise [Winkel, Verkürzung].
// r und l: rechte und linke Seite im Bild. Arm: [Oberarm, Unterarm], Bein: [Oberschenkel, Unterschenkel].
const L = { neck: 10, torso: 46, sh: 14.5, hip: 7.6, ua: 27, la: 25, th: 41, sn: 41 };
export const GROUPS = ['Stehend', 'Porträt', 'Sitzend', 'Bewegung', 'Zu zweit'];
const P = (id, name, group, tip, b, o = {}) => ({ id, name, group, tip, bodies: Array.isArray(b) ? b : [b], ...o });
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

  P('kinn', 'Hand am Kinn', 1, 'Nur berühren, nicht abstützen. Schulter zur Kamera.', { t: -4, h: 8, ar: [[20, .62], [-145, 1.08]], al: [[-12, .8], [84, 1.05]], lr: [6, 2], ll: [-6, -2] }, { frame: 'halb' }),
  P('kragen', 'Griff an den Kragen', 1, 'Beide Hände hoch, Ellbogen nah am Körper.', { t: 0, h: -4, ar: [[30, .62], [-134, .88]], al: [[-30, .62], [134, .88]], lr: [6, 2], ll: [-6, -2] }, { frame: 'halb' }),
  P('schulter', 'Über die Schulter', 1, 'Körper wegdrehen, nur der Kopf kommt zurück.', { t: -5, h: 15, w: .62, ar: [10, 4], al: [-8, 2], lr: [5, 1], ll: [-5, 0] }, { frame: 'halb' }),
  P('kopf', 'Arme über dem Kopf', 1, 'Unterarme locker ablegen, Kinn leicht hoch.', { t: 2, h: -5, ar: [142, [-112, .8]], al: [-142, [112, .8]], lr: [7, 2], ll: [-7, -3] }, { frame: 'halb' }),

  P('stuhl', 'Auf der Stuhlkante', 2, 'Nach vorn lehnen, Unterarme auf die Knie.', { t: 0, h: 0, k: .86, ar: [20, [-22, .9]], al: [-20, [22, .9]], lr: [[38, .62], -6], ll: [[-38, .62], 6] }, { seat: 1 }),
  P('boden', 'Auf dem Boden', 2, 'Ein Knie hoch, Arm darüber legen.', { t: -14, h: 10, ar: [66, [84, .85]], al: [-34, -12], lr: [[132, .85], [22, 1]], ll: [[80, .95], [96, .9]] }, { seat: 1, low: 1 }),
  P('schneider', 'Schneidersitz', 2, 'Rücken lang, Hände locker auf die Knie.', { t: 0, h: 0, ar: [34, [44, .8]], al: [-34, [-44, .8]], lr: [[72, .9], [-82, .85]], ll: [[-72, .9], [82, .85]] }, { seat: 1, low: 1 }),
  P('treppe', 'Auf der Treppe', 2, 'Ein Bein lang, eins angewinkelt, Hände zusammen.', { t: 6, h: -8, ar: [16, [-42, .9]], al: [-30, [38, .85]], lr: [[58, .8], [14, 1]], ll: [[-34, .6], [8, .95]] }, { seat: 1 }),
  P('hocke', 'In der Hocke', 2, 'Tief runter, Ellbogen auf die Knie, Blick hoch.', { t: 3, h: -3, ar: [42, [-62, .8]], al: [-42, [62, .8]], lr: [[78, .78], [-22, .72]], ll: [[-78, .78], [22, .72]] }, { low: 1 }),

  P('gehen', 'Mitten im Schritt', 3, 'Wirklich gehen. Die Kamera wartet auf den Schritt.', { t: 3, h: 2, ar: [20, [-34, .9]], al: [-22, -6], lr: [26, 8], ll: [-20, -42] }),
  P('lauf', 'Lauf los', 3, 'Große Schritte, Arme mitnehmen, lachen.', { t: 12, h: 4, ar: [44, [128, .9]], al: [-54, [14, .85]], lr: [62, -8], ll: [-26, -76] }),
  P('sprung', 'Sprung', 3, 'Arme hoch, Knie anziehen. Drei, zwei, eins.', { t: 0, h: 0, ar: [136, 152], al: [-136, -152], lr: [[48, .9], [-48, .85]], ll: [[-48, .9], [48, .85]] }),
  P('drehen', 'Dreh dich', 3, 'Einmal um dich selbst, Arme weit.', { t: -6, h: 12, ar: [98, 84], al: [-84, -98], lr: [16, 2], ll: [-8, -16] }),
  P('arme_hoch', 'Arme zum Himmel', 3, 'Strecken, auf die Zehen, Kopf in den Nacken.', { t: 2, h: -6, ar: [160, 172], al: [-158, -174], lr: [6, 2], ll: [-7, -3] }),

  P('arminarm', 'Arm in Arm', 4, 'Köpfe zusammen, kein Spalt zwischen euch.', [{ x: -17, t: 4, h: 12, ar: [38, [64, .9]], al: [-12, -4], lr: [3, 0], ll: [-9, -4] }, { x: 17, s: 1.05, t: -4, h: -12, al: [-36, [-60, .9]], ar: [34, [-36, .9]], lr: [9, 4], ll: [-3, 0] }]),
  P('hand', 'Hand in Hand', 4, 'Aufeinander zu schauen, leicht auseinander ziehen.', [{ x: -42, t: -4, h: 10, ar: [34, 46], al: [-10, -4], lr: [8, 4], ll: [-12, -6] }, { x: 42, s: 1.05, t: 4, h: -10, al: [-34, -46], ar: [10, 4], lr: [12, 6], ll: [-8, -4] }]),
  P('ruecken', 'Rücken an Rücken', 4, 'Anlehnen, Arme verschränken, einer lacht.', [{ x: -14, w: .7, t: 4, h: -4, ar: [14, [-76, .8]], al: [-22, [64, .8]], lr: [1, 0], ll: [-16, -5] }, { x: 14, s: 1.05, w: .7, t: -4, h: 4, ar: [22, [-64, .8]], al: [-14, [76, .8]], lr: [16, 5], ll: [-1, 0] }]),
  P('hoch', 'Hände hoch', 4, 'Auf drei die Hände zusammen in die Luft.', [{ x: -32, t: -2, h: 8, ar: [142, [158, .9]], al: [-14, -6], lr: [6, 2], ll: [-10, -5] }, { x: 32, s: 1.04, t: 2, h: -8, al: [-142, [-158, .9]], ar: [14, 6], lr: [10, 5], ll: [-6, -2] }]),
];
export const byId = id => POSES.find(p => p.id === id);

const dir = (p, a, len) => { const [d, k] = Array.isArray(a) ? a : [a, 1], r = d * Math.PI / 180; return { x: p.x + Math.sin(r) * len * k, y: p.y + Math.cos(r) * len * k }; };
// Gelenkpunkte einer Figur, der Ursprung ist die Mitte der Hüfte
function joints(b) {
  const w = b.w ?? 1, tl = L.torso * (b.k ?? 1), hip = { x: 0, y: 0 }, up = (b.t || 0) * Math.PI / 180;
  const neck = { x: Math.sin(up) * tl, y: -Math.cos(up) * tl };
  const sd = L.sh * w, tilt = up * .6, sr = { x: neck.x + Math.cos(tilt) * sd, y: neck.y + 3 + Math.sin(tilt) * sd }, sl = { x: neck.x - Math.cos(tilt) * sd, y: neck.y + 3 - Math.sin(tilt) * sd };
  const hr = { x: L.hip * w, y: 0 }, hl = { x: -L.hip * w, y: 0 }, ha = ((b.h || 0) + (b.t || 0)) * Math.PI / 180;
  const head = { x: neck.x + Math.sin(ha) * (L.neck + 7), y: neck.y - Math.cos(ha) * (L.neck + 7), a: ha };
  const er = dir(sr, b.ar[0], L.ua), el = dir(sl, b.al[0], L.ua), kr = dir(hr, b.lr[0], L.th), kl = dir(hl, b.ll[0], L.th);
  return { neck, head, sr, sl, hr, hl, er, el, wr: dir(er, b.ar[1], L.la), wl: dir(el, b.al[1], L.la), kr, kl, fr: dir(kr, b.lr[1], L.sn), fl: dir(kl, b.ll[1], L.sn), hip };
}
function place(pose, mirror = false) {
  const bs = pose.bodies.map(b => { const j = joints(b), s = b.s || 1, o = {}; for (const k in j) o[k] = { ...j[k], x: (j[k].x * s + (b.x || 0)) * (mirror ? -1 : 1), y: j[k].y * s + (b.y || 0), ...(k === 'head' ? { a: j[k].a * (mirror ? -1 : 1) } : {}) }; o.s = s; return o; });
  // gemeinsame Bodenlinie
  const foot = o => Math.max(o.fr.y, o.fl.y, o.hip.y + 6);
  const base = Math.max(...bs.map(foot));
  for (const o of bs) { const d = base - foot(o); for (const k in o) if (o[k].y != null) o[k].y += d; }
  return bs;
}
function bounds(bs) { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const o of bs) for (const k in o) { if (o[k].x == null) continue; const r = k === 'head' ? 13 : 6; x0 = Math.min(x0, o[k].x - r); x1 = Math.max(x1, o[k].x + r); y0 = Math.min(y0, o[k].y - r); y1 = Math.max(y1, o[k].y + r); } return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }; }


// Ein Glied: a und b sind die Gelenke, w die halben Breiten oben, in der Mitte und unten
function limb(c, a, b, [w0, wm, w1], s, g) {
  const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l, A = w0 * s + g, B = w1 * s + g, q = 2 * (wm * s + g) - (A + B) / 2, mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
  c.beginPath(); c.moveTo(a.x + nx * A, a.y + ny * A); c.quadraticCurveTo(mx + nx * q, my + ny * q, b.x + nx * B, b.y + ny * B); c.lineTo(b.x - nx * B, b.y - ny * B); c.quadraticCurveTo(mx - nx * q, my - ny * q, a.x - nx * A, a.y - ny * A); c.fill();
  for (const [p, r] of [[a, A], [b, B]]) { c.beginPath(); c.arc(p.x, p.y, r, 0, 7); c.fill(); }
}
const egg = (c, x, y, rx, ry, a) => { c.beginPath(); c.ellipse(x, y, rx, ry, a, 0, 7); c.fill(); };
const arm = (c, j, g, [o, e, w]) => { const s = j.s; limb(c, o, e, [4.8, 4.9, 3.7], s, g); limb(c, e, w, [3.8, 4, 2.5], s, g); const a = Math.atan2(w.y - e.y, w.x - e.x); egg(c, w.x + Math.cos(a) * 3.6 * s, w.y + Math.sin(a) * 3.6 * s, 5.4 * s + g, 3.1 * s + g, a); };
const leg = (c, j, g, [h, k, f]) => { const s = j.s; limb(c, h, k, [8.2, 7.6, 5], s, g); limb(c, k, f, [5, 5.3, 2.9], s, g); const out = Math.sign(f.x - j.hip.x) || 1, a = Math.atan2(f.y - k.y, f.x - k.x) - Math.PI / 2, side = Math.abs(a) > .9; egg(c, f.x + (side ? Math.cos(a) * 2 : out * 2.4) * s, f.y + 2.6 * s, 5.6 * s + g, 3 * s + g, side ? a : out * .18); };
// Rumpf: Schultern fallen zum Hals hin an, die Taille ist schmaler als Brust und Hüfte
function torso(c, j, g) {
  const s = j.s, on = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }), wr = on(j.sr, j.hr, .58), wl = on(j.sl, j.hl, .58), cx = (wr.x + wl.x) / 2; wr.x += (cx - wr.x) * .2; wl.x += (cx - wl.x) * .2; const hx = on(j.neck, j.head, .2), q = o => { const m = on(o, j.neck, .62); return [m.x, m.y - 2.4 * s]; };
  c.lineJoin = 'round'; c.lineWidth = 8.4 * s + 2 * g; c.beginPath(); c.moveTo(j.sl.x, j.sl.y); c.quadraticCurveTo(...q(j.sl), hx.x, hx.y); c.quadraticCurveTo(...q(j.sr), j.sr.x, j.sr.y); c.quadraticCurveTo(wr.x, wr.y, j.hr.x, j.hr.y); c.lineTo(j.hl.x, j.hl.y); c.quadraticCurveTo(wl.x, wl.y, j.sl.x, j.sl.y); c.closePath(); c.fill(); c.stroke();
  limb(c, j.neck, j.head, [4.6, 3.7, 3.7], s, g); egg(c, j.head.x, j.head.y, 7.9 * s + g, 10.6 * s + g, j.head.a);
}
const ink = (c, o) => { c.globalCompositeOperation = o; }, ON = 'source-over', OFF = 'destination-out';
const sheet = () => document.createElement('canvas').getContext('2d'), A = sheet(), B = sheet();
// Zeichnet die Figuren mit Größe k, die Hüftmitte der Gruppe liegt bei x, y. line: Umriss dieser Breite, sonst gefüllt. fill: dazu ein Hauch Füllung
export function drawPose(ctx, pose, at, { color = '#fff', line = 0, fill = 0 } = {}) {
  const g = (line || 2) / at.k; for (const c of [A, B]) { c.canvas.width = ctx.canvas.width; c.canvas.height = ctx.canvas.height; c.setTransform(at.k, 0, 0, at.k, at.x, at.y); c.fillStyle = c.strokeStyle = color; }
  for (const j of place(pose)) {
    const arms = [[j.sr, j.er, j.wr], [j.sl, j.el, j.wl]], legs = [[j.hl, j.kl, j.fl], [j.hr, j.kr, j.fr]], all = (c, g) => { legs.forEach(l => leg(c, j, g, l)); torso(c, j, g); arms.forEach(a => arm(c, j, g, a)); };
    // Linien der Glieder, die vor dem Körper liegen. An Schulter und Hüfte gehen sie in ihn über.
    ink(B, ON); B.save(); B.resetTransform(); B.clearRect(0, 0, B.canvas.width, B.canvas.height); B.restore();
    const part = (f, l, r) => { ink(B, OFF); f(B, j, 0, l); const C = sheet(); C.canvas.width = B.canvas.width; C.canvas.height = B.canvas.height; C.setTransform(B.getTransform()); C.fillStyle = C.strokeStyle = color; f(C, j, g, l); ink(C, OFF); f(C, j, 0, l); egg(C, l[0].x, l[0].y, r * j.s, r * j.s, 0); ink(B, ON); B.save(); B.resetTransform(); B.drawImage(C.canvas, 0, 0); B.restore(); };
    part(leg, legs[1], 21); for (const a of arms) part(arm, a, 9.5);
    ink(A, OFF); all(A, g); ink(A, ON); all(A, line ? g : 0); if (line) { ink(A, OFF); all(A, 0); }
    ink(A, line ? ON : OFF); A.save(); A.resetTransform(); A.drawImage(B.canvas, 0, 0); A.restore();
  }
  if (fill) { const a = ctx.globalAlpha, rest = document.createElement('canvas'); rest.width = ctx.canvas.width; rest.height = ctx.canvas.height; rest.getContext('2d').drawImage(A.canvas, 0, 0); ctx.globalAlpha = a * fill; drawPose(ctx, pose, at, { color }); ctx.globalAlpha = a; ctx.drawImage(rest, 0, 0); return; }
  ctx.drawImage(A.canvas, 0, 0);
}
export const size = pose => bounds(place(pose));
export const into = (pose, r) => { const b = size(pose), k = Math.min(r.w / b.w, r.h / b.h); return { k, x: r.x + (r.w - b.w * k) / 2 - b.x * k, y: r.y + (r.h - b.h * k) / 2 - b.y * k }; };
// Figur so legen, dass ihre Köpfe auf den Gesichtern liegen. F: Gesichter in Punkten { x, y, w, h }, größtes zuerst
export function onto(pose, F) {
  const H = place(pose).map(o => o.head), n = H.length; if (F.length < n) return null; const A = F.slice(0, n).sort((a, b) => a.x - b.x), mid = (L, f) => L.reduce((s, v) => s + f(v), 0) / n, k = mid(A, f => f.h) / 21.2; return { k, x: mid(A, f => f.x + f.w / 2) - mid(H, h => h.x) * k, y: mid(A, f => f.y + f.h / 2) - mid(H, h => h.y) * k };
}
