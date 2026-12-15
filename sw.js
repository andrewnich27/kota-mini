// Service worker: menyimpan game di perangkat supaya tetap bisa dibuka tanpa internet.
// Halaman game: ambil dari internet dulu (selalu versi terbaru), kalau gagal pakai simpanan.
// Library 3D & online (cdn.jsdelivr.net): versinya dikunci, jadi cukup diunduh sekali.
const CACHE = 'kota-mini-v2';
const CORE = ['./', './main.html', './offline.html'];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(CORE)).catch(() => {}));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key !== CACHE) await caches.delete(key);
    await self.clients.claim();
  })());
});

function remember(request, response) {
  if (response.ok || response.type === 'opaque') {
    const copy = response.clone();
    caches.open(CACHE).then((cache) => cache.put(request, copy));
  }
  return response;
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin === location.origin) {
    if (/\/version\.json$|^\/api\/|^\/unduh\//.test(url.pathname)) return; // cek update, daftar server, unduhan: selalu ke internet
    event.respondWith(
      fetch(request)
        .then((response) => remember(request, response))
        .catch(async () => (await caches.match(request, { ignoreSearch: true }))
          || (request.mode === 'navigate' ? caches.match(/main/.test(url.pathname) ? './main.html' : './') : Response.error()))
    );
  } else if (url.hostname === 'cdn.jsdelivr.net') {
    event.respondWith(caches.match(request).then((hit) => hit || fetch(request).then((response) => remember(request, response))));
  }
});
