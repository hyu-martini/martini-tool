import { useEffect, useState } from 'react';
import { useSession } from '../auth/AuthGate';
import { equipmentStore, describeStock, isOverdue, formatDay, stockLevel, type GearLoan, type StockItem } from '../data/equipment';
import { JOIN_CHANGED, joinStore } from '../data/join';
import { useCached } from '../data/screenCache';
import { useSemester } from '../data/semester';
import NoticeBell, { type Notice } from './NoticeBell';

// 운영진 화면의 알림 버튼. 지금 챙겨야 할 것을 모아 보여준다.
// 처리할 가입 신청(회장·부회장만), 반납일이 지난 대여, 부족하거나 떨어진 재고.
export default function StaffBell() {
  const { isManager } = useSession();
  const semester = useSemester();
  const [pending, setPending] = useState(0);
  const [loans, setLoans] = useCached<GearLoan[]>('loans');
  const [stock, setStock] = useCached<StockItem[]>('stock');

  // 가입 신청은 회장·부회장만 읽을 수 있다. 못 불러와도 다른 알림은 보여준다.
  useEffect(() => {
    let stale = false;
    const check = () => {
      if (!isManager) return setPending(0);
      joinStore.listApplications(semester)
        .then((rows) => { if (!stale) setPending(rows.length); })
        .catch(() => {});
    };
    check();
    window.addEventListener(JOIN_CHANGED, check);
    return () => { stale = true; window.removeEventListener(JOIN_CHANGED, check); };
  }, [semester, isManager]);

  useEffect(() => equipmentStore.watchLoans(setLoans, () => {}), []);

  const needStock = stock === null;
  useEffect(() => {
    if (!needStock) return;
    let alive = true;
    equipmentStore.listStock().then((rows) => { if (alive) setStock(rows); }).catch(() => {});
    return () => { alive = false; };
  }, [needStock]);

  const notices: Notice[] = [];
  if (pending > 0) notices.push({ key: `join:${pending}`, title: `가입 신청 ${pending}건`, detail: '수락을 기다리고 있습니다', urgent: false, to: '/members/applications' });
  for (const loan of (loans ?? []).filter((l) => isOverdue(l))) {
    notices.push({ key: `late:${loan.id}`, title: `${loan.gearName} 반납일이 지났습니다`, detail: `${loan.name} · 반납 예정 ${formatDay(loan.dueDate)}`, urgent: true, to: '/more/loans' });
  }
  // 재고는 품목마다 한 줄씩 알린다. 누르면 비품 탭에서 그 품목의 창이 바로 열린다. 떨어진 것이 부족한 것보다 먼저 나온다.
  for (const level of ['empty', 'low'] as const) {
    for (const item of (stock ?? []).filter((s) => stockLevel(s) === level)) {
      notices.push({
        key: `${level}:${item.id}`,
        title: level === 'empty' ? `${item.name} 재고가 떨어졌습니다` : `${item.name} 재고가 부족합니다`,
        detail: level === 'empty' ? '남은 양 없음' : `남은 양 ${describeStock(item)}`,
        urgent: false, to: '/equipment', state: { openStock: item.id },
      });
    }
  }
  return <NoticeBell notices={notices} storageKey="martini-tool:staff-notices-seen" />;
}
