const CACHE = 'roadmaps-app-shell-20261228-road-30',
  SHELL = [
    './driver-tools.js?v=30',
    './index.html',
    './plan-preview.js?v=30',
    './visits.js?v=30',
    './analytics.js?v=30',
    './recovery.js?v=30',
    './management.js?v=30',
    './imagery.js?v=30',
    './arrival.js?v=30',
    './scheme.js?v=30',
    './outbox.js?v=30',
    './drafts.js?v=30',
    './fields.js?v=30',
    './builder.js?v=30',
    './navigation.js?v=30',
    './services.js?v=30',
    './sync.js?v=30',
    './locations.kml',
    './road.js?v=30',
    './style.css?v=29',
    './app.js?v=30',
    './mymaps.js?v=30',
    './cities.js?v=30',
    './gazetteer.js?v=roadcities4',
    './explore.js?v=30',
    './address-search.js?v=30',
    './finder.js?v=30',
    './core.js?v=30',
    './firebase-backend.js?v=30',
    './firebase-config.js',
    './manifest.webmanifest?v=road5',
    './favicon.ico',
    './favicon-16.png',
    './favicon-32.png',
    './favicon-48.png',
    './favicon-96.png',
    './apple-touch-icon.png',
    './astra.webp',
    './geo-config.js?v=roadcities4',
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
            .filter((k) => k.startsWith('roadmaps-app-shell-') && k !== CACHE)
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
