// Network first for app files (updates arrive immediately), cache as offline fallback
const CACHE = 'gemini-v3.2';
const SHELL = ['./', './index.html', './styles.css', './manifest.json', './vendor/confetti.browser.min.js',
  ...['icons', 'core', 'audio', 'ui', 'config', 'auth', 'views', 'sheets', 'nav', 'app'].map(n => `./js/${n}.js`),
  ...[1, 2, 3, 4, 5, 6].map(i => `./avatars/av${i}.jpg`), './icons/icon-192.png', './icons/icon-512.png'];

self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL))); self.skipWaiting(); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('gemini') && k !== CACHE).map(k => caches.delete(k)))));
  self.clients.claim();
});
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET') return;
  const font = url.host === 'fonts.googleapis.com' || url.host === 'fonts.gstatic.com';
  if (url.origin !== location.origin && !font) return;
  const store = res => { if (res.ok || res.type === 'opaque') { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); } return res; };
  e.respondWith(font
    ? caches.match(req).then(hit => hit || fetch(req).then(store))
    : fetch(req).then(store).catch(() => caches.match(req).then(hit => hit || (req.mode === 'navigate' ? caches.match('./index.html') : Response.error()))));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(list => (list.length ? list[0].focus() : self.clients.openWindow('./index.html'))));
});
