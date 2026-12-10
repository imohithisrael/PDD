// GutGenome service worker. It makes the app installable and lets the app itself open without a
// connection once it has been visited. It never stores health records: requests to the API go
// straight to the network, every time.
//
// Pages (navigations): network first, so a new deploy shows up at once; the saved copy is only used offline.
// Scripts, styles, fonts and pictures: served from the cache and refreshed in the background.
const VERSION = 'gg-v1';
const SHELL = `${VERSION}-shell`;
const STATIC = `${VERSION}-static`;
const scope = new URL(self.registration.scope);
const INDEX = new URL('./', scope).href;

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(SHELL).then((c) => c.addAll([INDEX, new URL('manifest.webmanifest', scope).href, new URL('favicon.svg', scope).href])).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  // Only this site's own files. API calls (another origin on GitHub Pages, /api/ in Docker) and
  // anything that is not a GET are left alone.
  if (req.method !== 'GET' || url.origin !== scope.origin || url.pathname.includes('/api/')) return;

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          // GitHub Pages answers deep links with 404.html (a copy of index.html) and status 404.
          if (res.ok || res.status === 404) {
            const copy = res.clone();
            caches.open(SHELL).then((c) => c.put(INDEX, copy));
          }
          return res;
        })
        .catch(() => caches.match(INDEX)),
    );
    return;
  }

  if (/\.(js|css|woff2?|svg|png|jpg|webp|webmanifest)$/.test(url.pathname)) {
    event.respondWith(
      caches.open(STATIC).then(async (cache) => {
        const cached = await cache.match(req);
        const fresh = fetch(req)
          .then((res) => {
            if (res.ok) cache.put(req, res.clone());
            return res;
          })
          .catch(() => cached);
        return cached || fresh;
      }),
    );
  }
});
