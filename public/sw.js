// 서비스 워커. 연결이 없거나 느릴 때도 앱이 흰 화면 대신 열리게 한다.
//   화면(HTML): 항상 서버에서 새로 받고, 받지 못할 때만 마지막으로 받아 둔 것을 쓴다.
//               그래서 새로 배포한 내용이 서비스 워커 때문에 늦게 보이는 일이 없다.
//   /assets/ 아래 파일(스크립트, 스타일, 글꼴): 이름에 내용의 지문이 들어 있어 바뀌지 않으므로 받아 둔 것을 먼저 쓴다.
//   그 밖의 같은 주소 파일(아이콘 등): 서버 우선, 안 되면 받아 둔 것.
// 로그인이나 자료 요청(Firebase)처럼 다른 주소로 가는 요청은 건드리지 않는다.
const CACHE = 'martini-tool-v1';
const SHELL = '/index.html';

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.add(new Request(SHELL, { cache: 'reload' }))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

async function networkFirst(request, fallbackKey) {
  const cache = await caches.open(CACHE);
  try {
    const response = await fetch(request);
    if (response.ok) cache.put(fallbackKey ?? request, response.clone());
    return response;
  } catch (error) {
    const cached = await cache.match(fallbackKey ?? request);
    if (cached) return cached;
    throw error;
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) cache.put(request, response.clone());
  return response;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(networkFirst(request, SHELL));
  } else if (url.pathname.startsWith('/assets/')) {
    event.respondWith(cacheFirst(request));
  } else {
    event.respondWith(networkFirst(request));
  }
});
