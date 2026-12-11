// 바깥에 공유하는 링크의 기준 주소.
// 배포된 앱은 어느 주소로 열었든(martini-f5709.web.app 등) 항상 정식 도메인으로 링크를 만든다.
// 개발 중에는 지금 열려 있는 주소를 써서 링크를 바로 눌러볼 수 있게 한다.
// 다른 주소로 바꾸려면 .env.local에 VITE_PUBLIC_ORIGIN을 넣는다.
const configured = import.meta.env.VITE_PUBLIC_ORIGIN?.replace(/\/+$/, '');

export const PUBLIC_ORIGIN = configured || (import.meta.env.DEV ? location.origin : 'https://hymartini.kr');

// 공유용 링크를 만든다. 예: publicLink('/join/2026-2')
export const publicLink = (path: string) => PUBLIC_ORIGIN + path;
