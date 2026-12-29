const CACHE = 'roadmaps-app-shell-20261228-road-28',
  SHELL = [
    './driver-tools.js?v=24',
    './index.html',
    './plan-preview.js?v=25',
    './visits.js?v=25',
    './analytics.js?v=25',
    './recovery.js?v=24',
    './management.js?v=24',
    './imagery.js?v=23',
    './arrival.js?v=24',
    './scheme.js?v=23',
    './outbox.js?v=18',
    './drafts.js?v=17',
    './fields.js?v=24',
    './builder.js?v=24',
    './navigation.js?v=24',
    './services.js?v=13',
    './sync.js?v=13',
    './locations.kml',
    './road.js?v=24',
    './style.css?v=28',
    './app.js?v=28',
    './mymaps.js?v=24',
    './cities.js?v=13',
    './gazetteer.js?v=roadcities4',
    './explore.js?v=28',
    './address-search.js?v=13',
    './finder.js?v=24',
    './core.js?v=24',
    './firebase-backend.js?v=25',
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
