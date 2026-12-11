import { StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import AuthGate from './auth/AuthGate';
import { BootSplash, ChunkBoundary, lazyPage } from './components/lazyPage';
import OfflineNotice from './components/OfflineNotice';
// 가변 글꼴을 글자 묶음별로 나눈 파일이라, 화면에 쓰인 글자만 내려받는다.
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css';
import './styles.css';
import { syncThemeColor } from './data/theme';

// 운영진 화면, 가입 신청, 행사 신청은 각각 따로 받는다. 가입 신청만 여는 사람이 운영진 화면의 코드까지 받지 않는다.
const App = lazyPage(() => import('./App'));
const JoinPage = lazyPage(() => import('./pages/JoinPage'));
const EventApplyPage = lazyPage(() => import('./pages/EventApplyPage'));

// 테마(밝게·어둡게)를 적용하고, 기기 상단 알림바 색을 앱 배경색과 같게 맞춘다. 자세한 것은 data/theme.ts.
syncThemeColor();

// 핀치 확대를 막는다. iOS Safari는 뷰포트의 user-scalable=no를 따르지 않아 제스처 이벤트를 직접 취소한다.
// (더블탭 확대와 다른 브라우저의 핀치는 styles.css의 touch-action이 막는다.)
for (const type of ['gesturestart', 'gesturechange', 'gestureend']) {
  document.addEventListener(type, (event) => event.preventDefault(), { passive: false });
}
// 스타일 파일이 스크립트보다 늦게 도착할 수 있어 로드가 끝난 뒤 한 번 더 맞춘다.
window.addEventListener('load', syncThemeColor);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <OfflineNotice />
    <BrowserRouter>
      <ChunkBoundary>
      <Suspense fallback={<BootSplash />}>
      <Routes>
        {/* 가입 신청과 행사 신청은 로그인 없이 연다. 나머지는 운영진 로그인 뒤에 있다. */}
        <Route path="/join/:semester" element={<JoinPage />} />
        <Route path="/event/:semester/:id" element={<EventApplyPage />} />
        <Route path="*" element={<AuthGate><App /></AuthGate>} />
      </Routes>
      </Suspense>
      </ChunkBoundary>
    </BrowserRouter>
  </StrictMode>,
);

// 서비스 워커(public/sw.js)를 등록한다. 연결이 없을 때도 앱이 열리게 하는 용도이고, 배포본에서만 쓴다.
// 개발 중에는 받아 둔 파일이 고친 내용을 가리지 않도록 등록하지 않는다.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('/sw.js').catch(() => { /* 등록하지 못해도 앱은 그대로 쓴다 */ }); });
}
