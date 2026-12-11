import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { BoxIcon, CalendarIcon, MenuIcon, UsersIcon } from './components/icons';
import { JOIN_CHANGED, joinStore } from './data/join';
import { currentSemester } from './data/members';
import MembersPage from './pages/MembersPage';
import ApplicationsPage from './pages/ApplicationsPage';
import EventsPage from './pages/EventsPage';
import EquipmentPage from './pages/EquipmentPage';
import MorePage from './pages/MorePage';
import StaffPage from './pages/StaffPage';

const tabs = [
  { to: '/members', label: '명부', icon: UsersIcon },
  { to: '/events', label: '행사', icon: CalendarIcon },
  { to: '/equipment', label: '비품', icon: BoxIcon },
  { to: '/more', label: '더보기', icon: MenuIcon },
];

// 처리할 가입 신청이 있는지. 화면을 옮기거나 신청을 처리할 때마다 다시 확인한다.
function usePendingApplications(): boolean {
  const { pathname } = useLocation();
  const [pending, setPending] = useState(false);

  useEffect(() => {
    let stale = false;
    const check = () => {
      joinStore.listApplications(currentSemester())
        .then((rows) => { if (!stale) setPending(rows.length > 0); })
        .catch(() => {});
    };
    check();
    window.addEventListener(JOIN_CHANGED, check);
    return () => { stale = true; window.removeEventListener(JOIN_CHANGED, check); };
  }, [pathname]);

  return pending;
}

export default function App() {
  const pending = usePendingApplications();
  const { pathname } = useLocation();
  const active = tabs.findIndex((tab) => pathname === tab.to || pathname.startsWith(tab.to + '/'));

  // 물방울이 어느 쪽으로 가는지. 목의 어느 끝이 큰 방울을 따라갈지 정하는 데 쓴다.
  const previous = useRef(active);
  const direction = active >= previous.current ? 'forward' : 'back';
  useEffect(() => { previous.current = active; }, [active]);

  return (
    <div className="app">
      <Routes>
        <Route path="/members" element={<MembersPage />} />
        <Route path="/events" element={<EventsPage />} />
        <Route path="/equipment" element={<EquipmentPage />} />
        <Route path="/more" element={<MorePage />} />
        <Route path="/more/applications/:semester" element={<ApplicationsPage />} />
        <Route path="/more/staff" element={<StaffPage />} />
        <Route path="*" element={<Navigate to="/members" replace />} />
      </Routes>
      <nav className="tabbar" aria-label="주요 메뉴" style={{ '--tabs': tabs.length, '--index': Math.max(active, 0) } as CSSProperties}>
        {active >= 0 && (
          <span className="tab-indicator" data-dir={direction} aria-hidden="true">
            <span className="blob-tail" />
            <span className="blob-neck" />
            {/* key가 바뀔 때마다 안쪽 요소가 새로 만들어져 모양 애니메이션이 다시 재생된다. */}
            <span className="blob-main"><span key={active} /></span>
          </span>
        )}
        {/* 가까이 있는 방울들을 액체처럼 이어 붙이는 필터: 흐리게 한 뒤 경계를 다시 또렷하게 만든다. */}
        <svg className="sr-only" aria-hidden="true">
          <filter id="tab-goo">
            <feGaussianBlur in="SourceGraphic" stdDeviation="6" />
            <feColorMatrix values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 24 -10" />
          </filter>
        </svg>
        {tabs.map(({ to, label, icon: Icon }) => {
          const alert = to === '/more' && pending;
          return (
            <NavLink key={to} to={to} className="tab">
              <span className="tab-icon">
                <Icon />
                {alert && <span className="dot" aria-hidden="true" />}
              </span>
              <span>{label}{alert && <span className="sr-only"> (처리할 가입 신청 있음)</span>}</span>
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
}
