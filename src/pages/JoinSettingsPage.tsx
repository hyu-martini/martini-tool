import { useCallback, useEffect, useRef, useState } from 'react';
import AccountPicker from '../components/AccountPicker';
import FeeInput from '../components/FeeInput';
import PageHeader from '../components/PageHeader';
import { useToast } from '../components/Toast';
import { CopyIcon } from '../components/icons';
import { describeError } from '../data/firebase';
import { joinLink, joinStore, type JoinForm } from '../data/join';
import { semesterLabel } from '../data/members';
import { useSemester } from '../data/semester';
import Skeleton from '../components/Skeleton';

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
          <Skeleton kind="cards" count={2} />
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
            <FeeForm key={semester} form={form} onSaved={setForm} />
          </>
        )}
      </main>
      {toast}
    </>
  );
}

// 회비 안내. 신청 받기 설정 바로 아래에 펼쳐 둔다.
// 저장 버튼이 없다. 값을 바꾸고 잠깐 멈추면 저장하고, 저장 전에 화면을 떠나면 떠나면서 저장한다.
function FeeForm({ form, onSaved }: { form: JoinForm; onSaved: (form: JoinForm) => void }) {
  const [values, setValues] = useState({ fee: form.fee, account: form.account });
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [error, setError] = useState('');
  // 늦게 실행되는 저장이 가장 최근의 설정(신청 받기 여부 등)과 입력값을 쓰도록 따로 들고 있는다.
  const latest = useRef({ form, values, onSaved });
  latest.current = { form, values, onSaved };

  const changed = values.fee !== form.fee || values.account !== form.account;

  useEffect(() => {
    if (!changed) return;
    const timer = setTimeout(async () => {
      setStatus('saving');
      setError('');
      try {
        // 신청 완료 후 안내 칸은 없앴다. 예전에 적어 둔 안내가 남아 있으면 함께 비운다.
        const next = { ...latest.current.form, ...values, notice: '' };
        await joinStore.saveForm(next);
        latest.current.onSaved(next);
        setStatus('saved');
      } catch (err) {
        setError(describeError(err));
        setStatus('idle');
      }
    }, 600);
    return () => clearTimeout(timer);
  }, [values, changed]);

  // 저장을 기다리는 사이에 화면을 떠나면 그 값을 그대로 저장한다.
  useEffect(() => () => {
    const { form: saved, values: current } = latest.current;
    if (current.fee !== saved.fee || current.account !== saved.account) {
      void joinStore.saveForm({ ...saved, ...current, notice: '' }).catch(() => { /* 화면이 이미 닫혀 알릴 곳이 없다 */ });
    }
  }, []);

  return (
    <section className="card spaced" aria-label="회비 안내">
      <div className="card-head">
        <strong>회비 안내</strong>
        <small role="status">{status === 'saving' || changed ? '저장 중' : status === 'saved' ? '저장됨' : ''}</small>
      </div>
      <div className="form">
        <label className="field">
          <span>회비</span>
          <FeeInput value={values.fee} onChange={(fee) => setValues((v) => ({ ...v, fee }))} placeholder="20,000" />
        </label>
        {/* 더보기의 계좌 설정에 등록한 계좌 중에서 고른다. 아직 고르지 않았으면 기본 계좌가 들어가고 바로 저장된다.
            가입 신청에는 입금할 계좌가 늘 있어야 하므로 "안내하지 않음"은 두지 않는다. */}
        <AccountPicker value={values.account} onChange={(account) => setValues((v) => ({ ...v, account }))} preselectDefault allowNone={false} />
        {error && <p className="error" role="alert">{error}</p>}
      </div>
    </section>
  );
}