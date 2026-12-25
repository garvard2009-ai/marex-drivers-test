const CACHE = 'marex-v2-isolated-shell-20261225-mpoint-1',
  SHELL = [
    './',
    './index.html',
    './style.css',
    './app.js',
    './core.js',
    './firebase-backend.js',
    './firebase-config.js',
    './manifest.webmanifest',
    './truck.jpg',
    './icon-192.png',
    './icon-512.png',
    './leaflet.js',
    './leaflet.css',
  ];
const root = new URL(self.registration.scope),
  assets = new Set(SHELL.map((x) => new URL(x, root).href));
self.addEventListener('install', (e) =>
  e.waitUntil(
    caches
      .open(CACHE)
      .then((c) => c.addAll(SHELL))
      .then(() => self.skipWaiting()),
  ),
);
self.addEventListener('activate', (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith('marex-v2-isolated-shell-') && k !== CACHE)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  ),
);
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const u = new URL(e.request.url);
  if (u.origin !== root.origin || !u.pathname.startsWith(root.pathname) || u.pathname.includes('/__/auth/'))
    return;
  if (e.request.mode === 'navigate')
    e.respondWith(
      fetch(e.request).catch(() =>
        caches
          .open(CACHE)
          .then((c) => c.match('./index.html'))
          .then((r) => r || Response.error()),
      ),
    );
  else if (assets.has(u.href))
    e.respondWith(
      fetch(e.request).catch(() =>
        caches
          .open(CACHE)
          .then((c) => c.match(e.request))
          .then((r) => r || Response.error()),
      ),
    );
});
