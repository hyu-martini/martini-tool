import { useEffect, useState, type FormEvent } from 'react';
import { useParams } from 'react-router-dom';
import DepartmentPicker from '../components/DepartmentPicker';
import SelectField from '../components/SelectField';
import { CheckIcon, CopyIcon } from '../components/icons';
import { accountNumber, accountParts } from '../data/accountModel';
import { GENDERS, GRADES } from '../data/colleges';
import { describeError } from '../data/firebase';
import { CONSENT, joinStore, type JoinForm } from '../data/join';

// 안내할 회비나 계좌가 있는지.
const hasPayment = (form: JoinForm) => Boolean(form.fee || form.account);

// 로그인 없이 여는 가입 신청 화면. 운영진이 공유한 링크로 들어온다.
export default function JoinPage() {
  const { semester = '' } = useParams();
  const [form, setForm] = useState<JoinForm | null>(null);
  const [loadError, setLoadError] = useState('');
  const [done, setDone] = useState(false);

  useEffect(() => {
    let stale = false;
    joinStore.getForm(semester)
      .then((value) => { if (!stale) setForm(value); })
      .catch((error) => { if (!stale) setLoadError(describeError(error)); });
    return () => { stale = true; };
  }, [semester]);

  return (
    <div className="app">
      <main className="gate join">
        <div className="gate-brand">
          <img className="gate-logo" src="/logo.png" alt="" width="48" height="48" />
          <strong>마티니 가입신청</strong>
        </div>
        {loadError ? (
          <>
            <h1>신청 화면을 불러오지 못했습니다</h1>
            <p>{loadError}</p>
          </>
        ) : form === null ? (
          <div className="empty" role="status"><p>불러오는 중</p></div>
        ) : !form.open ? (
          <>
            <h1>지금은 가입 신청을 받지 않습니다</h1>
            <p>모집 기간이 아니거나 신청이 마감되었습니다. 궁금한 점은 운영진에게 문의해 주세요.</p>
          </>
        ) : done ? (
          <Done form={form} />
        ) : (
          <ApplyForm form={form} onDone={() => { setDone(true); window.scrollTo(0, 0); }} />
        )}
      </main>
    </div>
  );
}

function ApplyForm({ form, onDone }: { form: JoinForm; onDone: () => void }) {
  const [values, setValues] = useState({ name: '', studentId: '', college: '', department: '', grade: '', gender: '', phone: '' });
  const [agreed, setAgreed] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (key: keyof typeof values) => (e: { target: { value: string } }) => setValues((v) => ({ ...v, [key]: e.target.value }));
  const digits = (key: 'studentId' | 'phone') => (e: { target: { value: string } }) => setValues((v) => ({ ...v, [key]: e.target.value.replace(/\D/g, '') }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await joinStore.apply(form.semester, values);
      onDone();
    } catch (err) {
      setError(describeError(err));
      setBusy(false);
    }
  }

  return (
    <>
      <h1 className="sr-only">마티니 가입 신청</h1>
      {/* 신청 전에도, 새로고침한 뒤에도 회비와 계좌를 볼 수 있게 이름 칸 위에 둔다. */}
      <PaymentCard form={form} />
      <form className="form" onSubmit={submit}>
        <label className="field">
          <span>이름 <em aria-hidden="true">*</em></span>
          <input value={values.name} onChange={set('name')} autoComplete="name" enterKeyHint="next" required maxLength={30} />
        </label>
        <label className="field">
          <span>학번 <em aria-hidden="true">*</em></span>
          <input value={values.studentId} onChange={digits('studentId')} inputMode="numeric" autoComplete="off" enterKeyHint="next" required maxLength={10} placeholder="2026012345" />
        </label>
        <fieldset className="choice">
          <legend>성별 <em aria-hidden="true">*</em></legend>
          <div className="segmented">
            {GENDERS.map((value) => (
              <label key={value}>
                <input type="radio" name="gender" checked={values.gender === value} onChange={() => setValues((v) => ({ ...v, gender: value }))} required />
                <span>{value}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <DepartmentPicker college={values.college} department={values.department} onChange={(value) => setValues((v) => ({ ...v, ...value }))} required />
        <SelectField label="학년" value={values.grade} options={GRADES.map((grade) => ({ value: grade, label: grade }))} onChange={(grade) => setValues((v) => ({ ...v, grade }))} required />
        <label className="field">
          <span>연락처 <em aria-hidden="true">*</em></span>
          <input value={values.phone} onChange={digits('phone')} type="tel" inputMode="numeric" autoComplete="tel-national" enterKeyHint="done" required maxLength={11} placeholder="01012345678" />
        </label>

        <label className="consent">
          <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} required />
          <span>
            <strong>{CONSENT.title} <em aria-hidden="true">*</em></strong>
            {CONSENT.sections.map((section) => (
              <div key={section.heading} className="consent-section">
                <b>{section.heading}</b>
                {section.items && <ul>{section.items.map((item) => <li key={item}>{item}</li>)}</ul>}
                {section.body?.map((line) => <p key={line}>{line}</p>)}
              </div>
            ))}
          </span>
        </label>

        {error && <p className="error" role="alert">{error}</p>}
        <button type="submit" className="button primary" disabled={busy || !agreed}>{busy ? '신청 중' : '가입 신청'}</button>
      </form>
    </>
  );
}

// 신청 완료 화면. 확인 표시와 제목, 입금할 회비와 계좌를 보여준다.
function Done({ form }: { form: JoinForm }) {
  return (
    <section className="done">
      <span className="done-mark" aria-hidden="true"><CheckIcon /></span>
      <h1>신청이 접수되었습니다</h1>
      <PaymentCard form={form} />
    </section>
  );
}

// 입금 안내 카드: 회비, 계좌, 계좌 복사. 신청 화면 맨 위와 완료 화면이 함께 쓴다.
function PaymentCard({ form }: { form: JoinForm }) {
  const [copied, setCopied] = useState(false);
  if (!hasPayment(form)) return null;
  const account = accountParts(form.account);

  async function copy() {
    try {
      await navigator.clipboard.writeText(accountNumber(form.account));
      setCopied(true);
    } catch {
      // 복사 권한이 없으면 화면의 계좌를 직접 보고 입력하면 된다.
    }
  }

  return (
    <div className="done-card">
      {form.fee && (
        <>
          <small>입금할 회비</small>
          <strong>{form.fee}</strong>
        </>
      )}
      {form.account && (
        <>
          {!form.fee && <small>입금 계좌</small>}
          {/* 은행·번호와 예금주를 줄을 나눠 보여준다. 한 줄로 두면 좁은 화면에서 중간에 끊긴다. */}
          <p className={form.fee ? '' : 'solo'}>{[account.bank, account.number].filter(Boolean).join(' ')}</p>
          {account.holder && <small>예금주 {account.holder}</small>}
          <button type="button" className="button primary" onClick={copy}>
            {copied ? <CheckIcon /> : <CopyIcon />}{copied ? '복사했습니다' : '계좌 복사'}
          </button>
        </>
      )}
    </div>
  );
}