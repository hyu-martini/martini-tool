import { createContext, useContext, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { MemberSession } from '../auth/memberSession';
import { equipmentStore, formatDay, isOverdue, type GearLoan } from '../data/equipment';
import { eventStatus, eventStore, formatWhen, visibleToMember, type ClubEvent, type EventApplication } from '../data/events';
import { useCached } from '../data/screenCache';
import Sheet from './Sheet';
import { BellIcon, ChevronIcon } from './icons';

// 로그인한 부원. 부원 화면(MemberHome)이 넣어 주고, 상단 헤더가 알림을 만드는 데 쓴다.
export const MemberContext = createContext<MemberSession | null>(null);

interface EventRow { event: ClubEvent; mine: EventApplication | null }
interface Notice { key: string; title: string; detail: string; urgent: boolean; to: string } // to: 눌렀을 때 갈 탭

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
    if (!mine && eventStatus(event, now) === 'open') notices.push({ key: `open:${event.id}`, title: `${event.title} 신청을 받고 있습니다`, detail: `마감 ${formatWhen(event.closesAt)}`, urgent: false, to: '/events' });
  }
  for (const { event, mine } of upcoming) {
    if (mine && event.status === 'open') notices.push({ key: `mine:${event.id}`, title: `${event.title} 신청 완료`, detail: formatWhen(event.startsAt), urgent: false, to: '/events' });
  }
  return notices;
}

// 부원 화면의 상단 헤더. 왼쪽에 글자가 들어간 로고, 오른쪽에 알림 버튼을 둔다.
// 위에 고정하지 않고 내용과 함께 스크롤된다. 아직 열어 보지 않은 알림이 있으면 버튼에 개수가 붙는다.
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

  // 알림을 누르면 그 탭으로 간다. 시트가 쌓아 둔 방문 기록 자리를 그대로 바꿔 써서,
  // 뒤로 가기를 누르면 닫힌 시트가 아니라 원래 보던 탭으로 돌아간다.
  const go = (to: string) => {
    navigate(to, { replace: true });
    setOpen(false);
  };

  return (
    <header className="page-header tab-head member-head">
      <h1 className="sr-only">{title}</h1>
      <div className="header-row">
        <img className="wordmark" src="/wordmark.png" alt="Martini" width="98" height="22" />
        <button type="button" className="icon-button bell" onClick={openSheet} aria-label={unread ? `알림 ${unread}건` : '알림'}>
          <BellIcon />
          {unread > 0 && <span className="badge alert" aria-hidden="true">{unread}</span>}
        </button>
      </div>
      {open && (
        <Sheet title="알림" onClose={() => setOpen(false)}>
          {notices.length === 0 ? (
            <p className="hint flush">새 알림이 없습니다</p>
          ) : (
            <ul className="notice-list">
              {notices.map((n) => (
                <li key={n.key} className={n.urgent ? 'urgent' : undefined}>
                  <button type="button" onClick={() => go(n.to)}>
                    <span><strong>{n.title}</strong><small>{n.detail}</small></span>
                    <ChevronIcon />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Sheet>
      )}
    </header>
  );
}
