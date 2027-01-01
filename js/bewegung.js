// Bewegung: Alle Animationen teilen sich eine Kurve (--move in css/app.css), eine gedämpfte Feder ohne Nachwippen.
const calm = matchMedia('(prefers-reduced-motion: reduce)'), wait = ms => new Promise(r => setTimeout(r, ms)); let curve = '';
const ease = () => curve ||= getComputedStyle(document.documentElement).getPropertyValue('--move').trim() || 'ease-out';
// Bewegt e durch die Schritte K. Ein leerer Schritt {} heißt: so, wie es gerade ist. done meldet das Ende, auch wenn etwas dazwischenkommt.
export function move(e, K, ms = 480, more = {}) { const a = e.animate(K, { duration: calm.matches ? 1 : ms, easing: ease(), ...more }); a.done = Promise.race([a.finished.catch(() => { }), wait(ms + 250)]); return a; }
export const leaves = { fill: 'forwards' }; // bleibt am Ende stehen, bis das Element weg ist
// Feder für laufend neue Ziele: s = { x, v } nähert sich to, w ist das Tempo, dt die Zeit in Sekunden. Geht weich los und kommt ohne Ruck an.
export function feder(s, to, w, dt) { if (calm.matches) { s.v = 0; return s.x = to; } const d = s.x - to, j = s.v + d * w, e = Math.exp(-w * dt); s.x = to + (d + j * dt) * e; s.v = (s.v - j * w * dt) * e; return s.x; }
