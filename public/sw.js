// 서비스 워커. 연결이 없거나 느릴 때도 앱이 흰 화면 대신 열리게 한다.
//   화면(HTML): 항상 서버에서 새로 받고, 받지 못할 때만 마지막으로 받아 둔 것을 쓴다.
//               그래서 새로 배포한 내용이 서비스 워커 때문에 늦게 보이는 일이 없다.
//   /assets/ 아래 파일(스크립트, 스타일, 글꼴): 이름에 내용의 지문이 들어 있어 바뀌지 않으므로 받아 둔 것을 먼저 쓴다.
//   그 밖의 같은 주소 파일(아이콘 등): 서버 우선, 안 되면 받아 둔 것.
// 새 버전이 배포되면(받아 온 화면이 받아 둔 것과 다르면) 받아 둔 /assets/ 파일을 비운다.
// 예전 버전의 파일이 기기에 계속 쌓이지 않게 하기 위해서다. 새 버전의 파일은 화면이 뜨면서 다시 받아 둔다.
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

// 받아 둔 /assets/ 파일을 모두 지운다.
async function clearAssets(cache) {
  const keys = await cache.keys();
  await Promise.all(keys.filter((key) => new URL(key.url).pathname.startsWith('/assets/')).map((key) => cache.delete(key)));
}

// freshShell: 화면(HTML) 요청이면 true. 받아 온 화면이 받아 둔 것과 다를 때 예전 파일을 비운다.
async function networkFirst(request, fallbackKey, freshShell = false) {
  const cache = await caches.open(CACHE);
  try {
    const response = await fetch(request);
    if (response.ok) {
      if (freshShell) {
        // 화면이 스크립트를 요청하기 전에 끝나도록, 응답을 돌려주기 전에 비운다.
        const old = await cache.match(fallbackKey ?? request);
        const [before, now] = await Promise.all([old ? old.text() : '', response.clone().text()]);
        if (old && before !== now) await clearAssets(cache);
      }
      cache.put(fallbackKey ?? request, response.clone());
    }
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
  // 없는 파일을 요청하면 서버가 화면(HTML)을 대신 준다. 그것을 스크립트 자리에 받아 두지 않는다.
  const html = (response.headers.get('content-type') ?? '').includes('text/html');
  if (response.ok && !html) cache.put(request, response.clone());
  return response;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(networkFirst(request, SHELL, true));
  } else if (url.pathname.startsWith('/assets/')) {
    event.respondWith(cacheFirst(request));
  } else {
    event.respondWith(networkFirst(request));
  }
});
