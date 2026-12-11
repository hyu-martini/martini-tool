import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import App from './App';
import AuthGate from './auth/AuthGate';
import JoinPage from './pages/JoinPage';
import EventApplyPage from './pages/EventApplyPage';
// 가변 글꼴을 글자 묶음별로 나눈 파일이라, 화면에 쓰인 글자만 내려받는다.
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css';
import './styles.css';

// 기기 상단 알림바가 앱과 이어져 보이도록 알림바 색을 앱 배경색(--bg)과 같게 둔다.
// 밝은·어두운 테마가 바뀌면 따라 바꾼다.
function syncThemeColor() {
  const background = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
  if (background) document.querySelector('meta[name="theme-color"]')?.setAttribute('content', background);
}
syncThemeColor();

// 핀치 확대를 막는다. iOS Safari는 뷰포트의 user-scalable=no를 따르지 않아 제스처 이벤트를 직접 취소한다.
// (더블탭 확대와 다른 브라우저의 핀치는 styles.css의 touch-action이 막는다.)
for (const type of ['gesturestart', 'gesturechange', 'gestureend']) {
  document.addEventListener(type, (event) => event.preventDefault(), { passive: false });
}
// 스타일 파일이 스크립트보다 늦게 도착할 수 있어 로드가 끝난 뒤 한 번 더 맞춘다.
window.addEventListener('load', syncThemeColor);
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', syncThemeColor);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        {/* 가입 신청과 행사 신청은 로그인 없이 연다. 나머지는 운영진 로그인 뒤에 있다. */}
        <Route path="/join/:semester" element={<JoinPage />} />
        <Route path="/event/:semester/:id" element={<EventApplyPage />} />
        <Route path="*" element={<AuthGate><App /></AuthGate>} />
      </Routes>
    </BrowserRouter>
  </StrictMode>,
);
