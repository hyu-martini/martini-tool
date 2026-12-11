import { useEffect, useState } from 'react';
import { useSession } from '../auth/AuthGate';
import { equipmentStore, describeStock, isOverdue, formatDay, stockLevel, type GearLoan, type StockItem } from '../data/equipment';
import { JOIN_CHANGED, joinStore } from '../data/join';
import { useCached } from '../data/screenCache';
import { useSemester } from '../data/semester';
import NoticeBell, { type Notice } from './NoticeBell';

// 운영진 화면의 알림 버튼. 지금 챙겨야 할 것을 모아 보여준다.
// 처리할 가입 신청(회장·부회장만), 반납일이 지난 대여, 부족한 재고.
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
  // 부족한 재고는 품목마다 한 줄씩 알린다. 누르면 비품 탭에서 그 품목의 창이 바로 열린다.
  // 다 떨어진 품목은 알리지 않는다 (더 쓰지 않아 0으로 둔 품목이 계속 뜨지 않게).
  for (const item of (stock ?? []).filter((s) => stockLevel(s) === 'low')) {
    notices.push({ key: `low:${item.id}`, title: `${item.name} 재고가 부족합니다`, detail: `남은 양 ${describeStock(item)}`, urgent: false, to: '/equipment', state: { openStock: item.id } });
  }
  return <NoticeBell notices={notices} storageKey="martini-tool:staff-notices-seen" />;
}
