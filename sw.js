/* Service worker : l'app fonctionne hors ligne.
   Fichiers de l'app : on redemande toujours au réseau (revalidation), le cache ne sert qu'en l'absence de réseau. */
const CACHE = 'jt-shell-v2';
const SHELL = ['./', 'index.html', 'styles.css', 'config.js', 'js/calc.js', 'js/store.js', 'js/sync.js', 'js/demo.js', 'js/app.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'];

self.addEventListener('install', (e) => {
  // cache: 'reload' = ignore le cache HTTP du navigateur (sinon on pourrait mémoriser une ancienne version)
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => Promise.all(SHELL.map((u) => fetch(new Request(u, { cache: 'reload' })).then((r) => (r.ok ? c.put(u, r) : null)).catch(() => null))))
      .then(() => self.skipWaiting())
  );
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE && k !== 'jt-fonts').map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const u = new URL(req.url);
  // Polices Google : cache d'abord
  if (u.host === 'fonts.googleapis.com' || u.host === 'fonts.gstatic.com') {
    e.respondWith(caches.open('jt-fonts').then((c) => c.match(req).then((hit) => hit || fetch(req).then((r) => { c.put(req, r.clone()); return r; }).catch(() => hit))));
    return;
  }
  if (u.origin !== location.origin) return; // Supabase : jamais mis en cache
  // Réseau d'abord, avec revalidation (ETag) : la nouvelle version arrive dès qu'elle est publiée
  e.respondWith(
    fetch(new Request(req, { cache: 'no-cache' }))
      .then((r) => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); } return r; })
      .catch(() => caches.match(req, { ignoreSearch: true }).then((hit) => hit || (req.mode === 'navigate' ? caches.match('index.html') : undefined)))
  );
});
