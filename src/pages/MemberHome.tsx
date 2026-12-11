import LoadError from '../components/LoadError';
import { useCallback, useEffect, useState } from 'react';
import { Link, Navigate, Route, Routes } from 'react-router-dom';
import type { MemberSession } from '../auth/memberSession';
import MemberHeader, { MemberContext } from '../components/MemberHeader';
import PageHeader from '../components/PageHeader';
import RouteStage from '../components/RouteStage';
import TabBar, { type Tab } from '../components/TabBar';
import { BoxIcon, CalendarIcon, ChevronIcon, LogoutIcon, TagIcon, UserIcon } from '../components/icons';
import { eventStatus, formatWhen, STATUS_LABEL, TYPE_LABEL } from '../data/events';
import { loadMemberEvents, useMemberEvents, useMemberOverview, type MemberEventRow } from '../data/memberOverview';
import { semesterLabel } from '../data/members';
import { BINGO_STATUS_LABEL, bingoStore, type Bingo } from '../data/bingo';
import { describeError } from '../data/firebase';
import { useCached } from '../data/screenCache';
import ThemeToggle from '../components/ThemeToggle';
import BingoBoardPage from './BingoBoardPage';
import EventApplyPage from './EventApplyPage';
import MemberEquipment from './MemberEquipment';
import Skeleton from '../components/Skeleton';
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
// 행사는 운영진이 만든 실제 행사를 보여주고, 누르면 신청 화면(EventApplyPage)에서 신청·취소까지 한다. 비품은 MemberEquipment.tsx가 맡아 대여·반납까지 한다.
// 제휴는 아직 준비 중이라는 안내만 보여준다.
export default function MemberHome({ member, onLogout }: Props) {
  return (
    <MemberContext.Provider value={member}>
    <div className="app">
      <RouteStage>
      <Routes>
        <Route path="/events" element={<EventsTab member={member} />} />
        <Route path="/events/bingo/:id" element={<BingoBoardPage member={member} />} />
        <Route path="/events/:id" element={<EventApplyPage member={member} />} />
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

// ---------- 행사 ----------
function EventsTab({ member }: { member: MemberSession }) {
  const [rows, setRows] = useMemberEvents(member);
  const [loadError, setLoadError] = useState('');
  // 진행 중이거나 끝난 빙고 이벤트. 못 불러와도 행사 목록은 보여준다.
  const [bingos, setBingos] = useCached<Bingo[]>(`member-bingos:${member.semester}`);

  const reload = useCallback(async () => {
    setLoadError('');
    void bingoStore.listForMember(member.semester).then(setBingos).catch(() => {});
    try {
      setRows(await loadMemberEvents(member));
    } catch (error) {
      setLoadError(describeError(error));
    }
  }, [member.semester, member.studentId, setRows, setBingos]);

  useEffect(() => { void reload(); }, [reload]);

  // 끝난 행사는 아래에 접어 둔다. 앞으로의 행사는 가까운 순, 지난 행사는 최근 순.
  const now = Date.now();
  const upcoming = (rows ?? []).filter((r) => r.event.endsAt > now).sort((a, b) => a.event.startsAt - b.event.startsAt);
  const past = (rows ?? []).filter((r) => r.event.endsAt <= now).sort((a, b) => b.event.startsAt - a.event.startsAt);

  return (
    <>
      <MemberHeader title="행사" />
      <PullToRefresh onRefresh={reload} />
      <main className="content">
        {loadError ? (
          <LoadError title="행사를 불러오지 못했습니다" message={loadError} onRetry={() => void reload()} />
        ) : rows === null ? (
          <Skeleton kind="cards" />
        ) : (
          <>
            {/* 예정된 행사는 처음부터 펼쳐 두고, 지난 행사는 접어 둔다. 제목을 누르면 펼치거나 접는다.
                예정된 행사는 하나도 없어도 구역을 보여주고, 지난 행사는 있을 때만 보여준다. */}
            {bingos && bingos.length > 0 && (
              <section aria-label="이벤트">
                <h2 className="section-label">이벤트</h2>
                <ul className="cards">
                  {bingos.map((bingo) => (
                    <li key={bingo.id}>
                      <Link to={`/events/bingo/${bingo.id}`} className="card">
                        <div className="card-top">
                          <span className="badges">
                            <span className={`badge ${bingo.status === 'open' ? 'accent' : ''}`}>{BINGO_STATUS_LABEL[bingo.status]}</span>
                            <span className="badge dashed">빙고</span>
                          </span>
                          <ChevronIcon />
                        </div>
                        <strong>{bingo.title}</strong>
                        {bingo.description && <small>{bingo.description}</small>}
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            <details className="fold" open>
              <summary>예정된 행사 <span>{upcoming.length}</span><ChevronIcon /></summary>
              {upcoming.length > 0 ? <EventCards rows={upcoming} now={now} /> : <p className="hint flush">예정된 행사가 없습니다</p>}
            </details>
            {past.length > 0 && (
              <details className="fold">
                <summary>지난 행사 <span>{past.length}</span><ChevronIcon /></summary>
                <EventCards rows={past} now={now} />
              </details>
            )}
          </>
        )}
      </main>
    </>
  );
}

// 카드를 누르면 그 행사의 신청 화면으로 간다.
function EventCards({ rows, now }: { rows: MemberEventRow[]; now: number }) {
  return (
    <ul className="cards">
      {rows.map(({ event, mine }) => {
        const status = eventStatus(event, now);
        return (
          <li key={event.id}>
            <Link to={`/events/${event.id}`} className="card">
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
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

// ---------- 제휴 ----------
// 아직 등록된 제휴가 없다. 지어낸 가게와 할인을 보여주면 부원이 실제 혜택으로 알 수 있어서, 준비 중이라고만 알린다.
function PartnersTab() {
  return (
    <>
      <MemberHeader title="제휴" />
      <main className="content">
        <div className="empty">
          <TagIcon />
          <strong>제휴 혜택을 준비하고 있습니다</strong>
          <p>제휴처가 정해지면 여기에서 볼 수 있습니다.</p>
        </div>
      </main>
    </>
  );
}

// 내 정보: 로그인한 이름과 학번, 그리고 지금 신청해 둔 행사와 빌린 비품의 수. 줄을 누르면 그 탭으로 간다.
function MyTab({ member, onLogout }: Props) {
  const [busy, setBusy] = useState(false);
  const { loans, rows } = useMemberOverview(member);
  const now = Date.now();
  const applied = rows?.filter((r) => r.mine && r.event.endsAt > now && r.event.status === 'open').length;
  const borrowed = loans?.filter((l) => l.status === 'borrowed').length;
  const count = (value: number | undefined, unit: string) => (value === undefined ? '' : value > 0 ? `${value}${unit}` : '없음');
  return (
    <>
      {/* 운영진의 더보기와 같은 모양: 로고 줄 없이 오른쪽 위에 테마 전환과 로그아웃만 둔다. */}
      <PageHeader title="내 정보" toolsOnly>
        <>
          <ThemeToggle />
          <button type="button" className="icon-button" disabled={busy} onClick={() => { setBusy(true); void onLogout(); }} aria-label="로그아웃"><LogoutIcon /></button>
        </>
      </PageHeader>
      <main className="content">
        <section className="hero" aria-label="내 계정">
          <span className="hero-avatar" aria-hidden="true">{member.name.slice(0, 1)}</span>
          <strong>{member.name}</strong>
          <small>{member.studentId}</small>
        </section>

        <section className="menu-group" aria-label="내 활동">
          <h2>{semesterLabel(member.semester)}</h2>
          <ul className="list">
            <li>
              <Link to="/events" className="row">
                <span className="row-icon" aria-hidden="true"><CalendarIcon /></span>
                <span className="row-text"><strong>신청한 행사</strong></span>
                <span className="badge">{count(applied, '개')}</span>
                <ChevronIcon />
              </Link>
            </li>
            <li>
              <Link to="/equipment" className="row">
                <span className="row-icon" aria-hidden="true"><BoxIcon /></span>
                <span className="row-text"><strong>빌린 비품</strong></span>
                <span className="badge">{count(borrowed, '개')}</span>
                <ChevronIcon />
              </Link>
            </li>
          </ul>
        </section>
      </main>
    </>
  );
}
