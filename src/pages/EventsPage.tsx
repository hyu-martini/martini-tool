import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import EventForm from '../components/EventForm';
import PageHeader from '../components/PageHeader';
import { useToast } from '../components/Toast';
import { CalendarIcon, ChevronIcon, PlusIcon } from '../components/icons';
import { describeError } from '../data/firebase';
import { eventStatus, eventStore, formatWhen, STATUS_LABEL, TYPE_LABEL, type EventSummary } from '../data/events';
import { semesterLabel } from '../data/members';
import { useSemester } from '../data/semester';

// 학기의 행사 목록. 카드를 누르면 신청자와 출석을 보는 상세 화면으로 간다.
export default function EventsPage() {
  const semester = useSemester();
  const navigate = useNavigate();
  const [events, setEvents] = useState<EventSummary[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const [creating, setCreating] = useState(false);
  const { show, toast } = useToast();

  const reload = useCallback(async () => {
    setLoadError('');
    try {
      setEvents(await eventStore.list(semester));
    } catch (error) {
      setLoadError(describeError(error));
    }
  }, [semester]);

  useEffect(() => {
    setEvents(null);
    void reload();
  }, [reload]);

  // 끝난 행사는 아래에 접어 둔다. 앞으로의 행사는 가까운 순, 지난 행사는 최근 순.
  const now = Date.now();
  const upcoming = (events ?? []).filter((e) => e.endsAt > now).sort((a, b) => a.startsAt - b.startsAt);
  const past = (events ?? []).filter((e) => e.endsAt <= now).sort((a, b) => b.startsAt - a.startsAt);

  return (
    <>
      <PageHeader title="행사" />

      <main className="content">
        {loadError ? (
          <div className="empty" role="alert">
            <strong>행사를 불러오지 못했습니다</strong>
            <p>{loadError}</p>
            <button type="button" className="button small" onClick={() => void reload()}>다시 시도</button>
          </div>
        ) : events === null ? (
          <div className="empty" role="status"><p>불러오는 중</p></div>
        ) : events.length === 0 ? (
          <div className="empty">
            <CalendarIcon />
            <strong>{semesterLabel(semester)} 행사가 없습니다</strong>
            <button type="button" className="button small" onClick={() => setCreating(true)}>행사 만들기</button>
          </div>
        ) : (
          <>
            {/* 두 구역 모두 제목을 달아 처음부터 펼쳐 둔다. 제목을 누르면 접을 수 있고, 행사가 없는 구역은 보여주지 않는다. */}
            {upcoming.length > 0 && (
              <details className="fold" open>
                <summary>예정된 행사 <span>{upcoming.length}</span><ChevronIcon /></summary>
                <EventCards events={upcoming} now={now} />
              </details>
            )}
            {past.length > 0 && (
              <details className="fold" open>
                <summary>지난 행사 <span>{past.length}</span><ChevronIcon /></summary>
                <EventCards events={past} now={now} />
              </details>
            )}
          </>
        )}
      </main>

      <div className="fab-stack">
        <button type="button" className="fab" onClick={() => setCreating(true)} aria-label="행사 만들기"><PlusIcon /></button>
      </div>
      {toast}

      {creating && (
        <EventForm
          event={null}
          semester={semester}
          onClose={() => setCreating(false)}
          onSaved={(saved) => { setCreating(false); show('행사를 만들었습니다'); navigate(`/events/${saved.id}`); }}
        />
      )}
    </>
  );
}

function EventCards({ events, now }: { events: EventSummary[]; now: number }) {
  return (
    <ul className="cards">
      {events.map((event) => {
        const status = eventStatus(event, now);
        const waiting = Math.max(0, event.applied - event.capacity);
        return (
          <li key={event.id}>
            <Link to={`/events/${event.id}`} className="card">
              <div className="card-top">
                <span className="badges">
                  <span className={`badge ${status === 'open' ? 'accent' : ''}`}>{STATUS_LABEL[status]}</span>
                  <span className="badge dashed">{TYPE_LABEL[event.type]}</span>
                  {event.hidden && <span className="badge">숨김</span>}
                </span>
                <ChevronIcon />
              </div>
              <strong>{event.title}</strong>
              <small>{formatWhen(event.startsAt)}{event.location && ` · ${event.location}`}</small>
              <div className="meter" aria-hidden="true"><span style={{ width: `${Math.min(100, (event.applied / event.capacity) * 100)}%` }} /></div>
              <small>신청 {event.applied}명 / 정원 {event.capacity}명{waiting > 0 && ` · 대기 ${waiting}명`}</small>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
