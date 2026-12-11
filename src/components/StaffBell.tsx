import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useSession } from '../auth/AuthGate';
import { JOIN_CHANGED, joinStore } from '../data/join';
import { useSemester } from '../data/semester';
import { BellIcon } from './icons';

// 운영진 화면의 알림 버튼. 누르면 가입 신청 화면으로 바로 가서 신청을 한 번에 다 본다.
// 처리할 신청이 있는 동안 건수가 계속 붙어 있다. 가입 신청은 회장·부회장과 관리자 계정만 보므로, 운영진에게는 버튼을 보여주지 않는다.
export default function StaffBell() {
  const { isManager } = useSession();
  const semester = useSemester();
  const [pending, setPending] = useState(0);

  // 못 불러와도 화면은 그대로 쓴다.
  useEffect(() => {
    if (!isManager) return;
    let stale = false;
    const check = () => {
      joinStore.listApplications(semester)
        .then((rows) => { if (!stale) setPending(rows.length); })
        .catch(() => {});
    };
    check();
    window.addEventListener(JOIN_CHANGED, check);
    return () => { stale = true; window.removeEventListener(JOIN_CHANGED, check); };
  }, [semester, isManager]);

  if (!isManager) return null;
  return (
    <Link to="/members/applications" className="icon-button bell" aria-label={pending ? `가입 신청 ${pending}건` : '가입 신청'}>
      <BellIcon />
      {pending > 0 && <span className="badge alert" aria-hidden="true">{pending}</span>}
    </Link>
  );
}
