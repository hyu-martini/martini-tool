import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import PageHeader from '../components/PageHeader';
import Sheet from '../components/Sheet';
import { CheckIcon, SearchIcon } from '../components/icons';
import { describeError } from '../data/firebase';
import { BODY_MAX, meetingStore, TITLE_MAX, type Meeting, type MeetingFields } from '../data/meetings';
import { memberStore, sortByName, type Member } from '../data/members';
import { useSemester } from '../data/semester';

// 마지막 입력 뒤 이만큼 지나면 저장한다.
const SAVE_DELAY = 700;

// <input type="date">이 쓰는 형식(기기 시간대의 "2026-12-11")과 밀리초를 오간다.
function toDateInput(at: number): string {
  const d = new Date(at);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

interface Draft { title: string; date: string; body: string; attendees: string[] }
type SaveState = 'saved' | 'waiting' | 'saving' | 'failed';
const SAVE_LABEL: Record<SaveState, string> = { saved: '저장됨', waiting: '저장 중', saving: '저장 중', failed: '저장 안 됨' };

const sameDraft = (a: Draft, b: Draft) => a.title === b.title && a.date === b.date && a.body === b.body && a.attendees.join() === b.attendees.join();

// 회의 하나의 회의록을 쓰는 화면. 저장 버튼이 없고, 쓰는 대로 저장한다.
export default function MeetingNotePage() {
  const { id = '' } = useParams();
  const semester = useSemester();
  const navigate = useNavigate();
  // undefined: 불러오는 중, null: 없는 회의록
  const [meeting, setMeeting] = useState<Meeting | null | undefined>(undefined);
  const [loadError, setLoadError] = useState('');
  const [draft, setDraft] = useState<Draft>({ title: '', date: '', body: '', attendees: [] });
  // 출석 칸에 쓰는 것: 그 학기의 운영진 명단(학번)과, 이름을 찾을 부원 명부.
  const [staff, setStaff] = useState<string[]>([]);
  const [roster, setRoster] = useState<Member[]>([]);
  const [pickingStaff, setPickingStaff] = useState(false);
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
        const initial = { title: found.title, date: toDateInput(found.heldAt), body: found.body, attendees: found.attendees };
        latest.current = initial;
        saved.current = initial;
        setDraft(initial);
        setSaveState('saved');
      }
      target.current = found;
      setMeeting(found);
      // 명단을 못 읽어도 회의록은 쓸 수 있게 둔다.
      if (found) {
        meetingStore.staff(semester).then(setStaff).catch(() => setStaff([]));
        memberStore.list(semester).then((rows) => setRoster(sortByName(rows))).catch(() => setRoster([]));
      }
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
        const fields: MeetingFields = { title: sending.title, heldAt, body: sending.body, attendees: sending.attendees };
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

  // 출석 칸에 보여줄 사람: 운영진 명단과, 명단에서 빠졌어도 이 회의에 출석으로 남아 있는 사람.
  const people = useMemo(() => {
    const names = new Map(roster.map((m) => [m.studentId, m.name]));
    return [...new Set([...staff, ...draft.attendees])]
      .map((studentId) => ({ studentId, name: names.get(studentId) ?? studentId }))
      .sort((a, b) => a.name.localeCompare(b.name, 'ko'));
  }, [roster, staff, draft.attendees]);

  function toggleAttendee(studentId: string) {
    const has = latest.current.attendees.includes(studentId);
    change({ attendees: has ? latest.current.attendees.filter((id) => id !== studentId) : [...latest.current.attendees, studentId].sort() });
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
        <section className="attend" aria-label="출석">
          <div className="attend-head">
            <strong>출석 <span>{people.filter((p) => draft.attendees.includes(p.studentId)).length}/{people.length}</span></strong>
            <button type="button" className="button quiet" onClick={() => setPickingStaff(true)}>운영진 명단</button>
          </div>
          {people.length === 0 ? (
            <p className="hint flush">운영진 명단에서 회의에 오는 운영진을 골라 두면 여기서 출석을 기록할 수 있습니다.</p>
          ) : (
            <ul className="attend-list">
              {people.map((person) => {
                const present = draft.attendees.includes(person.studentId);
                return (
                  <li key={person.studentId}>
                    <button type="button" role="checkbox" aria-checked={present} className={`attend-chip ${present ? 'on' : ''}`} onClick={() => toggleAttendee(person.studentId)}>
                      {present && <CheckIcon />}{person.name}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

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

      {pickingStaff && (
        <StaffSheet
          roster={roster}
          staff={staff}
          onClose={() => setPickingStaff(false)}
          onSave={async (next) => { await meetingStore.saveStaff(semester, next); setStaff(next); setPickingStaff(false); }}
        />
      )}
    </>
  );
}

interface StaffSheetProps {
  roster: Member[];
  staff: string[];
  onClose: () => void;
  onSave: (studentIds: string[]) => Promise<void>;
}

// 부원 명부에서 운영진을 고른다. 고른 명단은 그 학기의 모든 회의록에 쓰인다.
function StaffSheet({ roster, staff, onClose, onSave }: StaffSheetProps) {
  const [picked, setPicked] = useState(() => new Set(staff));
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const word = query.trim();
  // 고른 사람을 위에 모아 보여준다. 순서는 시트를 열 때의 명단 기준이라 누르는 동안 줄이 움직이지 않는다.
  const rows = useMemo(() => {
    const first = new Set(staff);
    return [...roster].sort((a, b) => Number(first.has(b.studentId)) - Number(first.has(a.studentId)));
  }, [roster, staff]);
  const visible = rows.filter((m) => !word || m.name.includes(word) || m.studentId.includes(word));

  function toggle(studentId: string) {
    setPicked((old) => {
      const next = new Set(old);
      if (!next.delete(studentId)) next.add(studentId);
      return next;
    });
  }

  async function save() {
    setBusy(true);
    setError('');
    try {
      await onSave([...picked].sort());
    } catch (err) {
      setError(describeError(err));
      setBusy(false);
    }
  }

  return (
    <Sheet title="운영진 명단" onClose={onClose}>
      <div className="form">
        <p className="form-note">고른 운영진은 이 학기의 모든 회의록 출석 칸에 나옵니다.</p>
        <label className="search">
          <SearchIcon />
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="이름, 학번" aria-label="부원 검색" autoComplete="off" />
        </label>
        {roster.length === 0 ? (
          <div className="empty compact"><p>이 학기 명부에 부원이 없습니다.</p></div>
        ) : (
          <ul className="options compact">
            {visible.map((m) => {
              const on = picked.has(m.studentId);
              return (
                <li key={m.studentId}>
                  <button type="button" role="checkbox" aria-checked={on} className={`option ${on ? 'on' : ''}`} onClick={() => toggle(m.studentId)}>
                    <span className="row-text">
                      <strong>{m.name}</strong>
                      <small>{[m.studentId, m.department].filter(Boolean).join(' · ')}</small>
                    </span>
                    <span className="option-mark" aria-hidden="true">{on && <CheckIcon />}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {error && <p className="error" role="alert">{error}</p>}
        <div className="actions">
          <button type="button" className="button primary" onClick={() => void save()} disabled={busy}>{busy ? '저장 중' : `운영진 ${picked.size}명 저장`}</button>
        </div>
      </div>
    </Sheet>
  );
}
