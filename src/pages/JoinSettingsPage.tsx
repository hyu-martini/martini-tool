import { useCallback, useEffect, useState, type FormEvent } from 'react';
import AccountPicker from '../components/AccountPicker';
import FeeInput from '../components/FeeInput';
import PageHeader from '../components/PageHeader';
import { useToast } from '../components/Toast';
import { CopyIcon } from '../components/icons';
import { describeError } from '../data/firebase';
import { joinLink, joinStore, type JoinForm } from '../data/join';
import { semesterLabel } from '../data/members';
import { useSemester } from '../data/semester';

// 가입 신청을 받기 위한 설정: 신청 받기 켜고 끄기, 링크 공유, 그 아래에 회비 안내.
// 들어온 신청을 확인하고 수락하는 일은 명부 화면의 알림에서 한다.
export default function JoinSettingsPage() {
  const semester = useSemester();
  const [form, setForm] = useState<JoinForm | null>(null);
  const [loadError, setLoadError] = useState('');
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
                <button type="button" className="button small primary" onClick={copyLink}><CopyIcon />링크 복사</button>
              </div>
            </section>
            {/* 학기가 바뀌면 그 학기의 값으로 다시 채우도록 key를 준다. */}
            <FeeForm key={semester} form={form} onSaved={(next) => { setForm(next); show('회비 안내를 저장했습니다'); }} />
          </>
        )}
      </main>
      {toast}
    </>
  );
}

// 회비 안내. 신청 받기 설정 바로 아래에 펼쳐 둔다.
function FeeForm({ form, onSaved }: { form: JoinForm; onSaved: (form: JoinForm) => void }) {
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
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="card spaced" aria-label="회비 안내">
      <strong>회비 안내</strong>
      <form className="form" onSubmit={submit}>
        <label className="field">
          <span>회비</span>
          <FeeInput value={values.fee} onChange={(fee) => setValues((v) => ({ ...v, fee }))} placeholder="20,000" />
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
    </section>
  );
}
