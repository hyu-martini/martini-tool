import { useCallback, useEffect, useState, type FormEvent } from 'react';
import AccountPicker from '../components/AccountPicker';
import PageHeader from '../components/PageHeader';
import Sheet from '../components/Sheet';
import { useToast } from '../components/Toast';
import { CopyIcon } from '../components/icons';
import { describeError } from '../data/firebase';
import { joinLink, joinStore, type JoinForm } from '../data/join';
import { semesterLabel } from '../data/members';
import { useSemester } from '../data/semester';

// 가입 신청을 받기 위한 설정: 신청 받기 켜고 끄기, 링크 공유, 회비 안내.
// 들어온 신청을 확인하고 수락하는 일은 명부 화면의 알림에서 한다.
export default function JoinSettingsPage() {
  const semester = useSemester();
  const [form, setForm] = useState<JoinForm | null>(null);
  const [loadError, setLoadError] = useState('');
  const [editing, setEditing] = useState(false);
  const { show, toast } = useToast();

  const reload = useCallback(async () => {
    setLoadError('');
    setForm(null);
    try {
      setForm(await joinStore.getForm(semester));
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

  return (
    <>
      <PageHeader title="가입 신청" back={{ to: '/more', label: '더보기' }} action={<span className="badge">{semesterLabel(semester)}</span>} />

      <main className="content">
        {loadError ? (
          <div className="empty" role="alert">
            <strong>설정을 불러오지 못했습니다</strong>
            <p>{loadError}</p>
            <button type="button" className="button small" onClick={() => void reload()}>다시 시도</button>
          </div>
        ) : !form ? (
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
                <button type="button" className="button small" onClick={() => setEditing(true)}>회비 안내 수정</button>
                <button type="button" className="button small primary" onClick={copyLink}><CopyIcon />링크 복사</button>
              </div>
              <small>{form.fee ? `회비 ${form.fee}${form.account ? ` · ${form.account}` : ''}` : '회비 안내가 비어 있습니다. 신청자에게 계좌가 보이지 않습니다.'}</small>
            </section>
            <p className="hint">들어온 신청은 명부 화면 오른쪽 위의 알림에서 확인하고 수락합니다.</p>
          </>
        )}
      </main>
      {toast}

      {editing && form && (
        <FormSheet
          form={form}
          onClose={() => setEditing(false)}
          onSaved={(next) => { setForm(next); setEditing(false); show('회비 안내를 저장했습니다'); }}
        />
      )}
    </>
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
        {/* 더보기의 계좌 설정에 등록한 계좌 중에서 고른다. 아직 정한 계좌가 없으면 기본 계좌를 먼저 골라 둔다. */}
        <AccountPicker value={values.account} onChange={(account) => setValues((v) => ({ ...v, account }))} preselectDefault={!form.account} />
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
