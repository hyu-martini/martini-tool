import { useEffect, useRef, useState, type FormEvent } from 'react';

interface Props {
  // 이름·학번이면 부원, 이메일·비밀번호면 운영진으로 들어간다. 판단과 처리는 AuthGate가 한다.
  onLogin: (first: string, second: string) => Promise<void>;
  busy: boolean;
  error: string;
}

export const looksLikeEmail = (value: string) => value.includes('@');

// 앱의 첫 화면. 부원은 이름과 학번을 넣고 들어온다.
// 운영진은 같은 칸에 이메일과 비밀번호를 넣는다. 이름 칸에 이메일을 넣으면 학번 칸의 글자가 가려진다.
//
// 구성: 왼쪽 위 작은 브랜드, 큰 안내 문장, 칸 이름이 안에서 위로 올라가는 입력 두 칸,
// 화면 맨 아래에 붙은 큰 버튼. 키보드가 올라오면 버튼이 키보드 바로 위로 따라 올라온다.
export default function LoginPage({ onLogin, busy, error }: Props) {
  const [first, setFirst] = useState('');
  const [second, setSecond] = useState('');
  const main = useRef<HTMLElement>(null);
  const staff = looksLikeEmail(first);
  const ready = first.trim() !== '' && second !== '';

  // 화면 높이를 키보드를 뺀 "실제로 보이는 높이"에 맞춘다. 그래야 맨 아래 버튼이 키보드에 가려지지 않는다.
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const fit = () => { if (main.current) main.current.style.height = `${viewport.height}px`; };
    fit();
    viewport.addEventListener('resize', fit);
    return () => viewport.removeEventListener('resize', fit);
  }, []);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!busy && ready) void onLogin(first, second);
  }

  return (
    <div className="app">
      <main className="login" ref={main}>
        <form className="login-body" id="login-form" onSubmit={submit}>
          <div className="login-brand">
            <img src="/logo.png" alt="" width="34" height="26" />
            <strong lang="en">Martini</strong>
          </div>

          <h1>이름과 학번을 입력해 주세요</h1>

          <label className="float-field">
            <input
              value={first}
              onChange={(e) => setFirst(e.target.value)}
              placeholder=" "
              autoComplete={staff ? 'username' : 'name'}
              autoCapitalize="none"
              enterKeyHint="next"
              required
              maxLength={100}
            />
            <span>이름</span>
          </label>
          <label className="float-field">
            <input
              value={second}
              onChange={(e) => setSecond(e.target.value)}
              placeholder=" "
              type={staff ? 'password' : 'text'}
              inputMode={staff ? undefined : 'numeric'}
              autoComplete={staff ? 'current-password' : 'off'}
              enterKeyHint="go"
              required
              maxLength={100}
            />
            <span>학번</span>
          </label>
          {error && <p className="error" role="alert">{error}</p>}
        </form>

        <div className="login-cta">
          <button type="submit" form="login-form" className="button primary" disabled={busy || !ready}>{busy ? '확인 중' : '시작하기'}</button>
        </div>
      </main>
    </div>
  );
}
