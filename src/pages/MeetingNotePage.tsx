import LoadError from '../components/LoadError';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import PageHeader from '../components/PageHeader';
import { describeError } from '../data/firebase';
import { BODY_MAX, meetingStore, TITLE_MAX, type Meeting, type MeetingFields, type MeetingPerson } from '../data/meetings';
import { memberStore, sortByName, type Member } from '../data/members';
import { useSession } from '../auth/AuthGate';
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
// 작성 완료를 누르면 잠기고, 그 뒤로는 읽기만 한다.
export default function MeetingNotePage() {
  const { id = '' } = useParams();
  const semester = useSemester();
  const navigate = useNavigate();
  // 삭제는 회장과 부회장만 한다 (firestore.rules와 같은 조건).
  const { isManager, title: myTitle } = useSession();
  // 작성 완료를 푸는 것은 회장과 관리자 계정만 한다 (firestore.rules의 isPresident와 같다).
  const canReopen = isManager && myTitle !== '부회장';
  // undefined: 불러오는 중, null: 없는 회의록
  const [meeting, setMeeting] = useState<Meeting | null | undefined>(undefined);
  const [loadError, setLoadError] = useState('');
  const [draft, setDraft] = useState<Draft>({ title: '', date: '', body: '', attendees: [] });
  // 출석 칸에 쓰는 것: 운영진 권한에 등록된 운영진(관리자 계정 제외)과,
  // 예전 회의록에 학번으로 남은 출석의 이름을 찾을 부원 명부.
  const [staff, setStaff] = useState<MeetingPerson[]>([]);
  const [roster, setRoster] = useState<Member[]>([]);
  const [saveState, setSaveState] = useState<SaveState>('saved');
  const [saveError, setSaveError] = useState('');
  // 삭제 실패는 저장 실패와 따로 알린다 (저장 실패 문구는 "다시 저장"을 권해서 맞지 않는다).
  const [deleteError, setDeleteError] = useState('');
  const [removing, setRemoving] = useState(false);
  const [finishing, setFinishing] = useState(false);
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
        meetingStore.staff().then(setStaff).catch(() => setStaff([]));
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
    if (target.current?.lockedAt) return;
    const next = { ...latest.current, ...patch };
    latest.current = next;
    setDraft(next);
    setSaveState('waiting');
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void flush(), SAVE_DELAY);
  }

  // 출석 칸에 보여줄 사람: 운영진 명단(회장, 부회장, 운영진 순서)과, 그 뒤에 명단에는 없지만 이 회의에 출석으로 남아 있는 사람.
  // 예전 회의록은 출석을 학번으로 적었다. 그 학번의 부원 이름이 운영진 이름과 같으면 같은 사람으로 보고 한 칸으로 합친다.
  // 그래도 남는 사람은 명부에서 이름을 찾고, 권한이 없어진 계정이면 이전 운영진으로 보여준다.
  const people = useMemo(() => {
    const listed = new Set(staff.map((p) => p.id));
    const names = new Map(roster.map((m) => [m.studentId, m.name]));
    const byName = new Map(staff.map((p) => [p.name, p.id]));
    const rows = staff.map((p) => ({ id: p.id, name: p.name, ids: [p.id] }));
    for (const id of draft.attendees) {
      if (listed.has(id)) continue;
      const same = rows.find((row) => row.id === byName.get(names.get(id) ?? ''));
      if (same) same.ids.push(id);
      else rows.push({ id, name: names.get(id) ?? (/^\d{8,10}$/.test(id) ? id : '이전 운영진'), ids: [id] });
    }
    return rows.map((row) => ({ ...row, present: row.ids.some((id) => draft.attendees.includes(id)) }));
  }, [roster, staff, draft.attendees]);

  // 출석을 끄면 그 사람으로 합쳐진 예전 학번 기록도 함께 지운다. 켤 때는 계정 id로 적는다.
  function toggleAttendee(person: { id: string; ids: string[]; present: boolean }) {
    const rest = latest.current.attendees.filter((id) => !person.ids.includes(id));
    change({ attendees: person.present ? rest : [...rest, person.id].sort() });
  }

  // 작성 완료: 가장 최근 입력을 담아 저장하고 잠근다.
  async function finalize() {
    if (!meeting) return;
    setBusy(true);
    try {
      window.clearTimeout(timer.current);
      const sending = latest.current;
      const heldAt = new Date(`${sending.date || saved.current.date}T00:00`).getTime();
      const lockedAt = await meetingStore.finalize(meeting, { title: sending.title, heldAt, body: sending.body, attendees: sending.attendees });
      saved.current = sending;
      const locked = { ...meeting, lockedAt };
      target.current = locked;
      setMeeting(locked);
      setSaveError('');
      setSaveState('saved');
      setFinishing(false);
    } catch (error) {
      setSaveError(describeError(error));
      setSaveState('failed');
    } finally {
      setBusy(false);
    }
  }

  // 작성 완료를 풀어 다시 쓸 수 있게 한다.
  async function reopen() {
    if (!meeting) return;
    setBusy(true);
    try {
      await meetingStore.reopen(meeting);
      const open = { ...meeting, lockedAt: '' };
      target.current = open;
      setMeeting(open);
      setSaveError('');
      setSaveState('saved');
    } catch (error) {
      setSaveError(describeError(error));
      setSaveState('failed');
    } finally {
      setBusy(false);
    }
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
      setDeleteError(describeError(error));
      setBusy(false);
    }
  }

  const header = (
    <PageHeader
      title="회의록"
      back={{ to: '/more/meetings', label: '회의록 목록' }}
      action={meeting ? <span className={`save-state ${saveState}`} role="status">{meeting.lockedAt && saveState === 'saved' ? '작성 완료' : SAVE_LABEL[saveState]}</span> : undefined}
    />
  );

  if (loadError || !meeting) {
    return (
      <>
        {header}
        <main className="content">
          {loadError ? (
            <LoadError title="회의록을 불러오지 못했습니다" message={loadError} onRetry={() => void load()} />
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

  const locked = Boolean(meeting.lockedAt);

  return (
    <>
      {header}
      <main className="content note">
        <input
          className="note-title" value={draft.title} onChange={(e) => change({ title: e.target.value })}
          aria-label="회의 이름" placeholder="회의 이름" autoComplete="off" enterKeyHint="next" maxLength={TITLE_MAX} readOnly={locked}
        />
        <input className="note-date" type="date" value={draft.date} onChange={(e) => change({ date: e.target.value })} aria-label="회의 날짜" readOnly={locked} disabled={locked} />
        <section className="attend" aria-label="출석">
          <div className="attend-head">
            <strong>출석 <span>{people.filter((p) => p.present).length}/{people.length}</span></strong>
          </div>
          {people.length === 0 ? (
            <p className="hint flush">운영진 권한에 등록된 운영진이 없습니다</p>
          ) : (
            <ul className="attend-list">
              {people.map((person) => (
                <li key={person.id}>
                  <button type="button" role="checkbox" aria-checked={person.present} className={`attend-chip ${person.present ? 'on' : ''}`} onClick={() => toggleAttendee(person)} disabled={locked}>
                    {person.name}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <textarea
          ref={bodyRef} className="note-body" value={draft.body} onChange={(e) => change({ body: e.target.value })}
          aria-label="회의록" placeholder={locked ? '' : '참석자, 안건, 결정한 내용을 적어 주세요'} maxLength={BODY_MAX} rows={8} readOnly={locked}
        />

        {deleteError && <p className="error" role="alert">삭제하지 못했습니다. {deleteError}</p>}

        {saveState === 'failed' && (
          <div className="confirm" role="alert">
            <p>저장하지 못했습니다<br /><small>{saveError} 이 화면을 닫으면 방금 쓴 내용이 사라질 수 있습니다.</small></p>
            <div className="actions">
              <button type="button" className="button" onClick={() => void (locked ? reopen() : finishing ? finalize() : flush())}>{locked ? '다시 시도' : '다시 저장'}</button>
            </div>
          </div>
        )}

        {!locked && (finishing ? (
          <div className="confirm">
            <p>작성 완료할까요?<br /><small>완료하면 더 고칠 수 없습니다.</small></p>
            <div className="actions">
              <button type="button" className="button" onClick={() => setFinishing(false)} disabled={busy}>취소</button>
              <button type="button" className="button primary" onClick={() => void finalize()} disabled={busy}>작성 완료</button>
            </div>
          </div>
        ) : (
          <button type="button" className="button primary" onClick={() => { setRemoving(false); setFinishing(true); }}>작성 완료</button>
        ))}

        {locked && canReopen && <button type="button" className="button" onClick={() => void reopen()} disabled={busy}>다시 열기</button>}

        {!isManager ? null : removing ? (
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
