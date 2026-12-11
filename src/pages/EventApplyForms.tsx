// 행사 신청 화면(EventApplyPage.tsx)의 입력 부분: 신청, 취소(부원 화면용과 이름·학번 입력용), 입금 계좌 안내.
import { useState, type FormEvent } from 'react';
import { ChevronIcon, CopyIcon } from '../components/icons';
import { accountNumber, accountParts } from '../data/accountModel';
import { describeError } from '../data/firebase';
import { EVENT_CONSENT, eventStore, type ApplicantInput, type ClubEvent } from '../data/events';

// 부원 화면의 취소: 로그인한 이름과 학번으로 바로 취소한다.
export function MemberCancel({ event, me, paid, label, onDone, onBack }: { event: ClubEvent; me: ApplicantInput; paid: boolean; label: string; onDone: (result: { refund: boolean }) => void; onBack: () => void }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function cancel() {
    setBusy(true);
    setError('');
    try {
      onDone(await eventStore.cancel(event, me, paid));
    } catch (err) {
      setError(describeError(err));
      setBusy(false);
    }
  }

  return (
    <div className="form">
      {error && <p className="error" role="alert">{error}</p>}
      <button type="button" className="button danger" onClick={() => void cancel()} disabled={busy}>{busy ? '취소하는 중' : label}</button>
      <button type="button" className="button" onClick={onBack} disabled={busy}>돌아가기</button>
    </div>
  );
}

// 본인이 직접 취소한다. 신청 내용을 읽을 권한이 없으므로 이름과 학번이 신청과 같은지는 서버가 확인한다.
export function CancelForm({ event, initial, onDone, onBack }: { event: ClubEvent; initial: ApplicantInput; onDone: (input: ApplicantInput, result: { refund: boolean }) => void; onBack: () => void }) {
  const [values, setValues] = useState(initial);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const result = await eventStore.cancel(event, values);
      onDone({ name: values.name.trim(), studentId: values.studentId }, result);
    } catch (err) {
      setError(describeError(err));
      setBusy(false);
    }
  }

  return (
    <form className="form" onSubmit={submit}>
      <label className="field">
        <span>이름 <em aria-hidden="true">*</em></span>
        <input value={values.name} onChange={(e) => setValues((v) => ({ ...v, name: e.target.value }))} autoComplete="name" enterKeyHint="next" required maxLength={30} />
      </label>
      <label className="field">
        <span>학번 <em aria-hidden="true">*</em></span>
        <input value={values.studentId} onChange={(e) => setValues((v) => ({ ...v, studentId: e.target.value.replace(/\D/g, '') }))} inputMode="numeric" autoComplete="off" enterKeyHint="done" required maxLength={10} />
      </label>
      {error && <p className="error" role="alert">{error}</p>}
      <button type="submit" className="button danger" disabled={busy}>{busy ? '취소하는 중' : '신청 취소'}</button>
      <button type="button" className="button" onClick={onBack} disabled={busy}>돌아가기</button>
    </form>
  );
}

export function ApplyForm({ event, me, onDone }: { event: ClubEvent; me: ApplicantInput | null; onDone: (input: ApplicantInput) => void }) {
  const [values, setValues] = useState({ name: '', studentId: '' });
  const [agreed, setAgreed] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await eventStore.apply(event, me ?? values);
      onDone(me ?? { name: values.name.trim(), studentId: values.studentId });
    } catch (err) {
      setError(describeError(err));
      setBusy(false);
    }
  }

  // 부원 화면: 로그인한 정보로 신청하므로 입력 칸 없이 바로 신청한다.
  if (me) {
    return (
      <form className="form" onSubmit={submit}>
        <p className="ev-note"><strong>{me.name}</strong>님({me.studentId})의 부원 정보로 신청합니다.</p>
        {error && <p className="error" role="alert">{error}</p>}
        <button type="submit" className="button primary" disabled={busy}>{busy ? '신청 중' : <>신청하기<ChevronIcon /></>}</button>
      </form>
    );
  }

  return (
    <form className="form" onSubmit={submit}>
      <label className="field">
        <span>이름 <em aria-hidden="true">*</em></span>
        <input value={values.name} onChange={(e) => setValues((v) => ({ ...v, name: e.target.value }))} autoComplete="name" enterKeyHint="next" required maxLength={30} />
        <small>부원 명부에 등록된 이름과 같아야 합니다.</small>
      </label>
      <label className="field">
        <span>학번 <em aria-hidden="true">*</em></span>
        <input value={values.studentId} onChange={(e) => setValues((v) => ({ ...v, studentId: e.target.value.replace(/\D/g, '') }))} inputMode="numeric" autoComplete="off" enterKeyHint="done" required maxLength={10} placeholder="2026012345" />
      </label>

      <label className="consent">
        <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} required />
        <span>
          <strong>{EVENT_CONSENT.title} <em aria-hidden="true">*</em></strong>
          <ul>{EVENT_CONSENT.items.map((item) => <li key={item}>{item}</li>)}</ul>
        </span>
      </label>

      {error && <p className="error" role="alert">{error}</p>}
      <button type="submit" className="button primary" disabled={busy || !agreed}>{busy ? '신청 중' : <>신청하기<ChevronIcon /></>}</button>
    </form>
  );
}

// 신청 내역 카드의 입금 계좌. 은행과 예금주, 계좌번호, 참가비를 따로 보여주고 번호를 복사할 수 있다.
export function AccountBlock({ event }: { event: ClubEvent }) {
  const [copied, setCopied] = useState(false);
  const account = accountParts(event.account);

  async function copy() {
    try {
      await navigator.clipboard.writeText(accountNumber(event.account));
      setCopied(true);
    } catch {
      // 복사 권한이 없으면 화면의 계좌를 직접 보고 입력하면 된다.
    }
  }

  if (!event.account) return <p>참가비 <strong>{event.fee}</strong></p>;
  return (
    <div className="ev-account">
      <h3>입금 계좌</h3>
      {(account.bank || account.holder) && <p>{[account.bank, account.holder].filter(Boolean).join(' | ')}</p>}
      <p className="ev-number">{account.number}</p>
      <p>참가비 <strong>{event.fee}</strong></p>
      <button type="button" className="button small" onClick={copy}><CopyIcon />{copied ? '복사했습니다' : '계좌번호 복사'}</button>
    </div>
  );
}
