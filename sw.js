// İnternet varsa güncel dosya, yoksa kayıtlı kopya
const C = 'kanyon-1', F = ["./", "game.js", "icon-180.png", "icon-192.png", "icon-512.png", "index.html", "manifest.json", "saira-condensed-latin-500-normal.woff2", "saira-condensed-latin-700-normal.woff2", "saira-condensed-latin-800-normal.woff2", "saira-condensed-latin-ext-500-normal.woff2", "saira-condensed-latin-ext-700-normal.woff2", "saira-condensed-latin-ext-800-normal.woff2", "three.min.js"];
self.addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.addAll(F)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('kanyon-') && n !== C).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const k = r.clone(); e.waitUntil(caches.open(C).then(c => c.put(e.request, k))); } return r; }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
