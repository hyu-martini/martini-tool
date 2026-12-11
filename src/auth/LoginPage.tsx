import { useState, type FormEvent } from 'react';
import { sendPasswordResetEmail, signInWithEmailAndPassword } from 'firebase/auth';
import { describeError, getAuthInstance } from '../data/firebase';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setInfo('');
    try {
      await signInWithEmailAndPassword(getAuthInstance(), email.trim(), password);
    } catch (err) {
      setError(describeError(err));
      setBusy(false);
    }
  }

  async function reset() {
    setError('');
    setInfo('');
    try {
      await sendPasswordResetEmail(getAuthInstance(), email.trim());
      setInfo('비밀번호 재설정 메일을 보냈습니다. 메일함을 확인해 주세요.');
    } catch (err) {
      setError(describeError(err));
    }
  }

  return (
    <div className="app">
      <main className="gate">
        <img className="gate-logo" src="/logo.png" alt="" width="48" height="48" />
        <h1>마티니 운영</h1>
        <p>운영진 계정으로 로그인해 주세요.</p>
        <form className="form" onSubmit={submit}>
          <label className="field">
            <span>이메일</span>
            <input type="email" inputMode="email" autoComplete="username" enterKeyHint="next" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <label className="field">
            <span>비밀번호</span>
            <input type="password" autoComplete="current-password" enterKeyHint="go" required value={password} onChange={(e) => setPassword(e.target.value)} />
          </label>
          {error && <p className="error" role="alert">{error}</p>}
          {info && <p className="field" role="status"><small>{info}</small></p>}
          <button type="submit" className="button primary" disabled={busy}>{busy ? '로그인 중' : '로그인'}</button>
          <button type="button" className="button quiet" onClick={reset}>비밀번호 재설정 메일 받기</button>
        </form>
      </main>
    </div>
  );
}
