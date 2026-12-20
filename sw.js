// INSTA BOOST — service worker : le site s'ouvre vite et garde un écran de secours hors connexion.
const V = 'ib-v2';   // v2 : vide l'ancien cache (qui pouvait garder des logos manquants)
const SHELL = ['/', '/index.html', '/style.css', '/script.js', '/logo-banner.jpg', '/icon-192.png', '/manifest.webmanifest'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(V).then(c => Promise.all(SHELL.map(u => c.add(u).catch(() => {})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin) return;
  if (u.pathname.startsWith('/api/') || u.pathname.startsWith('/admin')) return;
  if (/\.(png|jpg|jpeg|svg|webp|ico)$/i.test(u.pathname)) {                 // images : cache d'abord, mais jamais une erreur 404
    e.respondWith(caches.match(r).then(h => h || fetch(r).then(n => { if (n.ok) { const c = n.clone(); caches.open(V).then(x => x.put(r, c)); } return n; })));
    return;
  }
  e.respondWith(fetch(r).then(n => {
    if (n.ok) { const c = n.clone(); caches.open(V).then(x => x.put(r, c)); }
    return n;
  }).catch(() => caches.match(r).then(h => h || (r.mode === 'navigate' ? caches.match('/index.html') : undefined))));
});
