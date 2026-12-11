import { useEffect, useState } from 'react';
import { useSession } from '../auth/AuthGate';
import { JOIN_CHANGED, joinStore } from './join';
import { useSemester } from './semester';

// 처리할 가입 신청 수. 하단 탭의 빨간 점과 상단 알림 버튼의 숫자가 함께 쓴다.
// 가입 신청은 회장·부회장과 관리자 계정만 보므로 운영진에게는 늘 0이다. 못 불러와도 화면은 그대로 쓴다.
// 신청을 처리하면(JOIN_CHANGED) 다시 세고, recheck 값이 바뀔 때도 다시 센다 (예: 화면을 옮길 때마다).
export function usePendingApplicationCount(recheck?: unknown): number {
  const { isManager } = useSession();
  const semester = useSemester();
  const [count, setCount] = useState(0);

  useEffect(() => {
    if (!isManager) return setCount(0);
    let stale = false;
    const check = () => {
      joinStore.listApplications(semester)
        .then((rows) => { if (!stale) setCount(rows.length); })
        .catch(() => {});
    };
    check();
    window.addEventListener(JOIN_CHANGED, check);
    return () => { stale = true; window.removeEventListener(JOIN_CHANGED, check); };
  }, [semester, isManager, recheck]);

  return count;
}
