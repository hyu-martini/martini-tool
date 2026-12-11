import { useEffect, useState, type CSSProperties } from 'react';
import { NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { BoxIcon, CalendarIcon, MenuIcon, UsersIcon } from './components/icons';
import { JOIN_CHANGED, joinStore } from './data/join';
import { useSemester } from './data/semester';
import MembersPage from './pages/MembersPage';
import ApplicationsPage from './pages/ApplicationsPage';
import EventsPage from './pages/EventsPage';
import EventDetailPage from './pages/EventDetailPage';
import EquipmentPage from './pages/EquipmentPage';
import MorePage from './pages/MorePage';
import JoinSettingsPage from './pages/JoinSettingsPage';
import StaffPage from './pages/StaffPage';
import AccountsPage from './pages/AccountsPage';
import SettingsPage from './pages/SettingsPage';

const tabs = [
  { to: '/members', label: '명부', icon: UsersIcon },
  { to: '/events', label: '행사', icon: CalendarIcon },
  { to: '/equipment', label: '비품', icon: BoxIcon },
  { to: '/more', label: '더보기', icon: MenuIcon },
];

// 처리할 가입 신청이 있는지. 화면을 옮기거나 신청을 처리할 때마다 다시 확인한다.
function usePendingApplications(): boolean {
  const { pathname } = useLocation();
  const semester = useSemester();
  const [pending, setPending] = useState(false);

  useEffect(() => {
    let stale = false;
    const check = () => {
      joinStore.listApplications(semester)
        .then((rows) => { if (!stale) setPending(rows.length > 0); })
        .catch(() => {});
    };
    check();
    window.addEventListener(JOIN_CHANGED, check);
    return () => { stale = true; window.removeEventListener(JOIN_CHANGED, check); };
  }, [pathname, semester]);

  return pending;
}

export default function App() {
  const pending = usePendingApplications();
  const { pathname } = useLocation();
  const active = tabs.findIndex((tab) => pathname === tab.to || pathname.startsWith(tab.to + '/'));

  return (
    <div className="app">
      <Routes>
        <Route path="/members" element={<MembersPage />} />
        <Route path="/events" element={<EventsPage />} />
        <Route path="/events/:id" element={<EventDetailPage />} />
        <Route path="/equipment" element={<EquipmentPage />} />
        <Route path="/more" element={<MorePage />} />
        <Route path="/members/applications" element={<ApplicationsPage />} />
        <Route path="/more/join" element={<JoinSettingsPage />} />
        <Route path="/more/staff" element={<StaffPage />} />
        <Route path="/more/accounts" element={<AccountsPage />} />
        <Route path="/more/settings" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/members" replace />} />
      </Routes>
      <nav className="tabbar" aria-label="주요 메뉴" style={{ '--tabs': tabs.length, '--index': Math.max(active, 0) } as CSSProperties}>
        {/* key가 바뀔 때마다 안쪽 요소가 새로 만들어져 늘어나는 애니메이션이 다시 재생된다. */}
        {active >= 0 && <span className="tab-indicator" aria-hidden="true"><span key={active} /></span>}
        {tabs.map(({ to, label, icon: Icon }) => {
          const alert = to === '/members' && pending;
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
