import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useSession } from './auth/AuthGate';
import RouteStage from './components/RouteStage';
import TabBar from './components/TabBar';
import { BoxIcon, CalendarIcon, MenuIcon, UsersIcon } from './components/icons';
import { eventStore } from './data/events';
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
import MeetingsPage from './pages/MeetingsPage';
import MeetingNotePage from './pages/MeetingNotePage';
import LoansPage from './pages/LoansPage';
import RecipesPage from './pages/RecipesPage';
import EventPrepPage from './pages/EventPrepPage';

const tabs = [
  { to: '/members', label: '명부', icon: UsersIcon },
  { to: '/events', label: '행사', icon: CalendarIcon },
  { to: '/equipment', label: '비품', icon: BoxIcon },
  { to: '/more', label: '더보기', icon: MenuIcon },
];

// 처리할 가입 신청이 있는지. 화면을 옮기거나 신청을 처리할 때마다 다시 확인한다.
function usePendingApplications(): boolean {
  const { pathname } = useLocation();
  // 가입 신청은 회장·부회장과 관리자 계정만 본다. 운영진에게는 알리지 않는다.
  const { isManager } = useSession();
  const semester = useSemester();
  const [pending, setPending] = useState(false);

  useEffect(() => {
    let stale = false;
    const check = () => {
      if (!isManager) return setPending(false);
      joinStore.listApplications(semester)
        .then((rows) => { if (!stale) setPending(rows.length > 0); })
        .catch(() => {});
    };
    check();
    window.addEventListener(JOIN_CHANGED, check);
    return () => { stale = true; window.removeEventListener(JOIN_CHANGED, check); };
  }, [pathname, semester, isManager]);

  return pending;
}

// 환불을 기다리는 취소가 있는지 (입금한 뒤 취소한 행사 신청). 화면을 옮길 때마다 다시 확인한다.
function usePendingRefunds(): boolean {
  const { pathname } = useLocation();
  const [pending, setPending] = useState(false);

  useEffect(() => {
    let stale = false;
    eventStore.pendingRefunds()
      .then((count) => { if (!stale) setPending(count > 0); })
      .catch(() => {});
    return () => { stale = true; };
  }, [pathname]);

  return pending;
}

// 회장·부회장과 관리자 계정만 여는 화면. 운영진이 주소로 직접 들어오면 돌려보낸다.
// 실제 차단은 보안 규칙이 한다.
function ManagerOnly({ children, back = '/more' }: { children: ReactNode; back?: string }) {
  return useSession().isManager ? <>{children}</> : <Navigate to={back} replace />;
}

export default function App() {
  const pending = usePendingApplications();
  const refunds = usePendingRefunds();

  return (
    <div className="app">
      <RouteStage>
      <Routes>
        <Route path="/members" element={<MembersPage />} />
        <Route path="/events" element={<EventsPage />} />
        <Route path="/events/:id" element={<EventDetailPage />} />
        <Route path="/events/:id/prep" element={<EventPrepPage />} />
        <Route path="/equipment" element={<EquipmentPage />} />
        <Route path="/more" element={<MorePage />} />
        <Route path="/members/applications" element={<ManagerOnly back="/members"><ApplicationsPage /></ManagerOnly>} />
        <Route path="/more/meetings" element={<MeetingsPage />} />
        <Route path="/more/meetings/:id" element={<MeetingNotePage />} />
        <Route path="/more/join" element={<ManagerOnly><JoinSettingsPage /></ManagerOnly>} />
        <Route path="/more/staff" element={<ManagerOnly><StaffPage /></ManagerOnly>} />
        <Route path="/more/accounts" element={<ManagerOnly><AccountsPage /></ManagerOnly>} />
        <Route path="/more/loans" element={<LoansPage />} />
        <Route path="/more/recipes" element={<RecipesPage />} />
        <Route path="/more/settings" element={<ManagerOnly><SettingsPage /></ManagerOnly>} />
        <Route path="*" element={<Navigate to="/members" replace />} />
      </Routes>
      </RouteStage>
      <TabBar tabs={tabs.map((tab) => (tab.to === '/members' && pending ? { ...tab, alert: '처리할 가입 신청 있음' } : tab.to === '/events' && refunds ? { ...tab, alert: '환불할 신청 있음' } : tab))} />
    </div>
  );
}
