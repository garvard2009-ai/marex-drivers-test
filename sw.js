const CACHE = 'marex-v2-isolated-shell-20261228-road-2',
  SHELL = [
    './driver-tools.js?v=road2',
    './index.html',
    './road.js?v=road2',
    './style.css?v=road2',
    './app.js?v=road2',
    './mymaps.js?v=road2',
    './cities.js?v=mpoint5',
    './gazetteer.js?v=mpoint4',
    './explore.js?v=road2',
    './address-search.js?v=road2',
    './finder.js?v=road2',
    './core.js?v=road2',
    './firebase-backend.js?v=road2',
    './firebase-config.js',
    './manifest.webmanifest?v=road2',
    './astra.webp',
    './geo-config.js?v=mpoint4',
    './road-192.png?v=road2',
    './road-512.png?v=road2',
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
      fetch(e.request, {cache:'no-cache'}).then(r=>{if(r.status>=500)throw Error();return r}).catch(() =>
        caches
          .open(CACHE)
          .then((c) => c.match('./index.html'))
          .then((r) => r || Response.error()),
      ),
    );
  else if (assets.has(u.href))
    e.respondWith(
      fetch(e.request, {cache:'no-cache'}).then(r=>{if(r.status>=500)throw Error();return r}).catch(() =>
        caches
          .open(CACHE)
          .then((c) => c.match(e.request))
          .then((r) => r || Response.error()),
      ),
    );
});
