/* Built by vite.config.js. Keeps a full copy of the game so it runs with no connection. */
const CACHE = 'iron-talon-__VERSION__';
const FILES = __FILES__;

self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((n) => n.startsWith('iron-talon-') && n !== CACHE).map((n) => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || !u.pathname.startsWith('/iron-talon/')) return;
  // The page itself: newest copy when online, saved copy when not.
  if (e.request.mode === 'navigate') { e.respondWith(fetch(e.request).then((r) => { if (r.ok) { const k = r.clone(); caches.open(CACHE).then((c) => c.put('/iron-talon/', k)); } return r; }).catch(() => caches.match('/iron-talon/', { ignoreVary: true }))); return; }
  // Everything else has a hashed name, so the saved copy is always right.
  e.respondWith(caches.match(e.request, { ignoreSearch: true, ignoreVary: true }).then((r) => r || fetch(e.request)));
});
