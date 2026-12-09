/* Service worker : l'app fonctionne hors ligne.
   Fichiers de l'app : on redemande toujours au réseau (revalidation), le cache ne sert qu'en l'absence de réseau. */
const CACHE = 'jt-shell-v11';
const V = '1.4.0';
const SHELL = [
  './', 'index.html', 'styles.css?v=' + V, 'config.js',
  'js/calc.js?v=' + V, 'js/analytics.js?v=' + V, 'js/firms.js?v=' + V, 'js/accounts.js?v=' + V,
  'js/store.js?v=' + V, 'js/sync.js?v=' + V, 'js/demo.js?v=' + V, 'js/accounts_ui.js?v=' + V, 'js/app.js?v=' + V,
  'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png',
];

self.addEventListener('install', (e) => {
  // cache: 'reload' = ignore le cache HTTP du navigateur (sinon on pourrait mémoriser une ancienne version)
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => Promise.all(SHELL.map((u) => fetch(new Request(u, { cache: 'reload' })).then((r) => (r.ok ? c.put(u, r) : null)).catch(() => null))))
      .then(() => self.skipWaiting())
  );
});
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((ks) => Promise.all(ks.filter((k) => k !== CACHE && k !== 'jt-fonts').map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const u = new URL(req.url);
  // Polices Google : cache d'abord
  if (u.host === 'fonts.googleapis.com' || u.host === 'fonts.gstatic.com') {
    e.respondWith(caches.open('jt-fonts').then((c) => c.match(req).then((hit) => hit || fetch(req).then((r) => { if (r.ok) c.put(req, r.clone()); return r; }).catch(() => hit))));
    return;
  }
  if (u.origin !== location.origin) return; // Supabase : jamais mis en cache
  // Réseau d'abord, avec revalidation (cache: 'no-cache') : contourne le cache HTTP de 10 min de GitHub Pages
  const netReq = req.mode === 'navigate'
    ? new Request(req.url, { cache: 'no-cache' })
    : new Request(req, { cache: 'no-cache' });
  e.respondWith(
    fetch(netReq)
      .then((r) => {
        const res = r.redirected ? new Response(r.body, { status: r.status, statusText: r.statusText, headers: r.headers }) : r;
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req.mode === 'navigate' ? 'index.html' : req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: true }).then((hit) => hit || (req.mode === 'navigate' ? caches.match('index.html') : undefined)))
  );
});
