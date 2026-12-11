import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import App from './App';
import AuthGate from './auth/AuthGate';
import JoinPage from './pages/JoinPage';
// 가변 글꼴을 글자 묶음별로 나눈 파일이라, 화면에 쓰인 글자만 내려받는다.
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css';
import './styles.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        {/* 가입 신청은 로그인 없이 연다. 나머지는 운영진 로그인 뒤에 있다. */}
        <Route path="/join/:semester" element={<JoinPage />} />
        <Route path="*" element={<AuthGate><App /></AuthGate>} />
      </Routes>
    </BrowserRouter>
  </StrictMode>,
);
