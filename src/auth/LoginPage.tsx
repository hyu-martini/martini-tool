import { useEffect, useRef, useState, type FormEvent } from 'react';
import Typed from '../components/Typed';

interface Props {
  // 이름·학번이면 부원, 이메일·비밀번호면 운영진으로 들어간다. 판단과 처리는 AuthGate가 한다.
  onLogin: (first: string, second: string) => Promise<void>;
  busy: boolean;
  error: string;
}

export const looksLikeEmail = (value: string) => value.includes('@');

// 앱의 첫 화면. 한 번에 하나씩 묻는다.
//   1단계: "이름을 입력해 주세요". 이름을 넣고 엔터(또는 아래 버튼)를 누르면 다음으로 넘어가기만 한다.
//   2단계: "학번을 입력해 주세요". 문장이 쳐지는 것과 함께 이름 칸 아래로 학번 칸이 펼쳐진다. 넣고 엔터를 누르면 그때 검사하고 들어간다.
// 이름만으로는 아무것도 검사하지 않는다. 검사는 학번까지 다 넣은 뒤 한 번만 한다.
// 운영진은 같은 칸에 이메일과 비밀번호를 넣는다. 이름 칸에 이메일을 넣으면 학번 칸의 글자가 가려진다.
// 화면 맨 아래의 큰 버튼은 키보드가 올라오면 키보드 바로 위로 따라 올라온다.
export default function LoginPage({ onLogin, busy, error }: Props) {
  const [first, setFirst] = useState('');
  const [second, setSecond] = useState('');
  const [step, setStep] = useState<1 | 2>(1);
  // 안내 문장을 어느 단계까지 치기 시작했는지. 문장이 쳐지기 시작할 때 그 단계의 입력칸도 함께 나타난다.
  const [typed, setTyped] = useState<0 | 1 | 2>(0);
  const main = useRef<HTMLElement>(null);
  const secondInput = useRef<HTMLInputElement>(null);
  const staff = looksLikeEmail(first);
  const ready = first.trim() !== '' && (step === 1 || second !== '');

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
    if (busy || !ready) return;
    if (step === 1) {
      setStep(2);
      // 학번 칸은 접힌 채로 이미 화면에 있다. 누른 그 순간에 바로 옮겨야 폰의 키보드가 내려가지 않는다.
      secondInput.current?.focus();
      return;
    }
    void onLogin(first, second);
  }

  return (
    <div className="app">
      <main className="login" ref={main}>
        <form className="login-body" id="login-form" onSubmit={submit}>
          <div className="login-brand">
            <img src="/logo.png" alt="" width="34" height="26" />
            <strong lang="en">Martini</strong>
          </div>

          {/* 안내 문장은 타이핑하듯 나타난다. 단계가 바뀌면 지우고 다시 친다. */}
          <Typed text={step === 1 ? '이름을 입력해 주세요' : '학번을 입력해 주세요'} delay={step === 1 ? 300 : 80} onStart={() => setTyped(step)} />

          {/* 이름 칸. 첫 문장이 쳐지기 시작할 때 함께 펼쳐진다. */}
          <div className={`reveal ${typed >= 1 ? 'open' : ''}`} aria-hidden={typed < 1}>
            <div>
          <label className="float-field">
            <input
              value={first}
              onChange={(e) => setFirst(e.target.value)}
              placeholder=" "
              autoComplete={staff ? 'username' : 'name'}
              autoCapitalize="none"
              enterKeyHint="next"
              tabIndex={typed >= 1 ? 0 : -1}
              required
              maxLength={100}
            />
            <span>이름</span>
          </label>
            </div>
          </div>

          {/* 학번 칸. 1단계에서는 접혀 있고 누를 수 없다. 2단계의 문장이 쳐지기 시작할 때 함께 아래로 펼쳐진다. */}
          <div className={`reveal ${typed === 2 ? 'open' : ''}`} aria-hidden={typed < 2}>
            <div>
              <label className="float-field">
                <input
                  ref={secondInput}
                  value={second}
                  onChange={(e) => setSecond(e.target.value)}
                  placeholder=" "
                  type={staff ? 'password' : 'text'}
                  inputMode={staff ? undefined : 'numeric'}
                  autoComplete={staff ? 'current-password' : 'off'}
                  enterKeyHint="go"
                  tabIndex={step === 1 ? -1 : 0}
                  required={step === 2}
                  maxLength={100}
                />
                <span>학번</span>
              </label>
            </div>
          </div>
          {error && <p className="error" role="alert">{error}</p>}
        </form>

        <div className="login-cta">
          <button type="submit" form="login-form" className="button primary" disabled={busy || !ready}>
            {busy ? '확인 중' : step === 1 ? '다음' : '시작하기'}
          </button>
        </div>
      </main>
    </div>
  );
}
