import { useState } from 'react';
import { Link } from 'react-router-dom';
import PageHeader from '../components/PageHeader';
import { BoxIcon, CalendarIcon, LogoutIcon, MenuIcon, MessageIcon, MoonIcon, SunIcon, TagIcon, UserIcon, UsersIcon } from '../components/icons';
import { previewMemberScreen, useSession } from '../auth/AuthGate';
import { resetLocalAccounts } from '../data/accounts';
import { resetLocalEvents } from '../data/events';
import { resetLocalJoin } from '../data/join';
import { resetLocalMeetings } from '../data/meetings';
import { resetLocalMembers, semesterLabel } from '../data/members';
import { useSemester } from '../data/semester';
import { resetLocalStaff } from '../data/staff';
import { toggleTheme, useTheme } from '../data/theme';

const menus = [
  { to: '/more/meetings', label: '회의록', icon: MessageIcon, managerOnly: false },
  { to: '/more/loans', label: '대여 기록', icon: BoxIcon, managerOnly: false },
  { to: '/more/join', label: '가입 신청', icon: UserIcon, managerOnly: true },
  { to: '/more/accounts', label: '계좌 설정', icon: TagIcon, managerOnly: true },
  { to: '/more/staff', label: '운영진 권한', icon: UsersIcon, managerOnly: true },
  { to: '/more/settings', label: '운영 설정', icon: MenuIcon, managerOnly: true },
];

// 아직 만들지 않은 메뉴. 자리만 잡아 둔다.
const upcoming = [{ label: '변경 이력', icon: CalendarIcon }];

export default function MorePage() {
  const session = useSession();
  const semester = useSemester();
  const [done, setDone] = useState(false);
  const theme = useTheme();

  async function resetAll() {
    await Promise.all([resetLocalMembers?.(), resetLocalJoin?.(), resetLocalStaff?.(), resetLocalEvents?.(), resetLocalAccounts?.(), resetLocalMeetings?.()]);
    location.reload();
  }

  return (
    <>
      {/* 맨 위 줄에는 화면 이름 없이 오른쪽 끝에 아이콘 두 개만 둔다: 테마 전환, 그 오른쪽에 로그아웃. */}
      <PageHeader title="더보기">
        <div className="header-row tools">
          <button type="button" className="icon-button" onClick={toggleTheme} aria-label={theme === 'dark' ? '밝은 테마로 바꾸기' : '어두운 테마로 바꾸기'}>
            {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
          </button>
          {session.logout && (
            <button type="button" className="icon-button" onClick={() => void session.logout?.()} aria-label="로그아웃"><LogoutIcon /></button>
          )}
        </div>
      </PageHeader>
      <main className="content">
        {/* 로그인한 계정의 프로필. 이름을 정했으면 이름을 크게, 아니면 직책(회장, 부회장, 운영진)을 크게 보여준다. 직책이 없는 관리자 계정은 관리자라고 보여준다. */}
        <section className="hero" aria-label="내 계정">
          <span className="hero-avatar" aria-hidden="true">{session.name ? session.name.slice(0, 1) : <UserIcon />}</span>
          <strong>{session.name || session.title || '관리자'}</strong>
          <span>{[session.name && (session.title || '관리자'), semesterLabel(semester)].filter(Boolean).join(' · ')}</span>
          <small>{session.email}</small>
        </section>

        {/* 운영진은 회의록과 대여 기록만 쓴다. 나머지 메뉴는 회장·부회장과 관리자 계정에게만 보인다. */}
        <nav className="tiles" aria-label="더보기 메뉴">
          {menus.filter((menu) => session.isManager || !menu.managerOnly).map((menu) => (
            <Link key={menu.to} to={menu.to} className="tile">
              <span className="tile-icon" aria-hidden="true"><menu.icon /></span>
              <strong>{menu.label}</strong>
            </Link>
          ))}
          {session.isManager && upcoming.map((menu) => (
            <div key={menu.label} className="tile soon">
              <span className="tile-icon" aria-hidden="true"><menu.icon /></span>
              <strong>{menu.label}</strong>
              <span className="badge dashed">준비 중</span>
            </div>
          ))}
        </nav>

        {resetLocalMembers && (
          <section className="dev-box">
            <h2>개발용</h2>
            <p>Firebase 설정값이 없어 모든 자료가 이 브라우저에만 저장됩니다.</p>
            <button type="button" className="button small" onClick={() => { setDone(true); void resetAll(); }} disabled={done}>
              가상 데이터로 초기화
            </button>
            {previewMemberScreen && <button type="button" className="button small" onClick={previewMemberScreen}>부원 화면 보기</button>}
          </section>
        )}
      </main>
    </>
  );
}
