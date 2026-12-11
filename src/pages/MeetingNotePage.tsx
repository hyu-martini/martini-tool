import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import PageHeader from '../components/PageHeader';
import { describeError } from '../data/firebase';
import { BODY_MAX, meetingStore, TITLE_MAX, type Meeting, type MeetingFields } from '../data/meetings';
import { useSemester } from '../data/semester';

// 마지막 입력 뒤 이만큼 지나면 저장한다.
const SAVE_DELAY = 700;

// <input type="date">이 쓰는 형식(기기 시간대의 "2026-12-11")과 밀리초를 오간다.
function toDateInput(at: number): string {
  const d = new Date(at);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

interface Draft { title: string; date: string; body: string }
type SaveState = 'saved' | 'waiting' | 'saving' | 'failed';
const SAVE_LABEL: Record<SaveState, string> = { saved: '저장됨', waiting: '저장 중', saving: '저장 중', failed: '저장 안 됨' };

const sameDraft = (a: Draft, b: Draft) => a.title === b.title && a.date === b.date && a.body === b.body;

// 회의 하나의 회의록을 쓰는 화면. 저장 버튼이 없고, 쓰는 대로 저장한다.
export default function MeetingNotePage() {
  const { id = '' } = useParams();
  const semester = useSemester();
  const navigate = useNavigate();
  // undefined: 불러오는 중, null: 없는 회의록
  const [meeting, setMeeting] = useState<Meeting | null | undefined>(undefined);
  const [loadError, setLoadError] = useState('');
  const [draft, setDraft] = useState<Draft>({ title: '', date: '', body: '' });
  const [saveState, setSaveState] = useState<SaveState>('saved');
  const [saveError, setSaveError] = useState('');
  const [removing, setRemoving] = useState(false);
  const [busy, setBusy] = useState(false);

  // 저장은 화면 그리기와 따로 돈다. 가장 최근 입력과 마지막으로 저장한 내용을 여기 둔다.
  const target = useRef<Meeting | null>(null);
  const latest = useRef(draft);
  const saved = useRef(draft);
  const running = useRef(false);
  const timer = useRef<number | undefined>(undefined);
  const bodyRef = useRef<HTMLTextAreaElement>(null);

  const load = useCallback(async () => {
    setLoadError('');
    try {
      const found = await meetingStore.get(semester, id);
      if (found) {
        const initial = { title: found.title, date: toDateInput(found.heldAt), body: found.body };
        latest.current = initial;
        saved.current = initial;
        setDraft(initial);
        setSaveState('saved');
      }
      target.current = found;
      setMeeting(found);
    } catch (error) {
      setLoadError(describeError(error));
    }
  }, [semester, id]);

  // 가장 최근 입력이 저장될 때까지 이어서 저장한다. 저장하는 사이에 또 고치면 한 번 더 돈다.
  const flush = useCallback(async () => {
    window.clearTimeout(timer.current);
    const meetingNow = target.current;
    if (!meetingNow || running.current) return;
    running.current = true;
    try {
      while (target.current === meetingNow && !sameDraft(latest.current, saved.current)) {
        const sending = latest.current;
        setSaveState('saving');
        // 날짜 칸을 비워 둔 동안에는 마지막으로 저장한 날짜를 유지한다.
        const heldAt = new Date(`${sending.date || saved.current.date}T00:00`).getTime();
        const fields: MeetingFields = { title: sending.title, heldAt, body: sending.body };
        await meetingStore.save(meetingNow, fields);
        saved.current = sending;
      }
      setSaveError('');
      setSaveState('saved');
    } catch (error) {
      setSaveError(describeError(error));
      setSaveState('failed');
    } finally {
      running.current = false;
    }
  }, []);

  useEffect(() => {
    setMeeting(undefined);
    void load();
    // 다른 화면으로 가거나 앱을 내릴 때 아직 저장하지 않은 입력을 마저 저장한다.
    const onHide = () => { if (document.visibilityState === 'hidden') void flush(); };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', onHide);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', onHide);
      void flush();
    };
  }, [load, flush]);

  // 본문 칸은 내용 길이만큼 늘어난다. 칸 안에서 따로 스크롤하지 않는다.
  useLayoutEffect(() => {
    const el = bodyRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [draft.body, meeting]);

  function change(patch: Partial<Draft>) {
    const next = { ...latest.current, ...patch };
    latest.current = next;
    setDraft(next);
    setSaveState('waiting');
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void flush(), SAVE_DELAY);
  }

  async function remove() {
    if (!meeting) return;
    setBusy(true);
    try {
      // 지운 뒤에 남은 입력이 다시 저장되지 않게 저장 대상을 먼저 비운다.
      window.clearTimeout(timer.current);
      target.current = null;
      await meetingStore.remove(meeting);
      navigate('/more/meetings', { replace: true });
    } catch (error) {
      target.current = meeting;
      setSaveError(describeError(error));
      setBusy(false);
    }
  }

  const header = (
    <PageHeader
      title="회의록"
      back={{ to: '/more/meetings', label: '회의록 목록' }}
      action={meeting ? <span className={`save-state ${saveState}`} role="status">{SAVE_LABEL[saveState]}</span> : undefined}
    />
  );

  if (loadError || !meeting) {
    return (
      <>
        {header}
        <main className="content">
          {loadError ? (
            <div className="empty" role="alert">
              <strong>회의록을 불러오지 못했습니다</strong>
              <p>{loadError}</p>
              <button type="button" className="button small" onClick={() => void load()}>다시 시도</button>
            </div>
          ) : meeting === undefined ? (
            <div className="empty" role="status"><p>불러오는 중</p></div>
          ) : (
            <div className="empty">
              <strong>회의록을 찾을 수 없습니다</strong>
              <p>삭제되었거나 다른 학기의 회의록입니다. 더보기에서 학기를 확인해 주세요.</p>
            </div>
          )}
        </main>
      </>
    );
  }

  return (
    <>
      {header}
      <main className="content note">
        <input
          className="note-title" value={draft.title} onChange={(e) => change({ title: e.target.value })}
          aria-label="회의 이름" placeholder="회의 이름" autoComplete="off" enterKeyHint="next" maxLength={TITLE_MAX}
        />
        <input className="note-date" type="date" value={draft.date} onChange={(e) => change({ date: e.target.value })} aria-label="회의 날짜" />
        <textarea
          ref={bodyRef} className="note-body" value={draft.body} onChange={(e) => change({ body: e.target.value })}
          aria-label="회의록" placeholder="참석자, 안건, 결정한 내용을 적어 주세요" maxLength={BODY_MAX} rows={8}
        />

        {saveState === 'failed' && (
          <div className="confirm" role="alert">
            <p>저장하지 못했습니다<br /><small>{saveError} 이 화면을 닫으면 방금 쓴 내용이 사라질 수 있습니다.</small></p>
            <div className="actions">
              <button type="button" className="button" onClick={() => void flush()}>다시 저장</button>
            </div>
          </div>
        )}

        {removing ? (
          <div className="confirm">
            <p>이 회의록을 삭제할까요?<br /><small>되돌릴 수 없습니다.</small></p>
            <div className="actions">
              <button type="button" className="button" onClick={() => setRemoving(false)}>취소</button>
              <button type="button" className="button danger" onClick={() => void remove()} disabled={busy}>회의록 삭제</button>
            </div>
          </div>
        ) : (
          <button type="button" className="button danger-text" onClick={() => setRemoving(true)}>회의록 삭제</button>
        )}
      </main>
    </>
  );
}
