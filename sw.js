/* XM-DMW 个人站 · 离线兜底
 * GitHub Pages 偶尔连接失败时，已访问过的页面和资源可以从缓存打开。
 * 策略：所有同源 GET 都网络优先、缓存兜底（在线时拿到最新文件，断网时用缓存）。
 */
const CACHE = 'xm-dmw-site-20270102-v17-projectcard';
const PRECACHE = [
  './',
  './index.html',
  './style.css',
  './main.js',
  './projects/xingyun.html',
  './projects/xingyun-file.html',
  './projects/xingyun-file.css',
  './projects/xingyun-file.js',
  './projects/xingyun-core.js',
  './projects/xingyun-campus/index.html',
  './projects/xingyun-campus/YangShi.css',
  './projects/xingyun-campus/JiaoHu.js',
  './projects/xingyun-campus/static-api.js',
  './projects/xingyun-campus/ChangJing.html',
  './projects/xingyun-campus/data.dat',
  './projects/xingyun-campus/liushui.json',
  './projects/projects.css',
  './projects/projects.js',
  './projects/gameboost.html',
  './projects/campus-run.html',
  './projects/zongce.html',
  './projects/xinxiang.html',
  './projects/saitour.html',
  './zongce/index.html',
  './assets/logo.svg',
  './assets/project-01.svg',
  './assets/project-02.svg',
  './assets/project-03.svg',
  './assets/project-04.svg',
  './assets/project-05.svg',
  './assets/ad-campus-run.svg',
  './assets/fonts/fonts-b64.json'
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await Promise.allSettled(PRECACHE.map((url) => cache.add(new Request(url, { cache: 'reload' }))));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key.startsWith('xm-dmw-site-') && key !== CACHE).map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      try {
        const fresh = await fetch(request);
        if (fresh && fresh.ok) cache.put(request, fresh.clone());
        return fresh;
      } catch (err) {
        return (await cache.match(request)) || (await cache.match('./index.html')) || Response.error();
      }
    })());
    return;
  }

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const fresh = await fetch(request);
      if (fresh && fresh.ok) cache.put(request, fresh.clone());
      return fresh;
    } catch (err) {
      return (await cache.match(request)) || Response.error();
    }
  })());
});
