import { createContext, useContext, useEffect } from 'react';
import type { MemberSession } from '../auth/memberSession';
import { dayString, equipmentStore, formatDay, isOverdue, type GearLoan } from '../data/equipment';
import { eventStatus, eventStore, formatWhen, visibleToMember, type ClubEvent, type EventApplication } from '../data/events';
import { useCached } from '../data/screenCache';
import BrandBar from './BrandBar';
import NoticeBell, { type Notice } from './NoticeBell';

// 로그인한 부원. 부원 화면(MemberHome)이 넣어 주고, 상단 헤더가 알림을 만드는 데 쓴다.
export const MemberContext = createContext<MemberSession | null>(null);

interface EventRow { event: ClubEvent; mine: EventApplication | null }

const DAY = 86400000;

// 부원에게 알릴 것을 지금 자료에서 만들어 낸다.
// 비품 알림을 누르면 반납 창이, 행사 알림을 누르면 그 행사의 상세 창이 열린다.
function buildNotices(loans: GearLoan[], rows: EventRow[], now: number): Notice[] {
  const notices: Notice[] = [];
  const today = dayString(new Date(now));

  for (const loan of loans.filter((l) => l.status === 'borrowed')) {
    const base = { to: '/equipment', state: { openLoan: loan.id } };
    if (isOverdue(loan, today)) notices.push({ ...base, key: `late:${loan.id}`, title: `${loan.gearName} 반납일이 지났습니다`, detail: `반납 예정 ${formatDay(loan.dueDate)}`, urgent: true });
    else if (loan.dueDate === today) notices.push({ ...base, key: `due:${loan.id}`, title: `${loan.gearName} 오늘까지 반납입니다`, detail: `반납 예정 ${formatDay(loan.dueDate)}`, urgent: false });
    else notices.push({ ...base, key: `loan:${loan.id}`, title: `${loan.gearName} 대여 중`, detail: loan.dueDate ? `반납 예정 ${formatDay(loan.dueDate)}` : '반납 예정일 없음', urgent: false });
  }

  const upcoming = rows.filter((r) => r.event.endsAt > now).sort((a, b) => a.event.startsAt - b.event.startsAt);
  for (const { event, mine } of upcoming) {
    const base = { to: '/events', state: { openEvent: event.id } };
    if (mine) {
      // 내가 신청한 행사: 취소됨, 참가비 미확인, 곧 시작, 신청 완료 순으로 알린다.
      if (event.status === 'cancelled') {
        notices.push({ ...base, key: `cancelled:${event.id}`, title: `${event.title} 행사가 취소되었습니다`, detail: formatWhen(event.startsAt), urgent: true });
        continue;
      }
      if (event.fee && !mine.paid) notices.push({ ...base, key: `unpaid:${event.id}`, title: `${event.title} 참가비 입금 확인 전입니다`, detail: `참가비 ${event.fee}`, urgent: false });
      if (event.startsAt > now && event.startsAt - now <= DAY) notices.push({ ...base, key: `soon:${event.id}`, title: `${event.title} 곧 시작합니다`, detail: [formatWhen(event.startsAt), event.location].filter(Boolean).join(' · '), urgent: false });
      else notices.push({ ...base, key: `mine:${event.id}`, title: `${event.title} 신청 완료`, detail: formatWhen(event.startsAt), urgent: false });
    } else if (eventStatus(event, now) === 'open') {
      const closing = event.closesAt - now <= DAY;
      notices.push({ ...base, key: `${closing ? 'closing' : 'open'}:${event.id}`, title: closing ? `${event.title} 신청이 곧 마감됩니다` : `${event.title} 신청을 받고 있습니다`, detail: `마감 ${formatWhen(event.closesAt)}`, urgent: false });
    }
  }
  return notices;
}

// 부원 화면의 상단 헤더. 왼쪽에 글자가 들어간 로고, 오른쪽에 알림 버튼을 둔다. 스크롤해도 위에 고정된다.
export default function MemberHeader({ title }: { title: string }) {
  const member = useContext(MemberContext);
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

  return (
    <>
      <BrandBar>
        <NoticeBell notices={buildNotices(loans ?? [], rows ?? [], Date.now())} storageKey="martini-tool:member-notices-seen" />
      </BrandBar>
      <h1 className="sr-only">{title}</h1>
    </>
  );
}
