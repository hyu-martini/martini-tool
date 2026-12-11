import { useEffect, useState } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { NoticeContext } from './components/PageHeader';
import TabBar from './components/TabBar';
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
import MeetingsPage from './pages/MeetingsPage';
import MeetingNotePage from './pages/MeetingNotePage';
import LoansPage from './pages/LoansPage';

const tabs = [
  { to: '/members', label: '명부', icon: UsersIcon },
  { to: '/events', label: '행사', icon: CalendarIcon },
  { to: '/equipment', label: '비품', icon: BoxIcon },
  { to: '/more', label: '더보기', icon: MenuIcon },
];

// 처리할 가입 신청 수. 화면을 옮기거나 신청을 처리할 때마다 다시 확인한다.
// 상단바의 알림 버튼과 하단 명부 탭의 빨간 점이 함께 쓴다.
function usePendingApplications(): number {
  const { pathname } = useLocation();
  const semester = useSemester();
  const [pending, setPending] = useState(0);

  useEffect(() => {
    let stale = false;
    const check = () => {
      joinStore.listApplications(semester)
        .then((rows) => { if (!stale) setPending(rows.length); })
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

  return (
    <NoticeContext.Provider value={pending}>
    <div className="app">
      <Routes>
        <Route path="/members" element={<MembersPage />} />
        <Route path="/events" element={<EventsPage />} />
        <Route path="/events/:id" element={<EventDetailPage />} />
        <Route path="/equipment" element={<EquipmentPage />} />
        <Route path="/more" element={<MorePage />} />
        <Route path="/members/applications" element={<ApplicationsPage />} />
        <Route path="/more/meetings" element={<MeetingsPage />} />
        <Route path="/more/meetings/:id" element={<MeetingNotePage />} />
        <Route path="/more/join" element={<JoinSettingsPage />} />
        <Route path="/more/staff" element={<StaffPage />} />
        <Route path="/more/accounts" element={<AccountsPage />} />
        <Route path="/more/loans" element={<LoansPage />} />
        <Route path="/more/settings" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/members" replace />} />
      </Routes>
      <TabBar tabs={tabs.map((tab) => (tab.to === '/members' && pending > 0 ? { ...tab, alert: '처리할 가입 신청 있음' } : tab))} />
    </div>
    </NoticeContext.Provider>
  );
}
