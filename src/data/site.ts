// 바깥에 공유하는 링크의 기준 주소.
// 배포된 앱은 어느 주소로 열었든 항상 아래의 한 주소로 링크를 만든다.
// 개발 중에는 지금 열려 있는 주소를 써서 링크를 바로 눌러볼 수 있게 한다.
// 다른 주소로 바꾸려면 .env.local에 VITE_PUBLIC_ORIGIN을 넣는다.
const configured = import.meta.env.VITE_PUBLIC_ORIGIN?.replace(/\/+$/, '');

// 정식 도메인은 https://hymartini.kr 이다. 2026-12-11 현재 그 주소의 인증서가 발급되지 않아 열리지 않으므로,
// 발급될 때까지는 Firebase 기본 주소로 링크를 만든다. 발급되면 아래 주소를 https://hymartini.kr 로 되돌린다.
const DEPLOYED_ORIGIN = 'https://martini-f5709.web.app';

export const PUBLIC_ORIGIN = configured || (import.meta.env.DEV ? location.origin : DEPLOYED_ORIGIN);

// 공유용 링크를 만든다. 예: publicLink('/join/2026-2')
export const publicLink = (path: string) => PUBLIC_ORIGIN + path;
