import LoadError from '../components/LoadError';
import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import EventForm from '../components/EventForm';
import PageHeader from '../components/PageHeader';
import { useToast } from '../components/Toast';
import { ChevronIcon, CopyIcon, GlassIcon, PlusIcon, UsersIcon } from '../components/icons';
import { accountParts } from '../data/accountModel';
import { describeError } from '../data/firebase';
import {
  eventLink, eventStatus, eventStore, formatWhen, STATUS_LABEL, TYPE_LABEL,
  type ClubEvent, type EventApplication, type EventCancellation,
} from '../data/events';
import { useSemester } from '../data/semester';
import { AddApplicantSheet, ApplicantList, ApplicantSheet, CancellationList, type QuickPatch } from './EventApplicants';

// 하루 안에 끝나는 행사는 끝나는 날짜를 되풀이하지 않고 시각만 적는다.
function formatRange(startsAt: number, endsAt: number): string {
  const sameDay = new Date(startsAt).toDateString() === new Date(endsAt).toDateString();
  const end = sameDay
    ? new Date(endsAt).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', hour12: false })
    : formatWhen(endsAt);
  return `${formatWhen(startsAt)} ~ ${end}`;
}

// 행사 하나의 운영 화면. 위에서부터 요약과 현황, 자주 쓰는 동작, 신청자의 입금·출석 확인 순서로 놓는다.
// 행사를 만들 때 적은 안내는 자주 보지 않으므로 접어 둔다.
export default function EventDetailPage() {
  const { id = '' } = useParams();
  const semester = useSemester();
  const navigate = useNavigate();
  // undefined: 불러오는 중, null: 없는 행사
  const [event, setEvent] = useState<ClubEvent | null | undefined>(undefined);
  const [applications, setApplications] = useState<EventApplication[]>([]);
  const [cancellations, setCancellations] = useState<EventCancellation[]>([]);
  const [loadError, setLoadError] = useState('');
  const [selected, setSelected] = useState<EventApplication | null>(null);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(false);
  const { show, toast } = useToast();

  const reload = useCallback(async () => {
    setLoadError('');
    try {
      const found = await eventStore.get(semester, id);
      setApplications(found ? await eventStore.listApplications(found) : []);
      setCancellations(found ? await eventStore.listCancellations(found) : []);
      setEvent(found);
    } catch (error) {
      setLoadError(describeError(error));
    }
  }, [semester, id]);

  useEffect(() => {
    setEvent(undefined);
    void reload();
  }, [reload]);

  async function copyLink() {
    if (!event) return;
    try {
      await navigator.clipboard.writeText(eventLink(event));
      show('신청 링크를 복사했습니다');
    } catch {
      show('복사하지 못했습니다. 행사 정보에서 링크를 길게 눌러 복사해 주세요.');
    }
  }

  // 목록에서 바로 누르는 입금·출석 확인. 화면을 먼저 바꾸고, 저장하지 못하면 되돌린다.
  async function quickSet(application: EventApplication, patch: QuickPatch) {
    setApplications((rows) => rows.map((row) => (row.id === application.id ? { ...row, ...patch } : row)));
    try {
      if (patch.paid !== undefined) await eventStore.setPaid(application, patch.paid);
      if (patch.attendance !== undefined) await eventStore.setAttendance(application, patch.attendance);
    } catch (error) {
      show(describeError(error));
      void reload();
    }
  }

  const header = (
    <PageHeader
      title="행사"
      back={{ to: '/events', label: '행사 목록' }}
      action={event ? <button type="button" className="button quiet" onClick={() => setEditing(true)}>수정</button> : undefined}
    />
  );

  if (loadError || !event) {
    return (
      <>
        {header}
        <main className="content">
          {loadError ? (
            <LoadError title="행사를 불러오지 못했습니다" message={loadError} onRetry={() => void reload()} />
          ) : event === undefined ? (
            <div className="empty" role="status"><p>불러오는 중</p></div>
          ) : (
            <div className="empty">
              <strong>행사를 찾을 수 없습니다</strong>
              <p>삭제되었거나 다른 학기의 행사입니다. 더보기에서 학기를 확인해 주세요.</p>
            </div>
          )}
        </main>
      </>
    );
  }

  const status = eventStatus(event);
  const account = accountParts(event.account);
  const registered = applications.slice(0, event.capacity);
  const waiting = applications.slice(event.capacity);
  const paid = registered.filter((a) => a.paid).length;
  const present = registered.filter((a) => a.attendance === 'present').length;
  const selectedIndex = selected ? applications.findIndex((a) => a.id === selected.id) : -1;
  // 입금한 뒤 취소해 환불을 기다리는 사람. 처리할 일이라 신청자 목록보다 위에 따로 보여준다.
  const refundsWaiting = cancellations.filter((c) => c.refund === 'requested');
  const otherCancellations = cancellations.filter((c) => c.refund !== 'requested');

  // 환불 완료로 적거나 되돌린다. 화면을 먼저 바꾸고, 저장하지 못하면 되돌린다.
  async function setRefunded(cancellation: EventCancellation, done: boolean) {
    if (!event) return;
    setCancellations((rows) => rows.map((row) => (row.id === cancellation.id ? { ...row, refund: done ? 'done' : 'requested' } : row)));
    try {
      await eventStore.setRefunded(event, cancellation, done);
      show(done ? `${cancellation.name}님 환불을 완료로 적었습니다` : `${cancellation.name}님을 환불 대기로 되돌렸습니다`);
    } catch (error) {
      show(describeError(error));
      void reload();
    }
  }

  return (
    <>
      {header}
      <main className="content">
        <section className="card">
          <div className="card-top">
            <span className="badges">
              <span className={`badge ${status === 'open' ? 'accent' : ''}`}>{STATUS_LABEL[status]}</span>
              <span className="badge dashed">{TYPE_LABEL[event.type]}</span>
              {event.hidden && <span className="badge">숨김</span>}
            </span>
          </div>
          <strong className="event-title">{event.title}</strong>
          <small>{formatRange(event.startsAt, event.endsAt)}{event.location && ` · ${event.location}`}</small>
          <dl className="stats">
            <div><dt>참가 등록</dt><dd>{registered.length}<small>/{event.capacity}</small></dd></div>
            {waiting.length > 0 && <div><dt>대기</dt><dd>{waiting.length}</dd></div>}
            {event.fee && <div><dt>입금 확인</dt><dd>{paid}<small>/{registered.length}</small></dd></div>}
            {registered.length > 0 && <div><dt>출석</dt><dd>{present}<small>/{registered.length}</small></dd></div>}
            {refundsWaiting.length > 0 && <div><dt>환불 대기</dt><dd className="warn">{refundsWaiting.length}</dd></div>}
          </dl>
        </section>

        <div className="quick spaced">
          {event.status !== 'draft' && <button type="button" onClick={copyLink}><CopyIcon />신청 링크 복사</button>}
          {event.status !== 'cancelled' && <button type="button" onClick={() => setAdding(true)}><PlusIcon />참가자 추가</button>}
          {/* 교육 준비: 만들 칵테일과 인원으로 필요한 재료와 부족한 양을 계산하는 화면으로 간다. */}
          <Link to={`/events/${event.id}/prep`}><GlassIcon />교육 준비</Link>
        </div>

        <details className="fold">
          <summary>행사 정보<ChevronIcon /></summary>
          <dl className="detail on-bg">
            {/* 한 줄에 날짜 둘이나 계좌 전체를 넣으면 좁은 화면에서 중간에 끊기므로 줄을 나눈다. */}
            <div><dt>신청 시작</dt><dd>{formatWhen(event.opensAt)}</dd></div>
            <div><dt>신청 마감</dt><dd>{formatWhen(event.closesAt)}</dd></div>
            <div><dt>취소 마감</dt><dd>{formatWhen(event.cancelUntil)}</dd></div>
            <div><dt>참가비</dt><dd>{event.fee || '무료'}</dd></div>
            {event.fee && event.account && (
              <div><dt>입금 계좌</dt><dd>{[account.bank, account.number].filter(Boolean).join(' ')}{account.holder && <><br /><small>예금주 {account.holder}</small></>}</dd></div>
            )}
            {event.description && <div><dt>안내</dt><dd className="note">{event.description}</dd></div>}
            {event.status !== 'draft' && <div><dt>신청 링크</dt><dd className="link-text">{eventLink(event)}</dd></div>}
          </dl>
        </details>

        {/* 환불 대기: 입금이 확인된 뒤 본인이 취소한 사람. 환불한 뒤 "환불 완료"를 누르면 아래 직접 취소 목록으로 내려간다. */}
        {refundsWaiting.length > 0 && (
          <section aria-label="환불 대기">
            <h2 className="section-label warn">환불 대기 {refundsWaiting.length}</h2>
            <CancellationList rows={refundsWaiting} fee={event.fee} action={(c) => (
              <button type="button" className="mark" onClick={() => void setRefunded(c, true)} aria-label={`{c.name} 환불 완료로 적기`}>환불 완료</button>
            )} />
          </section>
        )}

        {applications.length === 0 ? (
          <div className="empty">
            <UsersIcon />
            <strong>아직 신청이 없습니다</strong>
            {event.status !== 'draft' && <p>신청 링크를 복사해 부원에게 보내 주세요.</p>}
          </div>
        ) : (
          <>
            <section aria-label="참가 등록">
              <h2 className="section-label">참가 등록 {registered.length}</h2>
              <ApplicantList event={event} applications={registered} offset={0} onSelect={setSelected} onQuick={quickSet} />
            </section>
            {waiting.length > 0 && (
              <section aria-label="대기">
                <h2 className="section-label">대기 {waiting.length}</h2>
                <ApplicantList event={event} applications={waiting} offset={event.capacity} onSelect={setSelected} onQuick={quickSet} />
              </section>
            )}
          </>
        )}

        {/* 부원이 신청 화면에서 직접 취소한 기록. 입금한 사람이면 환불해야 하므로 남겨 둔다. */}
        {otherCancellations.length > 0 && (
          <section aria-label="직접 취소">
            <h2 className="section-label">직접 취소 {otherCancellations.length}</h2>
            {/* 환불한 사람은 표시해 두고, 잘못 눌렀으면 다시 눌러 환불 대기로 되돌린다. */}
            <CancellationList rows={otherCancellations} action={(c) => c.refund === 'done' && (
              <button type="button" className="mark on" aria-pressed="true" onClick={() => void setRefunded(c, false)} aria-label={`{c.name} 환불 완료, 누르면 환불 대기로 되돌림`}>환불 완료</button>
            )} />
          </section>
        )}
      </main>

      {toast}

      {selected && (
        <ApplicantSheet
          event={event}
          application={selected}
          index={selectedIndex}
          onClose={() => setSelected(null)}
          onChanged={(next) => { setSelected(next); void reload(); }}
          onRemoved={() => { show(`${selected.name} 님의 신청을 삭제했습니다`); setSelected(null); void reload(); }}
        />
      )}
      {adding && (
        <AddApplicantSheet
          event={event}
          applied={applications}
          onClose={() => setAdding(false)}
          onAdded={() => void reload()}
        />
      )}
      {editing && (
        <EventForm
          event={event}
          semester={semester}
          onClose={() => setEditing(false)}
          onSaved={(saved) => { setEvent(saved); setEditing(false); show('수정했습니다'); }}
          onRemoved={() => navigate('/events', { replace: true })}
        />
      )}
    </>
  );
}
