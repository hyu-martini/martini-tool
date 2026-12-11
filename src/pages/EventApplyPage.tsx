import { useEffect, useState, type FormEvent } from 'react';
import { useParams } from 'react-router-dom';
import type { MemberSession } from '../auth/memberSession';
import PageHeader from '../components/PageHeader';
import { CalendarIcon, CheckIcon, ChevronIcon, CloseIcon, CopyIcon, PinIcon, UsersIcon, WalletIcon } from '../components/icons';
import { accountNumber } from '../data/accountModel';
import { describeError } from '../data/firebase';
import { canCancel, EVENT_CONSENT, eventStatus, eventStore, formatWhen, STATUS_LABEL, TYPE_LABEL, type ApplicantInput, type ClubEvent, type EventApplication } from '../data/events';

// 저장된 계좌 한 줄("국민 123-45-678901 (예금주 홍길동)")을 은행·번호·예금주로 나눈다. 형식이 다르면 통째로 보여준다.
function accountParts(text: string): { bank: string; number: string; holder: string } {
  const number = text.match(/\d[\d-]{4,}\d/)?.[0];
  if (!number) return { bank: '', number: text.trim(), holder: '' };
  return {
    bank: text.slice(0, text.indexOf(number)).trim(),
    number,
    holder: text.match(/예금주\s*([^)]+)/)?.[1].trim() ?? '',
  };
}

// 로그인 없이 여는 행사 신청 화면. 운영진이 공유한 링크로 들어온다.
// 위에는 행사 안내(유형·상태, 제목, 일시·장소·참가비·정원, 활동 안내, 신청과 취소 기한)를,
// 아래에는 신청 카드를 둔다. 신청을 마치면 입금 계좌가 담긴 신청 내역 카드로 바뀐다.
// 부원 화면의 행사 탭에서도 같은 화면을 쓴다(member를 준다). 이때는 로그인한 이름과 학번으로 바로 신청·취소하고,
// 이미 신청한 행사는 신청 내역부터 보여준다.
export default function EventApplyPage({ member }: { member?: MemberSession }) {
  const params = useParams();
  const semester = member ? member.semester : params.semester ?? '';
  const id = params.id ?? '';
  const me = member ? { name: member.name, studentId: member.studentId } : null;
  // 부원 화면에서만 읽는 내 신청 (입금 확인 여부를 보여준다)
  const [mine, setMine] = useState<EventApplication | null>(null);
  // 지금 신청한 인원. 알 수 없으면 null이고 정원만 보여준다.
  const [count, setCount] = useState<number | null>(null);
  // undefined: 불러오는 중, null: 없는 행사이거나 초안
  const [event, setEvent] = useState<ClubEvent | null | undefined>(undefined);
  const [loadError, setLoadError] = useState('');
  // apply: 안내와 신청, applied: 신청 완료, cancel: 취소 입력, cancelled: 취소 완료
  const [view, setView] = useState<'apply' | 'applied' | 'cancel' | 'cancelled'>('apply');
  const [applicant, setApplicant] = useState<ApplicantInput>(me ?? { name: '', studentId: '' });
  const go = (next: typeof view) => { setView(next); window.scrollTo(0, 0); };

  useEffect(() => {
    let stale = false;
    (async () => {
      const value = await eventStore.get(semester, id);
      // 내 신청 여부는 못 읽어도 행사 안내는 보여준다.
      const applied = value && member ? await eventStore.myApplication(value, member.studentId).catch(() => null) : null;
      const applicants = value ? await eventStore.appliedCount(value) : null;
      if (stale) return;
      setCount(applicants);
      setMine(applied);
      if (applied) setView('applied');
      setEvent(value);
    })().catch((error) => { if (!stale) setLoadError(describeError(error)); });
    return () => { stale = true; };
  }, [semester, id, member?.studentId]);

  // 부원 화면: 신청·취소한 뒤 내 신청을 다시 읽는다.
  async function afterApply(input: ApplicantInput) {
    setApplicant(input);
    if (event) setCount(await eventStore.appliedCount(event));
    if (member && event) setMine(await eventStore.myApplication(event, member.studentId).catch(() => null));
    go('applied');
  }

  const status = event ? eventStatus(event) : null;
  const heading = !loadError && !!event && status !== 'draft';

  const body = (
      <main className={`gate join ${member ? 'ev-member' : ''}`}>
        <div className="gate-brand ev-brand">
          <img className="gate-logo" src="/logo.png" alt="" width="48" height="48" />
          {/* 로고 옆에 유형·상태와 제목을 둔다. 행사 안내, 신청 내역, 취소 화면이 모두 같은 머리를 쓴다. */}
          {heading && event && status && (
            <div className="ev-title">
              <div className="ev-head">
                <span className="ev-eyebrow">{TYPE_LABEL[event.type]}</span>
                <span className={`ev-status ${status === 'open' ? 'on' : ''}`}>{STATUS_LABEL[status]}</span>
              </div>
              <h1>{event.title}</h1>
            </div>
          )}
        </div>
        {loadError ? (
          <>
            <h1>신청 화면을 불러오지 못했습니다</h1>
            <p>{loadError}</p>
          </>
        ) : event === undefined ? (
          <div className="empty" role="status"><p>불러오는 중</p></div>
        ) : !event || status === 'draft' ? (
          <>
            <h1>행사를 찾을 수 없습니다</h1>
            <p>링크가 바뀌었거나 아직 공개되지 않은 행사입니다. 운영진에게 문의해 주세요.</p>
          </>
        ) : view === 'applied' ? (
          <section className="ev-card center">
            <span className="ev-mark"><CheckIcon /></span>
            <span className="ev-eyebrow">신청 내역</span>
            <h2>신청이 접수되었습니다</h2>
            {mine && event.fee && <div><span className={`ev-status ${mine.paid ? 'on' : ''}`}>{mine.paid ? '입금 확인' : '입금 전'}</span></div>}
            <p>{applicant.name}님 · {formatWhen(event.startsAt)}{event.location && <><br />{event.location}</>}</p>
            <div className="ev-box">
              {event.fee && <AccountBlock event={event} />}
              <p>정원은 {event.capacity}명이며, 정원을 넘으면 신청 순서대로 대기가 됩니다. 참가 여부는 운영진이 안내합니다.</p>
              <p className="ev-help">{canCancel(event) ? `취소 마감 ${formatWhen(event.cancelUntil)}` : '취소 기한이 지났습니다. 취소가 필요하면 운영진에게 문의해 주세요.'}</p>
            </div>
            {canCancel(event) && <button type="button" className="button" onClick={() => go('cancel')}>신청 취소</button>}
          </section>
        ) : view === 'cancelled' ? (
          <section className="ev-card center">
            <span className="ev-mark off"><CloseIcon /></span>
            <span className="ev-eyebrow">신청 내역</span>
            <h2>신청을 취소했습니다</h2>
            <p>{applicant.name}님 · {formatWhen(event.startsAt)}</p>
            <div className="ev-box">
              <p>{event.fee && '참가비를 이미 입금했다면 운영진에게 환불을 요청해 주세요. '}다시 참가하려면 새로 신청해야 하며, 순서는 맨 뒤가 됩니다.</p>
            </div>
            {status === 'open' && <button type="button" className="button" onClick={() => go('apply')}>행사 안내로 돌아가기</button>}
          </section>
        ) : view === 'cancel' ? (
          <section className="ev-card">
            <span className="ev-eyebrow">행사 신청</span>
            <h2>신청 취소</h2>
            {me ? (
              <>
                <p className="ev-note">{me.name}님의 신청을 취소할까요? 다시 신청하면 순서가 맨 뒤가 됩니다. {formatWhen(event.cancelUntil)}까지 취소할 수 있습니다.</p>
                <MemberCancel event={event} me={me} onDone={() => { setMine(null); void eventStore.appliedCount(event).then(setCount); go('cancelled'); }} onBack={() => go('applied')} />
              </>
            ) : (
              <>
                <p className="ev-note">신청할 때 쓴 이름과 학번을 입력해 주세요. {formatWhen(event.cancelUntil)}까지 취소할 수 있습니다.</p>
                <CancelForm event={event} initial={applicant} onDone={(input) => { setApplicant(input); void eventStore.appliedCount(event).then(setCount); go('cancelled'); }} onBack={() => go('apply')} />
              </>
            )}
          </section>
        ) : (
          <>
            <ul className="ev-facts">
              <li><CalendarIcon /><span>{formatWhen(event.startsAt)}<small>종료 {formatWhen(event.endsAt)}</small></span></li>
              {event.location && <li><PinIcon /><span>{event.location}</span></li>}
              <li><WalletIcon /><span>{event.fee || '참가비 없음'}</span></li>
              <li><UsersIcon /><span>{count === null ? '' : `${count} / `}{event.capacity}명<small>정원을 넘으면 신청 순서대로 대기가 됩니다</small></span></li>
            </ul>
            <section className="ev-section">
              <h2>활동 안내</h2>
              <p className="ev-text">{event.description || '별도 준비물 안내가 없습니다.'}</p>
            </section>
            <section className="ev-section">
              <h2>신청과 취소</h2>
              <dl className="ev-dates">
                <div><dt>신청 시작</dt><dd>{formatWhen(event.opensAt)}</dd></div>
                <div><dt>신청 마감</dt><dd>{formatWhen(event.closesAt)}</dd></div>
                <div><dt>취소 마감</dt><dd>{formatWhen(event.cancelUntil)}</dd></div>
              </dl>
            </section>
            <section className="ev-card" aria-labelledby="apply-title">
              <span className="ev-eyebrow">행사 신청</span>
              <h2 id="apply-title">{status === 'open' ? '참가 신청' : status && STATUS_LABEL[status]}</h2>
              {status === 'open' ? (
                <ApplyForm event={event} me={me} onDone={(input) => void afterApply(input)} />
              ) : (
                <p className="ev-note" role="status">
                  {status === 'scheduled' && `${formatWhen(event.opensAt)}부터 신청할 수 있습니다.`}
                  {status === 'closed' && '신청이 마감되었습니다. 궁금한 점은 운영진에게 문의해 주세요.'}
                  {status === 'completed' && '진행이 끝난 행사입니다.'}
                  {status === 'cancelled' && '취소된 행사입니다. 이미 입금했다면 운영진에게 문의해 주세요.'}
                </p>
              )}
            </section>
            {!member && canCancel(event) && (
              <button type="button" className="button quiet" onClick={() => go('cancel')}>이미 신청했다면 · 신청 취소</button>
            )}
          </>
        )}
      </main>
  );

  if (!member) return <div className="app">{body}</div>;
  return (
    <>
      <PageHeader title="행사" back={{ to: '/events', label: '행사 목록' }} />
      {body}
    </>
  );
}

// 부원 화면의 취소: 로그인한 이름과 학번으로 바로 취소한다.
function MemberCancel({ event, me, onDone, onBack }: { event: ClubEvent; me: ApplicantInput; onDone: () => void; onBack: () => void }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function cancel() {
    setBusy(true);
    setError('');
    try {
      await eventStore.cancel(event, me);
      onDone();
    } catch (err) {
      setError(describeError(err));
      setBusy(false);
    }
  }

  return (
    <div className="form">
      {error && <p className="error" role="alert">{error}</p>}
      <button type="button" className="button danger" onClick={() => void cancel()} disabled={busy}>{busy ? '취소하는 중' : '신청 취소'}</button>
      <button type="button" className="button" onClick={onBack} disabled={busy}>돌아가기</button>
    </div>
  );
}

// 본인이 직접 취소한다. 신청 내용을 읽을 권한이 없으므로 이름과 학번이 신청과 같은지는 서버가 확인한다.
function CancelForm({ event, initial, onDone, onBack }: { event: ClubEvent; initial: ApplicantInput; onDone: (input: ApplicantInput) => void; onBack: () => void }) {
  const [values, setValues] = useState(initial);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await eventStore.cancel(event, values);
      onDone({ name: values.name.trim(), studentId: values.studentId });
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

function ApplyForm({ event, me, onDone }: { event: ClubEvent; me: ApplicantInput | null; onDone: (input: ApplicantInput) => void }) {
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
function AccountBlock({ event }: { event: ClubEvent }) {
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
