import { useCallback, useEffect, useState } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import type { MemberSession } from '../auth/memberSession';
import MemberHeader, { MemberContext } from '../components/MemberHeader';
import { consumeNoticeState } from '../components/NoticeBell';
import PageHeader from '../components/PageHeader';
import RouteStage from '../components/RouteStage';
import Sheet from '../components/Sheet';
import TabBar, { type Tab } from '../components/TabBar';
import { useToast } from '../components/Toast';
import { BoxIcon, CalendarIcon, ChevronIcon, LogoutIcon, MoonIcon, SunIcon, TagIcon, UserIcon } from '../components/icons';
import { canCancel, eventStatus, eventStore, formatWhen, STATUS_LABEL, TYPE_LABEL, visibleToMember, type ClubEvent, type EventApplication } from '../data/events';
import { describeError } from '../data/firebase';
import { toggleTheme, useTheme } from '../data/theme';
import MemberEquipment from './MemberEquipment';
import Skeleton from '../components/Skeleton';
import { useCached } from '../data/screenCache';
import PullToRefresh from '../components/PullToRefresh';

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
// 행사는 운영진이 만든 실제 행사를 보여주고 신청·취소까지 한다. 비품은 MemberEquipment.tsx가 맡아 대여·반납까지 한다.
// 제휴는 구성만 보여주는 가짜 자료다.
export default function MemberHome({ member, onLogout }: Props) {
  return (
    <MemberContext.Provider value={member}>
    <div className="app">
      <RouteStage>
      <Routes>
        <Route path="/events" element={<EventsTab member={member} />} />
        <Route path="/equipment" element={<MemberEquipment member={member} />} />
        <Route path="/partners" element={<PartnersTab />} />
        <Route path="/my" element={<MyTab member={member} onLogout={onLogout} />} />
        <Route path="*" element={<Navigate to="/events" replace />} />
      </Routes>
      </RouteStage>
      <TabBar tabs={tabs} />
    </div>
    </MemberContext.Provider>
  );
}

// ---------- 행사 (실제 자료) ----------
interface Row {
  event: ClubEvent;
  mine: EventApplication | null; // 내 신청
}

function EventsTab({ member }: { member: MemberSession }) {
  const [rows, setRows] = useCached<Row[]>(`member-events:${member.semester}:${member.studentId}`);
  const [loadError, setLoadError] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const { show, toast } = useToast();

  const reload = useCallback(async () => {
    setLoadError('');
    try {
      const events = await eventStore.listForMember(member.semester);
      // 내 신청 여부는 못 읽어도 행사 목록은 보여준다. 숨긴 행사는 내가 신청한 것만 남긴다.
      const all = await Promise.all(events.map(async (event) => ({ event, mine: await eventStore.myApplication(event, member.studentId).catch(() => null) })));
      setRows(all.filter((row) => visibleToMember(row.event, row.mine !== null)));
    } catch (error) {
      setLoadError(describeError(error));
    }
  }, [member.semester, member.studentId]);

  useEffect(() => { void reload(); }, [reload]);

  // 알림에서 넘어왔으면 그 행사의 상세 창을 바로 연다.
  // 받은 번호는 곧바로 지워서, 창을 닫은 뒤 뒤로 가기나 새로고침으로 다시 열리지 않게 한다.
  const location = useLocation();
  const openEvent = (location.state as { openEvent?: string } | null)?.openEvent;
  useEffect(() => {
    if (!openEvent) return;
    setSelected(openEvent);
    consumeNoticeState();
  }, [openEvent]);

  // 끝난 행사는 아래에 접어 둔다. 앞으로의 행사는 가까운 순, 지난 행사는 최근 순.
  const now = Date.now();
  const upcoming = (rows ?? []).filter((r) => r.event.endsAt > now).sort((a, b) => a.event.startsAt - b.event.startsAt);
  const past = (rows ?? []).filter((r) => r.event.endsAt <= now).sort((a, b) => b.event.startsAt - a.event.startsAt);
  const open = rows?.find((r) => r.event.id === selected) ?? null;

  return (
    <>
      <MemberHeader title="행사" />
      <PullToRefresh onRefresh={reload} />
      <main className="content">
        {loadError ? (
          <div className="empty" role="alert">
            <strong>행사를 불러오지 못했습니다</strong>
            <p>{loadError}</p>
            <button type="button" className="button small" onClick={() => void reload()}>다시 시도</button>
          </div>
        ) : rows === null ? (
          <Skeleton kind="cards" />
        ) : (
          <>
            {/* 두 구역 모두 제목을 달아 처음부터 펼쳐 둔다. 제목을 누르면 접을 수 있다.
                예정된 행사는 하나도 없어도 구역을 보여주고, 지난 행사는 있을 때만 보여준다. */}
            <details className="fold" open>
              <summary>예정된 행사 <span>{upcoming.length}</span><ChevronIcon /></summary>
              {upcoming.length > 0 ? <EventCards rows={upcoming} now={now} onSelect={setSelected} /> : <p className="hint flush">예정된 행사가 없습니다</p>}
            </details>
            {past.length > 0 && (
              <details className="fold" open>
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
const PARTNERS = [
  { name: '예시 바 A', benefit: '칵테일 10% 할인', note: '부원 화면 제시' },
  { name: '예시 주류 상점 B', benefit: '리큐르 5% 할인', note: '행사용 대량 구매 가능' },
  { name: '예시 카페 C', benefit: '음료 1잔당 500원 할인', note: '평일만' },
];

const DummyNote = () => (
  <p className="dummy-note"><span className="badge dashed">더미 화면</span> 구성만 보여주는 가짜 자료입니다.</p>
);

function PartnersTab() {
  return (
    <>
      <MemberHeader title="제휴" />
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
  const theme = useTheme();
  return (
    <>
      {/* 운영진의 더보기와 같은 모양: 로고 줄의 오른쪽에 테마 전환과 로그아웃을 둔다. */}
      <PageHeader title="내 정보" floating>
        <>
          <button type="button" className="icon-button" onClick={toggleTheme} aria-label={theme === 'dark' ? '밝은 테마로 바꾸기' : '어두운 테마로 바꾸기'}>
            {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
          </button>
          <button type="button" className="icon-button" disabled={busy} onClick={() => { setBusy(true); void onLogout(); }} aria-label="로그아웃"><LogoutIcon /></button>
        </>
      </PageHeader>
      <main className="content">
        <section className="hero" aria-label="내 계정">
          <span className="hero-avatar" aria-hidden="true">{member.name.slice(0, 1)}</span>
          <strong>{member.name}</strong>
          <small>{member.studentId}</small>
        </section>
        <ul className="list">
          {['회비 납부 확인'].map((menu) => (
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
