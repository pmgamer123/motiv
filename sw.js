// App offline verfügbar machen. Die großen Modelle werden nach dem ersten Laden behalten.
// VERSION bei jeder Veröffentlichung hochzählen, LIB nur bei neuen Modellen.
const VERSION = 'motiv-v2', LIB = 'motiv-lib-2';
const CORE = ['./', 'index.html', 'css/app.css', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'img/start-vorn.jpg', 'img/start-hinten.jpg',
  ...['main', 'camera', 'compose', 'vision', 'auge', 'auge-worker', 'suche', 'film', 'darkroom', 'store'].map(f => `js/${f}.js`), ...['instrument-serif', 'inter', 'courier-prime'].map(f => `fonts/${f}.woff2`)];
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(CORE.map(u => new Request(u, { cache: 'no-cache' }))))); self.skipWaiting(); });
// Andere Apps unter derselben Adresse haben eigene Speicher, die bleiben unangetastet
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('motiv-') && x !== VERSION && x !== LIB).map(x => caches.delete(x)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const get = (name, opt) => fetch(e.request, opt).then(r => { if (r.ok && r.status === 200) { const c = r.clone(); caches.open(name).then(x => x.put(e.request, c)); } return r; });
  if (/\/(models|vendor)\//.test(u.pathname)) { e.respondWith(caches.match(e.request).then(r => r || get(LIB))); return; }
  e.respondWith(get(VERSION, { cache: 'no-cache' }).catch(() => caches.match(e.request).then(r => r || (e.request.mode === 'navigate' ? caches.match('index.html') : Response.error()))));
});
