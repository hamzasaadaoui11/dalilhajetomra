const CACHE_NAME = 'rafiq-alharam-v11';
const ASSETS = [
  './',
  './fonts.css',
  './styles.css',
  './icons.js',
  './data.js',
  './app.js',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
  './fonts/cairo-1.woff2',
  './fonts/cairo-2.woff2',
  './fonts/cairo-3.woff2'
];

// Strip `redirected` flag (Netlify/Cloudflare Pages redirect /index.html -> /,
// which causes iOS Safari & Chrome to reject cached navigation responses offline!)
async function cleanResponse(res) {
  if (!res.redirected) return res;
  const buf = await res.arrayBuffer();
  const headers = new Headers(res.headers);
  return new Response(buf, {
    status: res.status,
    statusText: res.statusText,
    headers
  });
}

async function precacheAll() {
  const cache = await caches.open(CACHE_NAME);
  await Promise.all(
    ASSETS.map(async (url) => {
      try {
        const req = new Request(url, { cache: 'reload' });
        const res = await fetch(req);
        if (res && res.ok) {
          const clean = await cleanResponse(res);
          await cache.put(url, clean);
        }
      } catch (_) {}
    })
  );
  const rootCached = await cache.match('./');
  if (rootCached) {
    await cache.put('./index.html', rootCached.clone());
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(precacheAll().then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Cache-First with silent background refresh (instant 0ms offline startup on iOS & Android)
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Never intercept sw.js itself so browser update checks stay clean
  if (url.pathname.endsWith('/sw.js')) return;

  // Navigation requests for HTML pages (opening the app icon from Home Screen offline!)
  const isAssetFile = /\.(js|css|png|jpg|jpeg|svg|woff2|json|webmanifest|ico)$/i.test(url.pathname);
  if (req.mode === 'navigate' && !isAssetFile) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_NAME);
        const cached =
          (await cache.match('./', { ignoreSearch: true })) ||
          (await cache.match('./index.html', { ignoreSearch: true })) ||
          (await cache.match(req, { ignoreSearch: true }));

        const networkUpdate = fetch(req)
          .then(async (res) => {
            const ct = (res && res.headers.get('content-type')) || '';
            if (res && res.ok && ct.includes('text/html')) {
              const clean = await cleanResponse(res);
              await cache.put('./', clean.clone());
              await cache.put('./index.html', clean.clone());
              return clean;
            }
            return res;
          })
          .catch(() => null);

        if (cached) {
          event.waitUntil(networkUpdate);
          return cached;
        }
        return (await networkUpdate) || new Response('Offline', { status: 503 });
      })()
    );
    return;
  }

  // Static assets (CSS, JS, Fonts, Icons)
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(req, { ignoreSearch: true });

      const networkUpdate = fetch(req)
        .then(async (res) => {
          if (res && res.ok && res.type === 'basic') {
            const clean = await cleanResponse(res);
            await cache.put(req, clean.clone());
            return clean;
          }
          return res;
        })
        .catch(() => null);

      if (cached) {
        event.waitUntil(networkUpdate);
        return cached;
      }
      return (await networkUpdate) || new Response('', { status: 504 });
    })()
  );
});
