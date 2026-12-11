// 행사 상세 화면(EventDetailPage.tsx)의 신청자 부분: 신청자 목록, 신청 정보 창, 참가자 직접 추가 창, 직접 취소 목록.
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import Sheet from '../components/Sheet';
import { CheckIcon, PlusIcon, SearchIcon } from '../components/icons';
import { describeError } from '../data/firebase';
import {
  ATTENDANCE_LABEL, eventStore, formatWhen, seatOf,
  type Attendance, type ClubEvent, type EventApplication, type EventCancellation,
} from '../data/events';
import { memberStore, type Member } from '../data/members';

export type QuickPatch = { paid?: boolean; attendance?: Attendance };

// 본인이 직접 취소한 사람의 목록. 환불 대기와 그 밖의 취소가 같은 줄 모양을 쓰고, 오른쪽 단추만 다르다.
export function CancellationList({ rows, fee, action }: { rows: EventCancellation[]; fee?: string; action: (cancellation: EventCancellation) => ReactNode }) {
  return (
    <ul className="list">
      {rows.map((c) => (
        <li key={c.id} className="row applicant">
          <span className="applicant-main">
            <span className="avatar" aria-hidden="true">{c.name.slice(0, 1)}</span>
            <span className="row-text">
              <strong>{c.name}</strong>
              <small>{c.studentId}{fee && ` · ${fee}`}{c.cancelledAt && ` · ${formatWhen(new Date(c.cancelledAt).getTime())} 취소`}</small>
            </span>
          </span>
          {action(c)}
        </li>
      ))}
    </ul>
  );
}

interface ListProps {
  event: ClubEvent;
  applications: EventApplication[];
  offset: number; // 전체 신청 순서에서 이 목록이 시작하는 위치
  onSelect: (application: EventApplication) => void;
  onQuick: (application: EventApplication, patch: QuickPatch) => void;
}

// 이름 쪽을 누르면 신청 정보가 열리고, 오른쪽 단추로는 입금과 출석을 바로 확인한다.
// 불참으로 적는 일과 신청 삭제는 드물어서 신청 정보 안에 둔다.
export function ApplicantList({ event, applications, offset, onSelect, onQuick }: ListProps) {
  return (
    <ul className="list">
      {applications.map((a, i) => {
        const seat = seatOf(offset + i, event.capacity);
        const present = a.attendance === 'present';
        return (
          <li key={a.id} className="row applicant">
            <button type="button" className="applicant-main" onClick={() => onSelect(a)} aria-label={`${a.name} 신청 정보`}>
              <span className="avatar" aria-hidden="true">{a.name.slice(0, 1)}</span>
              <span className="row-text">
                <strong>{a.name}</strong>
                <small>{a.studentId}</small>
              </span>
            </button>
            {!seat.registered && <span className="badge">대기 {seat.waitingNumber}번</span>}
            {seat.registered && event.fee && (
              <button type="button" className={`mark ${a.paid ? 'on' : ''}`} aria-pressed={a.paid} onClick={() => onQuick(a, { paid: !a.paid })}>
                입금
              </button>
            )}
            {seat.registered && (
              <button
                type="button"
                className={`mark ${present ? 'on' : ''} ${a.attendance === 'absent' ? 'off' : ''}`}
                aria-pressed={present}
                onClick={() => onQuick(a, { attendance: present ? 'unchecked' : 'present' })}
              >
                {a.attendance === 'absent' ? '불참' : '출석'}
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
}

interface ApplicantSheetProps {
  event: ClubEvent;
  application: EventApplication;
  index: number;
  onClose: () => void;
  onChanged: (application: EventApplication) => void;
  onRemoved: () => void;
}

export function ApplicantSheet({ event, application, index, onClose, onChanged, onRemoved }: ApplicantSheetProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [removing, setRemoving] = useState(false);
  const seat = seatOf(index, event.capacity);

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
    await eventStore.setPaid(application, !application.paid);
    onChanged({ ...application, paid: !application.paid });
  });
  const setAttendance = (attendance: Attendance) => run(async () => {
    await eventStore.setAttendance(application, attendance);
    onChanged({ ...application, attendance });
  });
  const remove = () => run(async () => {
    await eventStore.removeApplication(application);
    onRemoved();
  });

  return (
    <Sheet title="신청 정보" onClose={onClose}>
      <div className="profile">
        <span className="avatar large" aria-hidden="true">{application.name.slice(0, 1)}</span>
        <div>
          <strong>{application.name}</strong>
          <small>{application.studentId} · {seat.registered ? '참가 등록' : `대기 ${seat.waitingNumber}번`}</small>
          {application.createdAt && <small>{formatWhen(new Date(application.createdAt).getTime())} 신청</small>}
        </div>
      </div>

      {seat.registered && event.fee && (
        <button type="button" className={`check-row ${application.paid ? 'on' : ''}`} role="checkbox" aria-checked={application.paid} onClick={togglePaid} disabled={busy}>
          <span className="check-box" aria-hidden="true">{application.paid && <CheckIcon />}</span>
          <span className="row-text">
            <strong>참가비 입금을 확인했습니다</strong>
            <small>참가비 {event.fee}</small>
          </span>
        </button>
      )}

      {seat.registered && (
        <fieldset className="choice" disabled={busy}>
          <legend>출석</legend>
          <div className="segmented">
            {(['unchecked', 'present', 'absent'] as Attendance[]).map((value) => (
              <label key={value}>
                <input type="radio" name="attendance" checked={application.attendance === value} onChange={() => void setAttendance(value)} />
                <span>{ATTENDANCE_LABEL[value]}</span>
              </label>
            ))}
          </div>
        </fieldset>
      )}

      {error && <p className="error" role="alert">{error}</p>}

      {removing ? (
        <div className="confirm">
          <p>{application.name} 님의 신청을 삭제할까요?<br /><small>입금·출석 기록도 함께 지워지며, 다시 신청하면 맨 뒤 순서가 됩니다.</small></p>
          <div className="actions">
            <button type="button" className="button" onClick={() => setRemoving(false)}>취소</button>
            <button type="button" className="button danger" onClick={remove} disabled={busy}>신청 삭제</button>
          </div>
        </div>
      ) : (
        <div className="actions">
          <button type="button" className="button danger-text narrow" onClick={() => setRemoving(true)} disabled={busy}>신청 삭제</button>
          <button type="button" className="button primary" onClick={onClose}>닫기</button>
        </div>
      )}
    </Sheet>
  );
}

interface AddProps {
  event: ClubEvent;
  applied: EventApplication[];
  onClose: () => void;
  onAdded: () => void;
}

// 명부에서 골라 직접 추가한다. 여러 명을 이어서 넣을 수 있게 시트를 닫지 않는다.
export function AddApplicantSheet({ event, applied, onClose, onAdded }: AddProps) {
  const [members, setMembers] = useState<Member[] | null>(null);
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    let stale = false;
    memberStore.list(event.semester)
      .then((rows) => { if (!stale) setMembers(rows); })
      .catch((err) => { if (!stale) setError(describeError(err)); });
    return () => { stale = true; };
  }, [event.semester]);

  const candidates = useMemo(() => {
    const taken = new Set(applied.map((a) => a.studentId));
    const q = query.trim().toLowerCase();
    return (members ?? []).filter((m) => !taken.has(m.studentId) && (!q || [m.name, m.studentId, m.department].some((v) => v.toLowerCase().includes(q))));
  }, [members, applied, query]);

  async function add(member: Member) {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await eventStore.addApplicant(event, { name: member.name, studentId: member.studentId });
      setMessage(`${member.name} 님을 추가했습니다`);
      onAdded();
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet title="참가자 직접 추가" onClose={onClose}>
      <div className="search">
        <SearchIcon />
        <input type="search" enterKeyHint="search" placeholder="이름, 학번, 학과" aria-label="부원 검색" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>
      <p className="hint flush" role="status">{message}</p>
      {error && <p className="error" role="alert">{error}</p>}
      {members === null ? (
        !error && <div className="empty" role="status"><p>불러오는 중</p></div>
      ) : candidates.length === 0 ? (
        <div className="empty compact"><p>{query.trim() ? '검색 결과가 없습니다.' : '추가할 수 있는 부원이 없습니다.'}</p></div>
      ) : (
        <ul className="list on-surface">
          {candidates.map((m) => (
            <li key={m.id}>
              <button type="button" className="row" onClick={() => void add(m)} disabled={busy}>
                <span className="avatar" aria-hidden="true">{m.name.slice(0, 1)}</span>
                <span className="row-text">
                  <strong>{m.name}</strong>
                  <small>{m.studentId}{m.department && ` · ${m.department}`}</small>
                </span>
                <PlusIcon />
              </button>
            </li>
          ))}
        </ul>
      )}
    </Sheet>
  );
}
