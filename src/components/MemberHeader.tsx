import { createContext, useContext, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { MemberSession } from '../auth/memberSession';
import { equipmentStore, formatDay, isOverdue, type GearLoan } from '../data/equipment';
import { eventStatus, eventStore, formatWhen, visibleToMember, type ClubEvent, type EventApplication } from '../data/events';
import { useCached } from '../data/screenCache';
import BrandBar from './BrandBar';
import Sheet from './Sheet';
import { BellIcon, ChevronIcon } from './icons';

// 로그인한 부원. 부원 화면(MemberHome)이 넣어 주고, 상단 헤더가 알림을 만드는 데 쓴다.
export const MemberContext = createContext<MemberSession | null>(null);

interface EventRow { event: ClubEvent; mine: EventApplication | null }
interface Notice { key: string; title: string; detail: string; urgent: boolean; to: string; eventId?: string } // to: 눌렀을 때 갈 탭. eventId가 있으면 그 행사의 상세 창까지 연다

const SEEN_KEY = 'martini-tool:member-notices-seen';
const readSeen = (): string[] => { try { return JSON.parse(localStorage.getItem(SEEN_KEY) ?? '[]') as string[]; } catch { return []; } };

// 부원에게 알릴 것을 지금 자료에서 만들어 낸다. 따로 저장하는 알림은 없다.
// 반납할 비품, 신청할 수 있는 행사, 신청해 둔 다가오는 행사 순서로 보여준다.
function buildNotices(loans: GearLoan[], rows: EventRow[], now: number): Notice[] {
  const notices: Notice[] = [];
  for (const loan of loans.filter((l) => l.status === 'borrowed')) {
    if (isOverdue(loan)) notices.push({ key: `late:${loan.id}`, title: `${loan.gearName} 반납일이 지났습니다`, detail: `반납 예정 ${formatDay(loan.dueDate)}`, urgent: true, to: '/equipment' });
    else if (loan.dueDate) notices.push({ key: `loan:${loan.id}`, title: `${loan.gearName} 대여 중`, detail: `반납 예정 ${formatDay(loan.dueDate)}`, urgent: false, to: '/equipment' });
  }
  const upcoming = rows.filter((r) => r.event.endsAt > now).sort((a, b) => a.event.startsAt - b.event.startsAt);
  for (const { event, mine } of upcoming) {
    if (!mine && eventStatus(event, now) === 'open') notices.push({ key: `open:${event.id}`, title: `${event.title} 신청을 받고 있습니다`, detail: `마감 ${formatWhen(event.closesAt)}`, urgent: false, to: '/events', eventId: event.id });
  }
  for (const { event, mine } of upcoming) {
    if (mine && event.status === 'open') notices.push({ key: `mine:${event.id}`, title: `${event.title} 신청 완료`, detail: formatWhen(event.startsAt), urgent: false, to: '/events', eventId: event.id });
  }
  return notices;
}

// 부원 화면의 상단 헤더. 왼쪽에 글자가 들어간 로고, 오른쪽에 알림 버튼을 둔다.
// 스크롤해도 위에 고정된다. 아직 열어 보지 않은 알림이 있으면 버튼에 개수가 붙는다.
export default function MemberHeader({ title }: { title: string }) {
  const member = useContext(MemberContext);
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState(readSeen);
  const [loans, setLoans] = useCached<GearLoan[]>(`my-loans:${member?.studentId}`);
  const [rows, setRows] = useCached<EventRow[]>(`member-events:${member?.semester}:${member?.studentId}`);

  useEffect(() => {
    if (!member) return;
    return equipmentStore.watchMyLoans(member.studentId, setLoans, () => {});
  }, [member?.studentId]);

  // 행사 탭이 이미 불러왔으면 그 자료를 쓰고, 아니면 여기서 한 번 불러온다.
  const needEvents = rows === null;
  useEffect(() => {
    if (!member || !needEvents) return;
    let alive = true;
    void (async () => {
      try {
        const events = await eventStore.listForMember(member.semester);
        const all = await Promise.all(events.map(async (event) => ({ event, mine: await eventStore.myApplication(event, member.studentId).catch(() => null) })));
        if (alive) setRows(all.filter((row) => visibleToMember(row.event, row.mine !== null)));
      } catch { /* 알림은 못 불러와도 화면을 막지 않는다 */ }
    })();
    return () => { alive = false; };
  }, [member?.semester, member?.studentId, needEvents]);

  const notices = buildNotices(loans ?? [], rows ?? [], Date.now());
  const unread = notices.filter((n) => !seen.includes(n.key)).length;

  const openSheet = () => {
    setOpen(true);
    const keys = notices.map((n) => n.key);
    setSeen(keys);
    try { localStorage.setItem(SEEN_KEY, JSON.stringify(keys)); } catch { /* 저장하지 못해도 알림은 보여준다 */ }
  };

  // 알림을 누르면 그 탭으로 간다. 먼저 시트를 닫아 시트가 쌓아 둔 방문 기록이 빠지기를 기다린 뒤에 이동한다.
  // 순서를 지키지 않으면 시트의 기록 정리와 이동이 엇갈려, 원래 보던 탭이 방문 기록에서 사라진다.
  const go = (notice: Notice) => {
    const state = notice.eventId ? { openEvent: notice.eventId } : null;
    const same = window.location.pathname === notice.to;
    let moved = false;
    const move = () => {
      if (moved) return;
      moved = true;
      window.removeEventListener('popstate', move);
      // 뒤로 가기가 처리되는 도중에 곧바로 이동하면 브라우저가 새 기록을 쌓지 않고 덮어쓸 수 있어 한 박자 늦춘다.
      window.setTimeout(() => navigate(notice.to, { replace: same, state }), 0);
    };
    window.addEventListener('popstate', move);
    window.setTimeout(move, 400); // 기록이 빠졌다는 신호가 오지 않아도 이동은 한다
    setOpen(false);
  };

  return (
    <>
      <BrandBar>
        <button type="button" className="icon-button bell" onClick={openSheet} aria-label={unread ? `알림 ${unread}건` : '알림'}>
          <BellIcon />
          {unread > 0 && <span className="badge alert" aria-hidden="true">{unread}</span>}
        </button>
      </BrandBar>
      <h1 className="sr-only">{title}</h1>
      {open && (
        <Sheet title="알림" onClose={() => setOpen(false)}>
          {notices.length === 0 ? (
            <p className="hint flush">새 알림이 없습니다</p>
          ) : (
            <ul className="notice-list">
              {notices.map((n) => (
                <li key={n.key} className={n.urgent ? 'urgent' : undefined}>
                  <button type="button" onClick={() => go(n)}>
                    <span><strong>{n.title}</strong><small>{n.detail}</small></span>
                    <ChevronIcon />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Sheet>
      )}
    </>
  );
}
