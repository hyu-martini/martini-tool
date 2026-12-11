import { Suspense, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useSession } from './auth/AuthGate';
import RouteStage from './components/RouteStage';
import TabBar from './components/TabBar';
import { BoxIcon, CalendarIcon, MenuIcon, UsersIcon } from './components/icons';
import { eventStore } from './data/events';
import { usePendingApplicationCount } from './data/usePendingApplications';
import Skeleton from './components/Skeleton';
import { lazyPage } from './components/lazyPage';
import MembersPage from './pages/MembersPage';
import EventsPage from './pages/EventsPage';
import EquipmentPage from './pages/EquipmentPage';
import MorePage from './pages/MorePage';

// 하단 탭의 네 화면은 바로 열리도록 함께 받고, 안쪽 화면은 열 때 받는다.
// 한가할 때 미리 받아 두므로(아래 preloadPages) 보통은 기다림 없이 열리고, 연결이 끊겨도 열어 본 적 없는 화면이 열린다.
const pages = {
  ActivityPage: () => import('./pages/ActivityPage'),
  BingoBoardPage: () => import('./pages/BingoBoardPage'),
  BingoEditPage: () => import('./pages/BingoEditPage'),
  BingoListPage: () => import('./pages/BingoListPage'),
  ApplicationsPage: () => import('./pages/ApplicationsPage'),
  EventDetailPage: () => import('./pages/EventDetailPage'),
  JoinSettingsPage: () => import('./pages/JoinSettingsPage'),
  StaffPage: () => import('./pages/StaffPage'),
  AccountsPage: () => import('./pages/AccountsPage'),
  SettingsPage: () => import('./pages/SettingsPage'),
  MeetingsPage: () => import('./pages/MeetingsPage'),
  MeetingNotePage: () => import('./pages/MeetingNotePage'),
  LoansPage: () => import('./pages/LoansPage'),
  RecipesPage: () => import('./pages/RecipesPage'),
  EventPrepPage: () => import('./pages/EventPrepPage'),
};
const ActivityPage = lazyPage(pages.ActivityPage);
const BingoBoardPage = lazyPage(pages.BingoBoardPage);
const BingoEditPage = lazyPage(pages.BingoEditPage);
const BingoListPage = lazyPage(pages.BingoListPage);
const ApplicationsPage = lazyPage(pages.ApplicationsPage);
const EventDetailPage = lazyPage(pages.EventDetailPage);
const JoinSettingsPage = lazyPage(pages.JoinSettingsPage);
const StaffPage = lazyPage(pages.StaffPage);
const AccountsPage = lazyPage(pages.AccountsPage);
const SettingsPage = lazyPage(pages.SettingsPage);
const MeetingsPage = lazyPage(pages.MeetingsPage);
const MeetingNotePage = lazyPage(pages.MeetingNotePage);
const LoansPage = lazyPage(pages.LoansPage);
const RecipesPage = lazyPage(pages.RecipesPage);
const EventPrepPage = lazyPage(pages.EventPrepPage);

// 첫 화면이 뜬 뒤 한가할 때 안쪽 화면의 코드를 미리 받는다. 실패해도 그 화면을 열 때 다시 받는다.
function preloadPages() {
  for (const load of Object.values(pages)) void load().catch(() => {});
}

const tabs = [
  { to: '/members', label: '명부', icon: UsersIcon },
  { to: '/events', label: '행사', icon: CalendarIcon },
  { to: '/equipment', label: '비품', icon: BoxIcon },
  { to: '/more', label: '더보기', icon: MenuIcon },
];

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
  // 처리할 가입 신청이 있는지. 화면을 옮길 때마다 다시 확인한다.
  const pending = usePendingApplicationCount(useLocation().pathname) > 0;
  const refunds = usePendingRefunds();

  useEffect(() => {
    const timer = window.setTimeout(preloadPages, 2500);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <div className="app">
      <RouteStage>
      <Suspense fallback={<main className="content"><Skeleton /></main>}>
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
        <Route path="/more/bingo" element={<BingoListPage />} />
        <Route path="/more/bingo/new" element={<ManagerOnly back="/more/bingo"><BingoEditPage /></ManagerOnly>} />
        <Route path="/more/bingo/:id" element={<BingoBoardPage />} />
        <Route path="/more/bingo/:id/edit" element={<ManagerOnly back="/more/bingo"><BingoEditPage /></ManagerOnly>} />
        <Route path="/more/activity" element={<ManagerOnly><ActivityPage /></ManagerOnly>} />
        <Route path="/more/settings" element={<ManagerOnly><SettingsPage /></ManagerOnly>} />
        <Route path="*" element={<Navigate to="/members" replace />} />
      </Routes>
      </Suspense>
      </RouteStage>
      <TabBar tabs={tabs.map((tab) => (tab.to === '/members' && pending ? { ...tab, alert: '처리할 가입 신청 있음' } : tab.to === '/events' && refunds ? { ...tab, alert: '환불할 신청 있음' } : tab))} />
    </div>
  );
}
