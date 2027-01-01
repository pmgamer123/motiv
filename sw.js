// App offline verfügbar machen. Die großen Modelle werden nach dem ersten Laden behalten.
// VERSION bei jeder Veröffentlichung hochzählen, LIB nur bei neuen Modellen.
const VERSION = 'motiv-v12', LIB = 'motiv-lib-2';
const OLD = ['models/auge.onnx', 'models/worte.json']; // frühere Modelle, machen auf dem Gerät Platz
const CORE = ['./', 'index.html', 'css/app.css', 'manifest.webmanifest', 'models/wissen.json', 'icon-180.png', 'icon-192.png',
  ...['main', 'camera', 'compose', 'vision', 'auge', 'auge-worker', 'suche', 'film', 'darkroom', 'store', 'ui', 'video', 'regler', 'einstellungen', 'viewer', 'galerie', 'bewegung', 'perfekt', 'nacht', 'tiefe', 'tiefe-worker', 'schaerfe'].map(f => `js/${f}.js`), ...['instrument-serif', 'inter', 'courier-prime'].map(f => `fonts/${f}.woff2`)];
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(CORE.map(u => new Request(u, { cache: 'no-cache' }))))); self.skipWaiting(); });
// Andere Apps unter derselben Adresse haben eigene Speicher, die bleiben unangetastet
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('motiv-') && x !== VERSION && x !== LIB).map(x => caches.delete(x)))).then(() => caches.open(LIB)).then(c => c.keys().then(k => Promise.all(k.filter(r => OLD.some(f => r.url.endsWith(f))).map(r => c.delete(r))))).then(() => self.clients.claim())); });
// Mit diesen Kopfzeilen darf die Bild-KI mehrere Rechenkerne nutzen. GitHub Pages schickt sie nicht mit, darum hier.
const guard = r => { if (!r || !r.ok || r.type === 'opaque') return r; const h = new Headers(r.headers); h.set('Cross-Origin-Opener-Policy', 'same-origin'); h.set('Cross-Origin-Embedder-Policy', 'require-corp'); h.set('Cross-Origin-Resource-Policy', 'same-origin'); return new Response(r.body, { status: r.status, statusText: r.statusText, headers: h }); };
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const get = (name, opt) => fetch(e.request, opt).then(r => { if (r.ok && r.status === 200) { const c = r.clone(); caches.open(name).then(x => x.put(e.request, c)); } return r; });
  // Die Motivliste ist klein und ändert sich öfter, sie zählt nicht zu den großen Modellen
  const answer = /\/(models|vendor)\/(?!wissen)/.test(u.pathname) ? caches.match(e.request).then(r => r || get(LIB)) : get(VERSION, { cache: 'no-cache' }).catch(() => caches.open(VERSION).then(c => c.match(e.request)).then(r => r || caches.match(e.request)).then(r => r || (e.request.mode === 'navigate' ? caches.match('index.html') : Response.error())));
  e.respondWith(e.request.mode === 'navigate' || /\.m?js$/.test(u.pathname) ? answer.then(guard) : answer);
});
