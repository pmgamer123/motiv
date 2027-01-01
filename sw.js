// App offline verfügbar machen. Die großen Modelle werden nach dem ersten Laden behalten.
// VERSION bei jeder Veröffentlichung hochzählen, LIB nur bei neuen Modellen.
const VERSION = 'motiv-v15', LIB = 'motiv-lib-2';
const OLD = ['models/auge.onnx', 'models/worte.json']; // frühere Modelle, machen auf dem Gerät Platz
const CORE = ['./', 'index.html', 'css/app.css', 'manifest.webmanifest', 'models/wissen.json', 'icon-180.png', 'icon-192.png',
  ...['main', 'camera', 'compose', 'vision', 'auge', 'auge-worker', 'suche', 'film', 'darkroom', 'store', 'ui', 'video', 'regler', 'einstellungen', 'viewer', 'galerie', 'bewegung', 'perfekt', 'posen', 'vorbild', 'nacht', 'tiefe', 'tiefe-worker', 'schaerfe'].map(f => `js/${f}.js`), ...['instrument-serif', 'inter', 'courier-prime'].map(f => `fonts/${f}.woff2`)];
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(CORE.map(u => new Request(u, { cache: 'no-cache' }))))); self.skipWaiting(); });
// Andere Apps unter derselben Adresse haben eigene Speicher, die bleiben unangetastet
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('motiv-') && x !== VERSION && x !== LIB).map(x => caches.delete(x)))).then(() => caches.open(LIB)).then(c => c.keys().then(k => Promise.all(k.filter(r => OLD.some(f => r.url.endsWith(f))).map(r => c.delete(r))))).then(() => self.clients.claim())); });
// Mit diesen Kopfzeilen darf die Bild-KI mehrere Rechenkerne nutzen. GitHub Pages schickt sie nicht mit, darum hier.
const guard = r => { if (!r || !r.ok || r.type === 'opaque') return r; const h = new Headers(r.headers); h.set('Cross-Origin-Opener-Policy', 'same-origin'); h.set('Cross-Origin-Embedder-Policy', 'require-corp'); h.set('Cross-Origin-Resource-Policy', 'same-origin'); return new Response(r.body, { status: r.status, statusText: r.statusText, headers: h }); };
// Die App selbst kommt sofort aus dem Speicher, auch bei schlechtem Netz. Danach holt refresh() im Hintergrund den neuesten Stand.
// Er wird nur als Ganzes übernommen, damit nie alte und neue Dateien zusammenkommen, und gilt ab dem nächsten Start.
let busy = null; const refresh = () => busy ??= (async () => {
  const L = await Promise.all(CORE.map(async u => { const r = await fetch(u, { cache: 'no-cache' }); if (!r.ok) throw new Error(u); return [u, new Response(await r.blob(), { headers: r.headers })]; })), c = await caches.open(VERSION); await Promise.all(L.map(([u, r]) => c.put(u, r)));
})().catch(() => { }).finally(() => { busy = null; });
const base = new URL('./', location.href).href, mine = new Set(CORE.map(u => new URL(u, base).href));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url), page = e.request.mode === 'navigate'; if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const key = page && (u.origin + u.pathname === base || u.pathname.endsWith('/index.html')) ? base : u.origin + u.pathname, big = /\/(models|vendor)\/(?!wissen)/.test(u.pathname); // die Motivliste ist klein und ändert sich öfter
  const get = name => fetch(e.request).then(r => { if (name && r.ok && r.status === 200) { const c = r.clone(); e.waitUntil(caches.open(name).then(x => x.put(key, c)).catch(() => { })); } return r; });
  const answer = big ? caches.match(key).then(r => r || get(LIB)) : mine.has(key) ? caches.open(VERSION).then(c => c.match(key)).then(r => r || get(VERSION)) : get(VERSION).catch(() => caches.match(e.request).then(r => r || Response.error()));
  if (page && key === base) e.waitUntil(answer.then(refresh, () => { }));
  e.respondWith(page || /\.m?js$/.test(u.pathname) ? answer.then(guard) : answer);
});
