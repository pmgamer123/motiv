// Bausteine der Oberfläche: Symbole, Skala, Auswahl, Aktionsblatt, Meldung.
import { move, leaves } from './bewegung.js';
export const $ = id => document.getElementById(id);
export const limit = (v, a, b) => Math.min(b, Math.max(a, v));
export const el = (t, p = {}, ...k) => { const e = document.createElement(t); for (const [a, v] of Object.entries(p)) a in e && a !== 'list' ? e[a] = v : e.setAttribute(a, v); e.append(...k.filter(x => x != null && x !== false)); return e; };
export const komma = (v, n = 1) => v.toFixed(n).replace('.', ',').replace('-', '−');

/* ---------- Symbole ---------- */
const BOLT = '<path class="f" d="M13.4 2.6 5.6 13.3h5.2l-1.2 8.1 8-11.1h-5.3z"/>', dot = (x, y, r = 1.75) => `<circle class="f" cx="${x}" cy="${y}" r="${r}"/>`;
const rays = (n, a, b, c = 12) => Array.from({ length: n }, (_, i) => { const w = i / n * 2 * Math.PI, s = Math.sin(w), k = Math.cos(w); return `M${(c + s * a).toFixed(2)} ${(c - k * a).toFixed(2)}L${(c + s * b).toFixed(2)} ${(c - k * b).toFixed(2)}`; }).join('');
const gear = (() => { let d = ''; for (let i = 0; i < 8; i++) for (const [o, r] of [[-.3, 6.9], [-.17, 9.4], [.17, 9.4], [.3, 6.9]]) { const w = (i + o) / 8 * 2 * Math.PI; d += `${d ? 'L' : 'M'}${(12 + Math.sin(w) * r).toFixed(2)} ${(12 - Math.cos(w) * r).toFixed(2)}`; } return d + 'Z'; })();
const P = {
  flash: BOLT, flashOff: BOLT + '<path d="M4.2 3.6 19.8 20.4"/>', flashAuto: '<g transform="translate(-3.2 0)">' + BOLT + '</g><path d="m15.4 9.4 2.5-6.6h.5l2.5 6.6M16.2 7.3h3.9" stroke-width="1.5"/>',
  torch: '<path d="M7.5 3h9v3.2l-2 3.3V20a1 1 0 0 1-1 1h-3a1 1 0 0 1-1-1V9.5l-2-3.3zM7.5 6.2h9M12 12v2.4"/>',
  more: [8, 16].map(y => [5.6, 12, 18.4].map(x => dot(x, y)).join('')).join(''),
  spark: '<path class="f" d="M11 5.2c1 5.6 3.1 7.7 8.7 8.7-5.6 1-7.7 3.1-8.7 8.7-1-5.6-3.1-7.7-8.7-8.7 5.6-1 7.7-3.1 8.7-8.7zM18.8 1.6c.5 2.7 1.5 3.7 4.2 4.2-2.7.5-3.7 1.5-4.2 4.2-.5-2.7-1.5-3.7-4.2-4.2 2.7-.5 3.7-1.5 4.2-4.2z"/>',
  timer: '<path d="M12 4.2a8.4 8.4 0 1 1-6.3 2.9M12 4.2v3.2M12 12.8 7.6 8.4"/>' + dot(12, 12.8, 1.5),
  ev: '<circle cx="12" cy="12" r="9"/><path d="M6.8 17.2 17.2 6.8M7.2 8.6h4M9.2 6.6v4M13.2 15.6h4"/>',
  style: '<rect x="3.4" y="3.4" width="12" height="12" rx="3"/><path d="M18.3 8.7h.1a2.3 2.3 0 0 1 2.2 2.3v7.3a2.3 2.3 0 0 1-2.3 2.3H11a2.3 2.3 0 0 1-2.3-2.2"/><circle cx="9.4" cy="9.4" r="2.6"/>',
  ratio: '<rect x="2.8" y="5" width="18.4" height="14" rx="3"/><path d="M6.2 11.4V8.4h3M17.8 12.6v3h-3"/>',
  grid: '<rect x="3.2" y="3.2" width="17.6" height="17.6" rx="3.4"/><path d="M9.1 3.2v17.6M14.9 3.2v17.6M3.2 9.1h17.6M3.2 14.9h17.6" stroke-width="1.2"/>',
  gear: `<path d="${gear}"/><circle cx="12" cy="12" r="3.1"/>`,
  flip: '<path d="M4.3 10.2A8 8 0 0 1 18.6 7.5M19.7 13.8A8 8 0 0 1 5.4 16.5M18.9 3.6v4.1h-4.1M5.1 20.4v-4.1h4.1"/>',
  mic: '<rect x="8.9" y="2.8" width="6.2" height="11.4" rx="3.1"/><path d="M5.6 11.4a6.4 6.4 0 0 0 12.8 0M12 17.8v3.4M9 21.2h6"/>', micOff: '<rect x="8.9" y="2.8" width="6.2" height="11.4" rx="3.1"/><path d="M5.6 11.4a6.4 6.4 0 0 0 12.8 0M12 17.8v3.4M9 21.2h6M4 3.6 20 20.4"/>',
  film: '<rect x="2.6" y="6" width="13" height="12" rx="3.2"/><path d="m15.6 11 5-3.2v8.4l-5-3.2"/>', fps: '<path d="M4.6 17.6a9 9 0 1 1 14.8 0M12 13l4-4.6"/>' + dot(12, 13, 1.6),
  back: '<path d="m14.6 4.8-7.2 7.2 7.2 7.2"/>', next: '<path d="m9 5.5 6.5 6.5L9 18.5"/>', close: '<path d="m6 6 12 12M18 6 6 18"/>', check: '<path d="m5 12.8 4.7 4.9L19 6.6"/>', plus: '<path d="M12 5v14M5 12h14"/>', redo: '<path d="M19 13a7 7 0 1 1-2.3-5.2L19 10M19 5v5h-5"/>',
  share: '<path d="M12 14.6V3.2M8 7l4-3.9L16 7M8 10.2H6.6A1.8 1.8 0 0 0 4.8 12v7a1.8 1.8 0 0 0 1.8 1.8h10.8a1.8 1.8 0 0 0 1.8-1.8v-7a1.8 1.8 0 0 0-1.8-1.8H16"/>',
  moon: '<path class="f" d="M20.200 14.600A8.700 8.700 0 0 1 9.400 3.800a8.700 8.700 0 1 0 10.800 10.800z"/>', save: '<path d="M12 3.400v11M7.800 10.400 12 14.600l4.200-4.200M4.400 15.400v2.400a2.400 2.400 0 0 0 2.400 2.400h10.400a2.400 2.400 0 0 0 2.400-2.400v-2.400"/>', wand: '<path d="M4.200 19.800 14.600 9.400M17 7l-1 1"/><path class="f" d="M18.300 1.800c.35 2.100 1.100 2.850 3.200 3.200-2.100.35-2.850 1.100-3.200 3.200-.35-2.100-1.100-2.850-3.200-3.200 2.100-.35 2.850-1.100 3.200-3.200zM8 2.800c.28 1.650.85 2.220 2.500 2.500-1.650.28-2.220.85-2.500 2.500-.28-1.650-.85-2.220-2.500-2.500 1.650-.28 2.220-.85 2.500-2.500zM19 13.600c.25 1.450.75 1.950 2.200 2.200-1.450.25-1.950.75-2.200 2.200-.25-1.450-.75-1.950-2.200-2.200 1.450-.25 1.950-.75 2.200-2.200z"/>',
  aper: `<circle cx="12" cy="12" r="9"/><path d="${Array.from({ length: 6 }, (_, i) => { const w = i / 6 * 2 * Math.PI, p = (r, a) => `${(12 + Math.sin(a) * r).toFixed(2)} ${(12 - Math.cos(a) * r).toFixed(2)}`; return `M${p(4.2, w)}L${p(9, w + 1.16)}`; }).join('')}" stroke-width="1.5"/>`, person: '<circle cx="12" cy="8.200" r="4"/><path d="M4.600 20.200c.7-4 3.700-6 7.400-6s6.700 2 7.400 6"/>',
  compare: '<rect x="3.600" y="5" width="16.800" height="14" rx="3"/><path class="f" d="M12 5h5.400a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H12z"/><path d="M12 2.800v18.400"/>',
  figure: '<circle cx="12" cy="4.700" r="2.500"/><path d="M12 9.300c-2.700 0-4.300 1.200-4.300 3.300v3.100h1.900l.7 5.600h3.400l.7-5.600h1.900v-3.100c0-2.100-1.600-3.300-4.300-3.300z"/>',
  trash: '<path d="M4.8 6.6h14.4M9.6 6.4V4.6a1 1 0 0 1 1-1h2.8a1 1 0 0 1 1 1v1.8M6.6 6.8l.8 12.3a1.6 1.6 0 0 0 1.6 1.5h6a1.6 1.6 0 0 0 1.6-1.5l.8-12.3M10.2 10.2l.3 6.8M13.8 10.2l-.3 6.8"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.6"/>' + dot(12, 7.6, 1.1), sliders: '<path d="M3 7h9.6M17.4 7H21M3 17h3.6M11.4 17H21"/><circle cx="15" cy="7" r="2.4"/><circle cx="9" cy="17" r="2.4"/>',
  all: '<rect x="3.6" y="3.6" width="6.8" height="6.8" rx="1.8"/><rect x="13.6" y="3.6" width="6.8" height="6.8" rx="1.8"/><rect x="3.6" y="13.6" width="6.8" height="6.8" rx="1.8"/><rect x="13.6" y="13.6" width="6.8" height="6.8" rx="1.8"/>',
  sun: `<circle class="f" cx="12" cy="12" r="3.9"/><path d="${rays(8, 6.6, 9.2)}"/>`, pause: '<path d="M8.4 5.4v13.2M15.6 5.4v13.2" stroke-width="3.4"/>', lock: '<rect x="5" y="10.4" width="14" height="10" rx="2.6"/><path d="M8.2 10.2V7.4a3.8 3.8 0 0 1 7.6 0v2.8"/>', target: '<path d="M3.4 8.4V6a2.6 2.6 0 0 1 2.6-2.6h2.4M15.6 3.4H18A2.6 2.6 0 0 1 20.6 6v2.4M20.6 15.6V18a2.6 2.6 0 0 1-2.6 2.6h-2.4M8.4 20.6H6A2.6 2.6 0 0 1 3.4 18v-2.4M12 9v6M9 12h6"/>',
  play: '<path class="f" d="M7.5 4.6v14.8a.9.9 0 0 0 1.400.75l11.300-7.400a.9.9 0 0 0 0-1.500L8.900 3.850a.9.9 0 0 0-1.400.75z"/>', stop: '<path class="f" d="M7 7h10v10H7z"/>',
  // Bearbeiten
  crop: '<path d="M7 2.600V17h14.400M2.600 7H17v14.400"/>', frame: '<rect x="3.200" y="3.200" width="17.600" height="17.600" rx="3"/><rect x="7" y="7" width="10" height="8.200" rx="1.200"/>', mirror: '<path d="M12 3.400v17.200"/><path d="M8.800 7.200 3.400 17h5.400zM15.200 7.200l5.400 9.800h-5.400z"/>', dice: '<rect x="3.600" y="3.600" width="16.800" height="16.800" rx="4"/>' + dot(8.600, 8.600, 1.300) + dot(15.400, 15.400, 1.300) + dot(12, 12, 1.300),
  str: '<path d="M5 19 19 5M15.5 3.6l.5 1.9 1.9.5-1.9.5-.5 1.9-.5-1.9-1.9-.5 1.9-.5z"/>', exp: `<circle cx="12" cy="12" r="4"/><path d="${rays(8, 6.8, 9.2)}"/>`, con: '<circle cx="12" cy="12" r="8.6"/><path class="f" d="M12 3.4a8.6 8.6 0 0 1 0 17.2z"/>', hi: '<circle cx="12" cy="12" r="8.6"/><path d="M12 3.4v17.2M12 7h7M12 12h8.6M12 17h7"/>', lo: '<circle cx="12" cy="12" r="8.6"/><path class="f" d="M12 3.4a8.6 8.6 0 0 0 0 17.2zM12 12h8.6"/>',
  pop: '<path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2"/><circle class="f" cx="12" cy="12" r="4"/>',
  sharp: '<path d="M12 3.6 20.6 19H3.400z"/><path class="f" d="M12 3.600V19h8.600z"/>',
  warm: '<path d="M10 13.6V5.2a2 2 0 0 1 4 0v8.4a4.2 4.2 0 1 1-4 0zM12 9v8"/>' + dot(12, 17.2, 1.7), tint: '<path d="M12 3.4c3.6 4.3 5.8 7.3 5.8 10.4a5.8 5.8 0 0 1-11.6 0c0-3.1 2.2-6.1 5.8-10.4z"/>', sat: '<circle cx="9" cy="9.4" r="5.2"/><circle cx="15" cy="9.4" r="5.2"/><circle cx="12" cy="14.8" r="5.2"/>', fade: '<rect x="3.6" y="5" width="16.8" height="14" rx="3"/><path d="M7 15.6h10M7 12.4h7M7 9.2h4"/>',
  grain: [[7, 7], [12, 6], [17, 8], [6, 12.4], [11, 11.4], [16, 13], [8, 17], [13, 16.6], [17.6, 17.6]].map(p => dot(...p, 1.15)).join(''), leak: '<rect x="3.6" y="4.6" width="16.8" height="14.8" rx="3"/><path d="M4 15.5c5-1 6-8.500 15.500-10"/>', hal: `<circle class="f" cx="12" cy="12" r="2.6"/><circle cx="12" cy="12" r="5.6" stroke-width="1.2"/><circle cx="12" cy="12" r="8.800" stroke-width=".8"/>`, dust: '<path d="M6 7.500c1.500 1 2.500.6 3.500-.6M15 6.500l1.600 1.600M7.500 15.500l2 1.200M14 14c.6 1.600 2 2 3.600 1.400"/>' + dot(12, 10.6, 1) + dot(18.600, 11.400, .9) + dot(12, 18.600, .9), vig: '<rect x="3.400" y="5" width="17.200" height="14" rx="3"/><ellipse cx="12" cy="12" rx="5.400" ry="4.200"/>',
};
export const icon = (n, cls = '') => `<svg viewBox="0 0 24 24" class="${cls}" aria-hidden="true">${P[n] || ''}</svg>`;
export const put = (e, n) => { if (e.dataset.i !== n || !e.firstChild) { e.dataset.i = n; e.innerHTML = icon(n); } return e; };
export const hydrate = (root = document) => root.querySelectorAll('[data-i]').forEach(e => { if (!e.querySelector('svg')) e.insertAdjacentHTML('afterbegin', icon(e.dataset.i)); });
export const ico = (n, name, onclick, cls = 'round glass') => { const b = el('button', { className: cls, onclick }); b.setAttribute('aria-label', name); return put(b, n); };

/* ---------- Meldung ---------- */
let tT = 0; export function toast(t) { const e = $('toast'); e.textContent = t; e.classList.add('on'); clearTimeout(tT); tT = setTimeout(() => e.classList.remove('on'), 2200); }

/* ---------- Gleitende Linse hinter der Auswahl ---------- */
export function lens(box, b) { let l = box.querySelector('.lens'); if (!l) { l = document.createElement('i'); l.className = 'lens'; box.append(l); } if (!b?.offsetWidth) return; const v = `translate(${b.offsetLeft}px,${b.offsetTop}px)`, w = b.offsetWidth + 'px', h = b.offsetHeight + 'px', first = !l.style.width; if (l.style.transform === v && l.style.width === w && l.style.height === h) return; if (first) l.style.transition = 'none'; Object.assign(l.style, { width: w, height: h, transform: v }); if (first) { void l.offsetWidth; l.style.transition = ''; } }
export function seg(list, cur, pick, cls = '') {
  const g = el('div', { className: 'seg ' + cls, role: 'group' }), B = list.map(([v, t]) => { const b = el('button', { textContent: t }); b.onclick = () => { mark(v); pick(v); }; return b; });
  const mark = v => list.forEach(([x], i) => { B[i].setAttribute('aria-pressed', x === v); if (x === v) requestAnimationFrame(() => lens(g, B[i])); }); g.append(...B); mark(cur); g.mark = mark; return g;
}

/* ---------- Skala zum Ziehen, wie in der Kamera ---------- */
export function ruler({ name, min, max, value, tick, step = tick, text, on, px = 9, zero = limit(0, min, max) }) {
  const out = el('output'), bar = el('i'), scale = el('div', { className: 'scale' }, bar, el('b')), box = el('div', { className: 'ruler', tabIndex: 0, role: 'slider' }, out, scale); box.setAttribute('aria-label', name); box.setAttribute('aria-valuemin', min); box.setAttribute('aria-valuemax', max);
  Object.assign(bar.style, { width: Math.round((max - min) / tick) * px + 1 + 'px' }); bar.style.setProperty('--px', px + 'px'); bar.style.setProperty('--z', (zero - min) / tick * px + 'px');
  let x0 = null, v0 = 0, last = 0; // beim Ziehen folgt die Skala dem Finger, sonst gleitet sie
  const go = (v, tell) => { box.classList.toggle('glide', x0 == null && !Number.isNaN(value)); v = limit(v, min, max); v = Math.abs(v - zero) < tick * .7 ? zero : Math.round(v / step) * step; const same = v === value; value = v; out.textContent = text(v); out.classList.toggle('on', Math.abs(v - zero) > step / 2); bar.style.transform = `translateX(${-(v - min) / tick * px}px)`; box.setAttribute('aria-valuenow', +v.toFixed(3)); box.setAttribute('aria-valuetext', out.textContent); if (tell && !same) on(v); };
  box.addEventListener('pointerdown', e => { if (Date.now() - last < 300) { last = 0; go(zero, true); return; } last = Date.now(); x0 = e.clientX; v0 = value; try { box.setPointerCapture(e.pointerId); } catch { } });
  box.addEventListener('pointermove', e => { if (x0 == null) return; if (Math.abs(e.clientX - x0) > 4) last = 0; go(v0 - (e.clientX - x0) / px * tick, true); });
  for (const n of ['pointerup', 'pointercancel']) box.addEventListener(n, () => { x0 = null; });
  box.addEventListener('keydown', e => { const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]; if (d) { e.preventDefault(); go(value + d * Math.max(step, tick), true); } });
  const v = value; value = NaN; go(v); box.set = x => go(x); return box;
}

/* ---------- Aktionsblatt von unten ---------- */
export const covered = () => !!document.querySelector('dialog[open]:not(.bye)');
// Die Antwort gilt sofort, das Blatt gleitet danach hinaus
const drop = (d, done) => {
  let out = false; const off = () => { HTMLDialogElement.prototype.close.call(d); d.remove(); };
  d.close = () => { if (out) return; out = true; d.classList.add('bye'); move(d, [{}, { transform: 'translateY(calc(100% + 40px))' }], 300, leaves).done.then(off); done?.(); };
  d.oncancel = e => { e.preventDefault(); d.close(); }; d.onclose = () => { d.remove(); if (!out) { out = true; done?.(); } }; d.onclick = e => e.target === d && d.close(); document.body.append(d); d.showModal(); d.querySelector('button')?.blur(); return d;
};
export const sheet = (done, ...k) => drop(el('dialog', { className: 'ask glass' }, ...k), done);
export function ask(text, ...acts) { // acts: [Beschriftung, Art]. Antwort: Nummer oder -1
  return new Promise(ok => {
    let r = -1; const d = el('dialog', { className: 'ask glass' }, el('p', { textContent: text }), ...acts.map(([t, c], i) => el('button', { className: 'wide ' + (c || ''), textContent: t, onclick: () => { r = i; d.close(); } })), el('button', { className: 'wide', textContent: 'Abbrechen', onclick: () => d.close() }));
    drop(d, () => ok(r));
  });
}
