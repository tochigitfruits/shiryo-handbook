/* オフライン対応：アプリ本体とデータを端末に保存。データは通信できるときに裏で更新する。 */
const CACHE = 'shiryo-v3';
const ASSETS = ['./', 'index.html', 'style.css', 'common.js', 'app.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png',
  'data/qa.json', 'data/subsidies.json', 'data/sources.json', 'data/varieties.json', 'data/quiz.json', 'data/fertilizer.json', 'data/meta.json', 'data/municipal.json', 'data/games.json', 'vendor/qrcode.js',
  'admin.html', 'review.html'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(async c => {
    const hit = await c.match(req, { ignoreSearch: true });
    const net = fetch(req).then(r => { if (r.ok) c.put(req, r.clone()); return r; }).catch(() => null);
    if (hit) { e.waitUntil(net); return hit; }
    const r = await net;
    return r || (req.mode === 'navigate' ? c.match('index.html') : Response.error());
  }));
});
