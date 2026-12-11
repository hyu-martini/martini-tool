import { useCallback, useEffect, useState } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import type { MemberSession } from '../auth/memberSession';
import PageHeader from '../components/PageHeader';
import Sheet from '../components/Sheet';
import TabBar, { type Tab } from '../components/TabBar';
import { useToast } from '../components/Toast';
import { BoxIcon, CalendarIcon, ChevronIcon, TagIcon, UserIcon } from '../components/icons';
import { canCancel, eventStatus, eventStore, formatWhen, STATUS_LABEL, TYPE_LABEL, type ClubEvent, type EventApplication } from '../data/events';
import { describeError } from '../data/firebase';
import { semesterLabel } from '../data/members';

interface Props {
  member: MemberSession;
  onLogout: () => Promise<void>;
}

const tabs: Tab[] = [
  { to: '/events', label: '행사', icon: CalendarIcon },
  { to: '/equipment', label: '비품', icon: BoxIcon },
  { to: '/partners', label: '제휴', icon: TagIcon },
  { to: '/my', label: '내 정보', icon: UserIcon },
];

// 부원이 이름과 학번으로 들어오면 보는 화면. 운영 화면과 같은 틀(상단, 카드·목록, 하단 탭)을 쓴다.
// 행사는 운영진이 만든 실제 행사를 보여주고 신청·취소까지 한다. 비품과 제휴는 구성만 보여주는 가짜 자료다.
export default function MemberHome({ member, onLogout }: Props) {
  return (
    <div className="app">
      <Routes>
        <Route path="/events" element={<EventsTab member={member} />} />
        <Route path="/equipment" element={<EquipmentTab />} />
        <Route path="/partners" element={<PartnersTab />} />
        <Route path="/my" element={<MyTab member={member} onLogout={onLogout} />} />
        <Route path="*" element={<Navigate to="/events" replace />} />
      </Routes>
      <TabBar tabs={tabs} />
    </div>
  );
}

// ---------- 행사 (실제 자료) ----------
interface Row {
  event: ClubEvent;
  mine: EventApplication | null; // 내 신청
}

function EventsTab({ member }: { member: MemberSession }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const { show, toast } = useToast();

  const reload = useCallback(async () => {
    setLoadError('');
    try {
      const events = await eventStore.listForMember(member.semester);
      // 내 신청 여부는 못 읽어도 행사 목록은 보여준다.
      setRows(await Promise.all(events.map(async (event) => ({ event, mine: await eventStore.myApplication(event, member.studentId).catch(() => null) }))));
    } catch (error) {
      setLoadError(describeError(error));
    }
  }, [member.semester, member.studentId]);

  useEffect(() => { void reload(); }, [reload]);

  // 끝난 행사는 아래에 접어 둔다. 앞으로의 행사는 가까운 순, 지난 행사는 최근 순.
  const now = Date.now();
  const upcoming = (rows ?? []).filter((r) => r.event.endsAt > now).sort((a, b) => a.event.startsAt - b.event.startsAt);
  const past = (rows ?? []).filter((r) => r.event.endsAt <= now).sort((a, b) => b.event.startsAt - a.event.startsAt);
  const open = rows?.find((r) => r.event.id === selected) ?? null;

  return (
    <>
      <PageHeader title="행사">
        <div className="header-row">
          <p className="roster-label">{semesterLabel(member.semester)}{rows && <strong>{rows.length}개</strong>}</p>
        </div>
      </PageHeader>
      <main className="content">
        {loadError ? (
          <div className="empty" role="alert">
            <strong>행사를 불러오지 못했습니다</strong>
            <p>{loadError}</p>
            <button type="button" className="button small" onClick={() => void reload()}>다시 시도</button>
          </div>
        ) : rows === null ? (
          <div className="empty" role="status"><p>불러오는 중</p></div>
        ) : rows.length === 0 ? (
          <div className="empty">
            <CalendarIcon />
            <strong>{semesterLabel(member.semester)} 행사가 없습니다</strong>
          </div>
        ) : (
          <>
            {upcoming.length > 0 ? <EventCards rows={upcoming} now={now} onSelect={setSelected} /> : <p className="hint flush">예정된 행사가 없습니다.</p>}
            {past.length > 0 && (
              <details className="fold">
                <summary>지난 행사 <span>{past.length}</span><ChevronIcon /></summary>
                <EventCards rows={past} now={now} onSelect={setSelected} />
              </details>
            )}
          </>
        )}
      </main>
      {toast}

      {open && (
        <EventSheet
          row={open}
          member={member}
          onClose={() => setSelected(null)}
          onChanged={(message) => { show(message); void reload(); }}
        />
      )}
    </>
  );
}

function EventCards({ rows, now, onSelect }: { rows: Row[]; now: number; onSelect: (id: string) => void }) {
  return (
    <ul className="cards">
      {rows.map(({ event, mine }) => {
        const status = eventStatus(event, now);
        return (
          <li key={event.id}>
            <button type="button" className="card" onClick={() => onSelect(event.id)}>
              <div className="card-top">
                <span className="badges">
                  <span className={`badge ${status === 'open' ? 'accent' : ''}`}>{STATUS_LABEL[status]}</span>
                  <span className="badge dashed">{TYPE_LABEL[event.type]}</span>
                  {mine && <span className="badge accent">신청 완료</span>}
                </span>
                <ChevronIcon />
              </div>
              <strong>{event.title}</strong>
              <small>{formatWhen(event.startsAt)}{event.location && ` · ${event.location}`}</small>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

interface EventSheetProps {
  row: Row;
  member: MemberSession;
  onClose: () => void;
  onChanged: (message: string) => void;
}

// 행사 안내와 내 신청. 로그인한 이름과 학번으로 바로 신청하고, 취소 마감 전에는 직접 취소한다.
function EventSheet({ row: { event, mine }, member, onClose, onChanged }: EventSheetProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [cancelling, setCancelling] = useState(false);
  const status = eventStatus(event);
  const me = { name: member.name, studentId: member.studentId };

  async function run(action: () => Promise<void>, message: string) {
    setBusy(true);
    setError('');
    try {
      await action();
      setCancelling(false);
      onChanged(message);
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet title={event.title} onClose={onClose}>
      <div className="badges">
        <span className={`badge ${status === 'open' ? 'accent' : ''}`}>{STATUS_LABEL[status]}</span>
        <span className="badge dashed">{TYPE_LABEL[event.type]}</span>
        {mine && <span className="badge accent">신청 완료</span>}
        {mine && event.fee && <span className={`badge ${mine.paid ? 'accent' : ''}`}>{mine.paid ? '입금 확인' : '입금 전'}</span>}
      </div>

      <dl className="detail">
        <div><dt>일시</dt><dd>{formatWhen(event.startsAt)} ~ {formatWhen(event.endsAt)}</dd></div>
        {event.location && <div><dt>장소</dt><dd>{event.location}</dd></div>}
        <div><dt>신청</dt><dd>{formatWhen(event.opensAt)} ~ {formatWhen(event.closesAt)}</dd></div>
        <div><dt>정원</dt><dd>{event.capacity}명</dd></div>
        <div><dt>참가비</dt><dd>{event.fee || '무료'}{event.fee && event.account && <><br /><small>{event.account}</small></>}</dd></div>
        {event.description && <div><dt>안내</dt><dd className="note">{event.description}</dd></div>}
      </dl>

      {error && <p className="error" role="alert">{error}</p>}

      {mine ? (
        cancelling ? (
          <div className="confirm">
            <p>{event.title} 신청을 취소할까요?<br /><small>다시 신청하면 신청 순서가 맨 뒤가 됩니다.</small></p>
            <div className="actions">
              <button type="button" className="button" onClick={() => setCancelling(false)}>돌아가기</button>
              <button type="button" className="button danger" disabled={busy} onClick={() => void run(() => eventStore.cancel(event, me), '신청을 취소했습니다')}>신청 취소</button>
            </div>
          </div>
        ) : (
          <div className="actions">
            {canCancel(event) && <button type="button" className="button danger-text narrow" onClick={() => setCancelling(true)}>신청 취소</button>}
            <button type="button" className="button primary" onClick={onClose}>닫기</button>
          </div>
        )
      ) : (
        <div className="actions">
          <button type="button" className="button primary" disabled={busy || status !== 'open'} onClick={() => void run(() => eventStore.apply(event, me), '신청했습니다')}>
            {busy ? '신청 중' : status === 'open' ? '참가 신청' : STATUS_LABEL[status]}
          </button>
        </div>
      )}
    </Sheet>
  );
}

// ---------- 가짜 자료 ----------
const ITEMS = [
  { name: '보스턴 셰이커', total: 6, available: 4 },
  { name: '지거', total: 8, available: 8 },
  { name: '바 스푼', total: 8, available: 5 },
  { name: '스트레이너', total: 5, available: 0 },
  { name: '믹싱 글라스', total: 3, available: 2 },
];
const PARTNERS = [
  { name: '예시 바 A', benefit: '칵테일 10% 할인', note: '부원 화면 제시' },
  { name: '예시 주류 상점 B', benefit: '리큐르 5% 할인', note: '행사용 대량 구매 가능' },
  { name: '예시 카페 C', benefit: '음료 1잔당 500원 할인', note: '평일만' },
];

const DummyNote = () => (
  <p className="dummy-note"><span className="badge dashed">더미 화면</span> 구성만 보여주는 가짜 자료입니다.</p>
);

function EquipmentTab() {
  return (
    <>
      <PageHeader title="비품" />
      <main className="content">
        <DummyNote />
        <ul className="list">
          {ITEMS.map((item) => (
            <li key={item.name}>
              <div className="row static">
                <span className="row-text">
                  <strong>{item.name}</strong>
                  <small>보유 {item.total}개</small>
                </span>
                <span className={`badge ${item.available ? 'accent' : ''}`}>{item.available ? `대여 가능 ${item.available}` : '모두 대여 중'}</span>
              </div>
            </li>
          ))}
        </ul>
      </main>
    </>
  );
}

function PartnersTab() {
  return (
    <>
      <PageHeader title="제휴" />
      <main className="content">
        <DummyNote />
        <ul className="list">
          {PARTNERS.map((partner) => (
            <li key={partner.name}>
              <div className="row static">
                <span className="avatar" aria-hidden="true">{partner.name.slice(-1)}</span>
                <span className="row-text">
                  <strong>{partner.name}</strong>
                  <small>{partner.note}</small>
                </span>
                <span className="badge accent">{partner.benefit}</span>
              </div>
            </li>
          ))}
        </ul>
      </main>
    </>
  );
}

// 내 정보는 실제 로그인 정보다. 아래 메뉴는 자리만 잡아 둔 것이다.
function MyTab({ member, onLogout }: Props) {
  const [busy, setBusy] = useState(false);
  return (
    <>
      <PageHeader title="내 정보" />
      <main className="content">
        <section className="account">
          <span className="avatar large" aria-hidden="true">{member.name.slice(0, 1)}</span>
          <div className="row-text">
            <strong>{member.name}</strong>
            <small>{member.studentId} · {semesterLabel(member.semester)} 부원</small>
          </div>
          <button type="button" className="button small" disabled={busy} onClick={() => { setBusy(true); void onLogout(); }}>로그아웃</button>
        </section>
        <ul className="list">
          {['회비 납부 확인', '비품 대여 내역'].map((menu) => (
            <li key={menu}>
              <div className="row static muted">
                <span className="row-text"><strong>{menu}</strong></span>
                <span className="badge dashed">준비 중</span>
              </div>
            </li>
          ))}
        </ul>
      </main>
    </>
  );
}
