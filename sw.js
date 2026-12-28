/* オフライン対応：アプリ本体とデータを端末に保存。データは通信できるときに裏で更新する。 */
const CACHE = 'shiryo-v244';
const ASSETS = ['./', 'index.html', 'style.css', 'common.js', 'consult_calc.js', 'farm.js', 'story.js', 'kouryu.js', 'asobu.js', 'kentei_q.js', 'kentei.js', 'boki.css', 'boki_q.js', 'boki.js', 'koufukin_q.js', 'koufukin.js', 'jusei_q.js', 'jusei.js', 'echo.js', 'machine.js', 'weeds.js', 'app.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png', 'icons/favicon-32.png', 'favicon.ico', 'img/cow-1.png', 'img/cow-2.png', 'img/cow-3.png', 'img/cow-4.png', 'img/cow-5.png',
  'data/qa.json', 'data/subsidies.json', 'data/sources.json', 'data/varieties.json', 'data/quiz.json', 'data/quiz_gen.json', 'data/quiz_ext.json', 'data/fertilizer.json', 'data/meta.json', 'data/municipal.json', 'data/games.json', 'data/farm.json', 'data/care.json', 'data/assets.json', 'data/machines.json', 'data/story.json', 'data/weeds.json', 'vendor/qrcode.js', 'vendor/jsQR.js',
  'games/game_buta.html', 'games/game_cheese.html', 'games/game_houboku.html', 'games/game_makiba.html', 'games/game_pairs.html', 'games/game_taihi.html', 'games/game_ushi.html', 'games/game_wagyu.html', 'games/labs_common.css', 'games/labs_common.js', 'games/chikusan_art.js', 'games/img/pairs/back.webp', 'games/img/pairs/berkshire.webp', 'games/img/pairs/corn.webp', 'games/img/pairs/duroc.webp', 'games/img/pairs/f1.webp', 'games/img/pairs/grass.webp', 'games/img/pairs/holstein.webp', 'games/img/pairs/jersey.webp', 'games/img/pairs/landrace.webp', 'games/img/pairs/lwd.webp', 'games/img/pairs/slick.webp', 'games/img/pairs/wagyu.webp', 'games/img/pairs/wcs.webp', 'games/img/pairs/yorkshire.webp',
  'admin.html', 'review.html'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// 通信できるときは常に最新を取りに行き（取れたら保存）、圏外・失敗時だけ保存した版を使う
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  if (req.headers.has('range') || /\.mp4$/.test(new URL(req.url).pathname)) return;   // 動画は端末に保存せず、そのまま通信で再生する
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    try {
      const r = await fetch(req, { cache: 'no-cache' });
      if (r.ok) c.put(req, r.clone());
      return r;
    } catch (err) {
      return (await c.match(req, { ignoreSearch: true })) || (req.mode === 'navigate' ? c.match('index.html') : Response.error());
    }
  })());
});
