import { useState, type FormEvent } from 'react';

interface Props {
  // 이름·학번이면 부원, 이메일·비밀번호면 운영진으로 들어간다. 판단과 처리는 AuthGate가 한다.
  onLogin: (first: string, second: string) => Promise<void>;
  busy: boolean;
  error: string;
}

export const looksLikeEmail = (value: string) => value.includes('@');

// 앱의 첫 화면. 부원은 이름과 학번을 넣고 들어온다.
// 운영진은 같은 칸에 이메일과 비밀번호를 넣는다. 이름 칸에 이메일을 넣으면 학번 칸의 글자가 가려진다.
export default function LoginPage({ onLogin, busy, error }: Props) {
  const [first, setFirst] = useState('');
  const [second, setSecond] = useState('');
  const staff = looksLikeEmail(first);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!busy) void onLogin(first, second);
  }

  return (
    <div className="app">
      <main className="login">
        <div className="login-glow" aria-hidden="true" />

        <header className="login-brand">
          <img src="/icon-192.png" alt="" width="84" height="84" />
          <h1>마티니</h1>
          <p lang="en">Hanyang ERICA Cocktail Club</p>
        </header>

        <form className="login-form" onSubmit={submit}>
          {/* 두 칸을 한 덩어리로 묶는다. 라벨은 칸 안 왼쪽에 둔다. */}
          <div className="login-fields">
            <label>
              <span>이름</span>
              <input
                value={first}
                onChange={(e) => setFirst(e.target.value)}
                autoComplete={staff ? 'username' : 'name'}
                autoCapitalize="none"
                enterKeyHint="next"
                required
                maxLength={100}
              />
            </label>
            <label>
              <span>학번</span>
              <input
                value={second}
                onChange={(e) => setSecond(e.target.value)}
                type={staff ? 'password' : 'text'}
                inputMode={staff ? undefined : 'numeric'}
                autoComplete={staff ? 'current-password' : 'off'}
                enterKeyHint="go"
                required
                maxLength={100}
              />
            </label>
          </div>
          {error && <p className="error" role="alert">{error}</p>}
          <button type="submit" className="button primary" disabled={busy}>{busy ? '확인 중' : '들어가기'}</button>
        </form>

        <footer className="login-foot">한양대학교 ERICA 칵테일 동아리</footer>
      </main>
    </div>
  );
}
