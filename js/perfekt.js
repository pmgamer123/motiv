// Macht das Foto fertig: Helligkeit, Lichter, Schatten, Kontrast, Farbe und Schärfe, abgestimmt auf das Motiv.
// Ergebnis sind Werte für dieselben Regler wie beim Bearbeiten, darum lässt sich alles später ändern oder zurücknehmen.
const cap = (v, a, b) => Math.min(b, Math.max(a, v)), lum = (r, g, b) => r * .2627 + g * .678 + b * .0593, two = v => Math.round(v * 100) / 100 || 0;
export const KEYS = ['exp', 'con', 'hi', 'lo', 'warm', 'tint', 'sat', 'sharp', 'pop'], NONE = Object.fromEntries(KEYS.map(k => [k, 0]));
// Hier macht das besondere Licht das Bild aus, es soll nicht weggerechnet werden
const MOOD = /untergang|aufgang|abend|nacht|feuer|kerze|polarlicht|mond|stern|neon|lichter|laterne|konzert|weihnacht/i;

// Weicher Fleck ums Motiv: 1 auf dem Motiv, 0 im Hintergrund. Gleiche Form wie in film.js
const spot = (u, v, s) => { const a = Math.abs(u - s.x - s.w / 2) / (s.w / 2), b = Math.abs(v - s.y - s.h / 2) / (s.h / 2), q = cap(((a ** 2.6 + b ** 2.6) ** (1 / 2.6) - .6) / 1.3, 0, 1); return 1 - q * q * (3 - 2 * q); };
// Ausschnitt b, gemessen in a, und zurück
export const inside = (a, b) => ({ x: (b.x - a.x) / a.w, y: (b.y - a.y) / a.h, w: b.w / a.w, h: b.h / a.h }), outside = (a, b) => ({ x: a.x + b.x * a.w, y: a.y + b.y * a.h, w: b.w * a.w, h: b.h * a.h });

// Dieselbe Rechnung wie in film.js auf der Grafikkarte, nur für wenige Punkte
function develop(P, k, n, M) {
  const e = 2 ** (k.exp * 1.6), w = k.warm * .6, t = k.tint * .8, mr = e * (1 + w * .42), mg = e * (1 + w * .05 - t * .16), mb = e * (1 - w * .42 + t * .06), co = k.con * .8, ck = co > 0 ? 1 + co * 1.25 : 1 + co * .6, cs = Math.max(co, 0) * .35, Y = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const z = M && k.pop ? 2 ** (k.pop * (M[i] * .8 - .36)) : 1, r = P[i * 3] * mr * z, g = P[i * 3 + 1] * mg * z, b = P[i * 3 + 2] * mb * z; let l = lum(r, g, b); const q = cap((l - .55) / 1.05, 0, 1), m = q * q * (3 - 2 * q) * .85; l = l + (1 - Math.exp(-l * 1.35) - l) * m; let y = Math.max(l, 0) ** (1 / 2.2);
    const a = cap((y - .45) / .55, 0, 1), s = cap(y / .55, 0, 1); y += k.hi * .34 * a * a * (3 - 2 * a) * (k.hi > 0 ? 1 - y * .6 : 1) + k.lo * .34 * (1 - s * s * (3 - 2 * s)) * (k.lo > 0 ? y * 1.9 + .12 : .9);
    y = (cap(y, 0, 1.2) - .46) * ck + .46; Y[i] = cap(y + (y * y * (3 - 2 * y) - y) * cs, 0, 1);
  }
  return Y;
}
// d: Bildpunkte (RGBA) des fertigen Ausschnitts, w und h höchstens rund 100. r und name: was die Bild-KI erkannt hat. faces: Kästen in Anteilen 0..1
export function perfect(d, w, h, { r = -1, name = '', faces = [], own = false, done = false, sub = null } = {}) { // sub: wo das Motiv im Ausschnitt liegt. done: Nachtfoto aus mehreren Bildern
  const n = w * h, P = new Float32Array(n * 3), W = new Float32Array(n), y0 = new Float32Array(n), Q = sub && new Float32Array(n); let sw = 0, dark = 0, bright = 0, chroma = 0, cn = 0, gr = 0, gb = 0, gw = 0;
  for (let j = 0, i = 0; j < h; j++) for (let x = 0; x < w; x++, i++) {
    const R = d[i * 4] / 255, G = d[i * 4 + 1] / 255, B = d[i * 4 + 2] / 255, y = lum(R, G, B), hi = Math.max(R, G, B), lo = Math.min(R, G, B), c = hi ? (hi - lo) / hi : 0, u = (x + .5) / w, v = (j + .5) / h;
    P[i * 3] = R ** 2.2; P[i * 3 + 1] = G ** 2.2; P[i * 3 + 2] = B ** 2.2; y0[i] = y; if (y < .1) dark++; if (y > .8) bright++;
    // Gemessen wird am Motiv. Ohne gefundenes Motiv zählt die Mitte, Gesichter zählen doppelt.
    if (sub) Q[i] = spot(u, v, sub); sw += W[i] = (sub ? .1 + 1.2 * Q[i] : .25 + Math.exp(-((u - .5) ** 2 + (v - .5) ** 2) / .09)) + (faces.some(f => u > f.x && u < f.x + f.w && v > f.y && v < f.y + f.h) ? 1.2 : 0);
    if (hi > .1) { chroma += c; cn++; }
    // Farbstich nur dort messen, wo es ungefähr grau ist. Himmel, Wasser und Grün sind von Natur aus farbig.
    if (hi > .12 && hi < .97 && c < .5 && !(B > R * 1.12 && B >= G) && !(G > R * 1.04 && G > B * 1.04)) { const q = (1 - c / .5) * (.3 + y); gr += Math.log(R / G + 1e-4) * q; gb += Math.log(B / G + 1e-4) * q; gw += q; }
  }
  const mean = Y => { let s = 0; for (let i = 0; i < n; i++) s += Y[i] * W[i]; return s / sw; }, at = (Y, q) => { const S = Float32Array.from(Y).sort(); return q.map(v => S[Math.floor(v * (S.length - 1))]); };
  const mood = MOOD.test(name), m = mean(y0), night = dark / n > .45, snow = bright / n > .45, people = r === 4 || faces.length > 0, k = { ...NONE }, all = at(y0, [.985])[0], own2 = sub ? y0.filter((_, i) => Q[i] > .6) : [], top = own2.length > 12 ? all * .35 + at(own2, [.985])[0] * .65 : all;
  // Das Motiv hebt sich ab: etwas heller und klarer, das Drumherum tritt zurück
  const pop = !sub ? 0 : mood ? .2 : people ? .32 : night ? .3 : r === 3 ? .26 : .48; k.pop = pop;
  // Farbstich: Graues soll grau sein. Abendlicht und Lampenlicht behalten einen Teil ihrer Wärme.
  const sure = cap(gw / n / .12, 0, 1), part = (mood ? .1 : r === 6 ? .25 : night || people ? .32 : .55) * sure; if (gw) { const a = Math.exp((gr - gb) / gw * 2.2 * part), b = Math.exp((gr + gb) / gw * 1.1 * part); k.warm = cap((1 - a) / (1 + a) / .252, -.3, .16) + (people || r === 6 ? .03 : 0); k.tint = cap((b - 1) / .128 * -.5, -.14, .14); }
  // Helligkeit: Das Motiv in die Mitte holen. Dunkle Stimmung bleibt dunkel, Schnee bleibt hell. Gibt es schon helle Stellen, geht weniger.
  const aim = snow ? .64 : people ? .49 : .47, keep = mood ? .85 : night ? .45 : snow ? .5 : m < aim ? .18 : .85 - cap((m - .55) / .2, 0, 1) * .35, want = aim * (1 - keep) + m * keep, most = mood ? .4 : cap(1.15 - (top - .4) * (night ? .9 : 1.3), .35, 1);
  const low = -cap((y0.reduce((s, v) => s + v, 0) / n - .4) * 1.2, .1, .42); // abdunkeln nur, wenn das ganze Bild zu hell ist, nicht wegen weißer Dinge
  const tune = () => { if (own) return; for (let i = 0; i < 5; i++) k.exp = cap(k.exp + Math.log2((want / Math.max(.03, mean(develop(P, k, n, Q)))) ** 2.2) / 1.6 * .8, low, most); };
  // Gesichter sollen gut zu sehen sein, aber nie ausbleichen. Wird zu viel vom Motiv weiß, wieder etwas zurück.
  const skin = []; if (faces.length) for (let i = 0; i < n; i++) { const u = (i % w + .5) / w, v = (Math.floor(i / w) + .5) / h; if (faces.some(f => u > f.x + f.w * .15 && u < f.x + f.w * .85 && v > f.y + f.h * .25 && v < f.y + f.h * .9)) skin.push(i); }
  const face = () => { const Y = develop(P, k, n, Q); return skin.reduce((s, i) => s + Y[i], 0) / skin.length; };
  const burnt = Y => { let s = 0; for (let i = 0; i < n; i++) if (Y[i] > .95 && y0[i] < .95) s += W[i]; return s / sw; }, save = () => { if (!own) for (let i = 0; i < 8 && k.exp > .1 && burnt(develop(P, k, n, Q)) > .025; i++) k.exp -= .07; if (own || skin.length < 6) return; for (let i = 0; i < 14 && k.exp > -.3 && face() > .6; i++) k.exp -= .06; for (let i = 0; i < 5 && !mood && k.exp < most && face() < .36; i++) k.exp += .06; };
  tune(); save(); if (sub && !own) { k.pop = cap(pop + (want - mean(develop(P, k, n, Q))) * 2.4, pop, .85); if (k.pop > pop) save(); } // im Gegenlicht hilft nur, das Motiv allein aufzuhellen
  let [lo, q1, , , hi] = at(develop(P, k, n, Q), [.03, .2, .5, .8, .97]);
  // Ausgefressene Lichter zurückholen, zugelaufene Schatten öffnen
  if (hi > .9) k.hi = -cap((hi - .9) * 3.2, 0, .34); if (!mood && q1 < .26) k.lo = cap((.26 - q1) * (night ? 1 : 1.7), 0, done ? .2 : .38); else if (lo > .12) k.lo = -cap((lo - .12) * .9, 0, .2);
  // Kontrast nur, wo noch Platz ist: Sonst laufen die dunklen Stellen zu
  const Y = develop(P, k, n, Q); [lo, q1, , , hi] = at(Y, [.03, .2, .5, .8, .97]); let deep = 0; for (const y of Y) if (y < .13) deep++; const room = cap(1 - deep / n / .22, 0, 1);
  k.con = cap((.8 - (hi - lo)) * .55 + (people ? -.02 : r >= 0 && r < 4 ? .05 : .03), mood ? 0 : -.08, people ? .2 : .3); if (k.con > 0) k.con *= room;
  const c = cn ? chroma / cn : 0; k.sat = cap((.4 - c) * .4 + (r >= 0 && r < 4 || r === 6 ? .07 : .04), night ? -.1 : -.04, people ? .08 : .16) * (night ? .5 : 1); if (c < .05) k.sat = k.warm = k.tint = 0; // Schwarzweißes bleibt schwarzweiß
  tune(); save(); k.sharp = done ? 0 : night || m < .16 ? .06 : k.exp > .7 ? .12 : people ? .2 : .32; // Aufgehelltes rauscht, Schärfe würde das betonen
  for (const i of KEYS) k[i] = two(k[i]); return k;
}
// Zu einem Film passen nur Licht und Farbstich, Kontrast und Farbe bringt er selbst mit
export const blend = (k, film) => film === 'natur' ? k : { ...k, con: two(k.con * .4), sat: 0, warm: two(k.warm * .7), tint: two(k.tint * .7) };
// Ausschnitt v (Anteile) aus schon ausgelesenen Bildpunkten, für den Sucher
export function part(d, W, H, v, w = 48) { const h = Math.max(8, Math.min(96, Math.round(w * v.h * H / (v.w * W)))), o = new Uint8ClampedArray(w * h * 4); for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) { const q = (Math.min(H - 1, Math.floor((v.y + (y + .5) / h * v.h) * H)) * W + Math.min(W - 1, Math.floor((v.x + (x + .5) / w * v.w) * W))) * 4; o[i] = d[q]; o[i + 1] = d[q + 1]; o[i + 2] = d[q + 2]; } return [o, w, h]; }
// Kleine Kopie eines Ausschnitts auslesen
const C = document.createElement('canvas');
export function pixels(src, sw, sh, c, w = 72) { const h = Math.max(8, Math.min(128, Math.round(w * (c.h * sh) / (c.w * sw)))), x = C.getContext('2d', { willReadFrequently: true }); C.width = w; C.height = h; x.imageSmoothingQuality = 'high'; x.drawImage(src, c.x * sw, c.y * sh, c.w * sw, c.h * sh, 0, 0, w, h); return [x.getImageData(0, 0, w, h).data, w, h]; }
// Ein gedrehter Ausschnitt muss im Bild bleiben, sonst entstehen leere Ecken
export function keepIn(s) {
  const c = s.crop, W = s.w, H = s.h, a = Math.abs((s.rot || 0) * Math.PI / 180), co = Math.cos(a), si = Math.sin(a);
  let w = c.w * W / 2, h = c.h * H / 2; const cx = c.x + c.w / 2, cy = c.y + c.h / 2, k = Math.min(1, W / 2 / (co * w + si * h), H / 2 / (si * w + co * h)); w *= k; h *= k;
  const ex = (co * w + si * h) / W, ey = (si * w + co * h) / H, x = Math.min(1 - ex, Math.max(ex, cx)), y = Math.min(1 - ey, Math.max(ey, cy));
  s.crop = { x: x - w / W, y: y - h / H, w: 2 * w / W, h: 2 * h / H };
}
