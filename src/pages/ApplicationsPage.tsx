import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import Sheet from '../components/Sheet';
import { useToast } from '../components/Toast';
import { BackIcon, CheckIcon, ChevronIcon, CopyIcon, UsersIcon } from '../components/icons';
import { describeError } from '../data/firebase';
import { JOIN_CHANGED, joinLink, joinStore, type Application, type JoinForm } from '../data/join';
import { formatPhone } from '../data/members';

// 운영진이 가입 신청을 처리하는 화면: 링크 공유 → 입금 확인 → 수락.
export default function ApplicationsPage() {
  const { semester = '' } = useParams();
  const [form, setForm] = useState<JoinForm | null>(null);
  const [applications, setApplications] = useState<Application[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const [selected, setSelected] = useState<Application | null>(null);
  const [editingForm, setEditingForm] = useState(false);
  const { show, toast } = useToast();

  const reload = useCallback(async () => {
    setLoadError('');
    try {
      const [nextForm, rows] = await Promise.all([joinStore.getForm(semester), joinStore.listApplications(semester)]);
      setForm(nextForm);
      setApplications(rows);
      window.dispatchEvent(new Event(JOIN_CHANGED));
    } catch (error) {
      setLoadError(describeError(error));
    }
  }, [semester]);

  useEffect(() => { void reload(); }, [reload]);

  async function toggleOpen() {
    if (!form) return;
    const next = { ...form, open: !form.open };
    try {
      await joinStore.saveForm(next);
      setForm(next);
      show(next.open ? '신청을 받기 시작했습니다' : '신청을 마감했습니다');
    } catch (error) {
      show(describeError(error));
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(joinLink(semester));
      show('신청 링크를 복사했습니다');
    } catch {
      show('복사하지 못했습니다. 링크를 길게 눌러 복사해 주세요.');
    }
  }

  const waiting = applications?.filter((a) => !a.paid).length ?? 0;

  return (
    <>
      <header className="page-header">
        <Link to="/more" className="back"><BackIcon />더보기</Link>
        <div className="page-title">
          <h1>
            가입 신청
            {applications && <span className="title-count"><span className="sr-only">, 전체 </span>{applications.length}<span className="sr-only">건</span></span>}
          </h1>
          <span className="badge">{semester}학기</span>
        </div>
      </header>

      <main className="content">
        {loadError ? (
          <div className="empty" role="alert">
            <strong>신청 목록을 불러오지 못했습니다</strong>
            <p>{loadError}</p>
            <button type="button" className="button small" onClick={() => void reload()}>다시 시도</button>
          </div>
        ) : !form || !applications ? (
          <div className="empty" role="status"><p>불러오는 중</p></div>
        ) : (
          <>
            <section className="card">
              <div className="switch-row">
                <div className="row-text">
                  <strong>{form.open ? '신청을 받는 중' : '신청 마감'}</strong>
                  <small>{form.open ? '링크를 가진 사람은 누구나 신청할 수 있습니다' : '링크를 열어도 신청할 수 없습니다'}</small>
                </div>
                <button type="button" role="switch" aria-checked={form.open} aria-label="가입 신청 받기" className="switch" onClick={toggleOpen}><span /></button>
              </div>
              <p className="link-box">{joinLink(semester)}</p>
              <div className="actions">
                <button type="button" className="button small" onClick={() => setEditingForm(true)}>회비 안내 수정</button>
                <button type="button" className="button small primary" onClick={copyLink}><CopyIcon />링크 복사</button>
              </div>
              <small>{form.fee ? `회비 ${form.fee}${form.account ? ` · ${form.account}` : ''}` : '회비 안내가 비어 있습니다. 신청자에게 계좌가 보이지 않습니다.'}</small>
            </section>

            {applications.length === 0 ? (
              <div className="empty">
                <UsersIcon />
                <strong>대기 중인 신청이 없습니다</strong>
                <p>링크를 공유하면 신청이 여기에 쌓입니다.</p>
              </div>
            ) : (
              <>
                <p className="result-count spaced">입금 확인 전 <strong>{waiting}건</strong> · 수락 대기 <strong>{applications.length - waiting}건</strong></p>
                <ul className="list">
                  {applications.map((a) => (
                    <li key={a.id}>
                      <button type="button" className="row" onClick={() => setSelected(a)}>
                        <span className="avatar" aria-hidden="true">{a.name.slice(0, 1)}</span>
                        <span className="row-text">
                          <strong>{a.name}</strong>
                          <small>{a.studentId} · {a.department}</small>
                        </span>
                        <span className={`badge ${a.paid ? 'accent' : ''}`}>{a.paid ? '입금 확인' : '입금 전'}</span>
                        <ChevronIcon />
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </>
        )}
      </main>
      {toast}

      {selected && (
        <ApplicationSheet
          application={selected}
          onClose={() => setSelected(null)}
          onChanged={(next) => { setSelected(next); void reload(); }}
          onDone={(message) => { setSelected(null); show(message); void reload(); }}
        />
      )}
      {editingForm && form && (
        <FormSheet
          form={form}
          onClose={() => setEditingForm(false)}
          onSaved={(next) => { setForm(next); setEditingForm(false); show('회비 안내를 저장했습니다'); }}
        />
      )}
    </>
  );
}

interface ApplicationSheetProps {
  application: Application;
  onClose: () => void;
  onChanged: (application: Application) => void;
  onDone: (message: string) => void;
}

function ApplicationSheet({ application, onClose, onChanged, onDone }: ApplicationSheetProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [rejecting, setRejecting] = useState(false);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
  }

  const togglePaid = () => run(async () => {
    await joinStore.setPaid(application, !application.paid);
    onChanged({ ...application, paid: !application.paid });
  });
  const accept = () => run(async () => {
    await joinStore.accept(application);
    onDone(`${application.name} 님을 명부에 등록했습니다`);
  });
  const reject = () => run(async () => {
    await joinStore.reject(application);
    onDone(`${application.name} 님의 신청을 삭제했습니다`);
  });

  return (
    <Sheet title="가입 신청" onClose={onClose}>
      <div className="profile">
        <span className="avatar large" aria-hidden="true">{application.name.slice(0, 1)}</span>
        <div>
          <strong>{application.name}</strong>
          <small>{application.semester}학기 신청{application.createdAt && ` · ${new Date(application.createdAt).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric' })}`}</small>
        </div>
      </div>

      <dl className="detail">
        <div><dt>학번</dt><dd>{application.studentId}</dd></div>
        <div><dt>학과</dt><dd>{application.department}</dd></div>
        <div><dt>연락처</dt><dd><a href={`tel:${application.phone}`}>{formatPhone(application.phone)}</a></dd></div>
      </dl>

      <button type="button" className={`check-row ${application.paid ? 'on' : ''}`} role="checkbox" aria-checked={application.paid} onClick={togglePaid} disabled={busy}>
        <span className="check-box" aria-hidden="true">{application.paid && <CheckIcon />}</span>
        <span className="row-text">
          <strong>회비 입금을 확인했습니다</strong>
          <small>{application.paid ? '수락하면 명부에 등록됩니다' : '입금을 확인해야 수락할 수 있습니다'}</small>
        </span>
      </button>

      {error && <p className="error" role="alert">{error}</p>}

      {rejecting ? (
        <div className="confirm">
          <p>{application.name} 님의 신청을 삭제할까요?<br /><small>입력한 정보가 지워지며 되돌릴 수 없습니다.</small></p>
          <div className="actions">
            <button type="button" className="button" onClick={() => setRejecting(false)}>취소</button>
            <button type="button" className="button danger" onClick={reject} disabled={busy}>신청 삭제</button>
          </div>
        </div>
      ) : (
        <div className="actions">
          <button type="button" className="button danger-text narrow" onClick={() => setRejecting(true)} disabled={busy}>거절</button>
          <button type="button" className="button primary" onClick={accept} disabled={busy || !application.paid}>수락하고 명부에 등록</button>
        </div>
      )}
    </Sheet>
  );
}

function FormSheet({ form, onClose, onSaved }: { form: JoinForm; onClose: () => void; onSaved: (form: JoinForm) => void }) {
  const [values, setValues] = useState({ fee: form.fee, account: form.account, notice: form.notice });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const set = (key: keyof typeof values) => (e: { target: { value: string } }) => setValues((v) => ({ ...v, [key]: e.target.value }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const next = { ...form, ...values };
      await joinStore.saveForm(next);
      onSaved(next);
    } catch (err) {
      setError(describeError(err));
      setSaving(false);
    }
  }

  return (
    <Sheet title="회비 안내" onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <label className="field">
          <span>회비</span>
          <input value={values.fee} onChange={set('fee')} maxLength={40} placeholder="20,000원" autoComplete="off" />
          <small>비워 두면 신청 화면에 회비와 계좌가 보이지 않습니다.</small>
        </label>
        <label className="field">
          <span>입금 계좌</span>
          <input value={values.account} onChange={set('account')} maxLength={80} placeholder="은행 계좌번호 (예금주)" autoComplete="off" />
          <small>신청 링크를 가진 사람은 누구나 볼 수 있습니다.</small>
        </label>
        <label className="field">
          <span>신청 완료 후 안내</span>
          <textarea value={values.notice} onChange={set('notice')} rows={3} maxLength={300} placeholder="입금자명, 단체 채팅방 안내 등" />
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="actions">
          <button type="submit" className="button primary" disabled={saving}>{saving ? '저장 중' : '저장'}</button>
        </div>
      </form>
    </Sheet>
  );
}
