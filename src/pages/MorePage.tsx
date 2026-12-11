import { useState } from 'react';
import { Link } from 'react-router-dom';
import PageHeader from '../components/PageHeader';
import { BoxIcon, CalendarIcon, ChevronIcon, GlassIcon, LogoutIcon, MenuIcon, MessageIcon, TagIcon, UserIcon, UsersIcon } from '../components/icons';
import { previewMemberScreen, useSession } from '../auth/AuthGate';
import { resetLocalAccounts } from '../data/accounts';
import { resetLocalActivity } from '../data/activity';
import { resetLocalBingo } from '../data/bingo';
import { resetLocalEquipment } from '../data/equipment';
import { resetLocalEvents } from '../data/events';
import { resetLocalJoin } from '../data/join';
import { resetLocalMeetings } from '../data/meetings';
import { resetLocalMembers } from '../data/members';
import { resetLocalRecipes } from '../data/recipes';
import { resetLocalStaff } from '../data/staff';
import ThemeToggle from '../components/ThemeToggle';

// 메뉴는 묶음으로 나눠 보여준다. to가 없는 메뉴는 아직 만들지 않은 것으로, 자리만 잡아 둔다.
// 운영진은 "기록" 묶음(회의록, 대여 기록, 레시피)만 쓴다. "운영" 묶음은 회장·부회장과 관리자 계정에게만 보인다.
const groups = [
  {
    title: '기록',
    managerOnly: false,
    items: [
      { to: '/more/meetings', label: '회의록', icon: MessageIcon },
      { to: '/more/loans', label: '대여 기록', icon: BoxIcon },
      { to: '/more/recipes', label: '레시피', icon: GlassIcon },
      { to: '/more/bingo', label: '빙고 이벤트', icon: TagIcon },
    ],
  },
  {
    title: '운영',
    managerOnly: true,
    items: [
      { to: '/more/join', label: '가입 신청', icon: UserIcon },
      { to: '/more/accounts', label: '계좌 설정', icon: TagIcon },
      { to: '/more/staff', label: '운영진 권한', icon: UsersIcon },
      { to: '/more/settings', label: '운영 설정', icon: MenuIcon },
      { to: '/more/activity', label: '변경 이력', icon: CalendarIcon },
    ],
  },
];

export default function MorePage() {
  const session = useSession();
  const [done, setDone] = useState(false);

  async function resetAll() {
    await Promise.all([resetLocalMembers?.(), resetLocalJoin?.(), resetLocalStaff?.(), resetLocalEvents?.(), resetLocalAccounts?.(), resetLocalMeetings?.(), resetLocalRecipes?.(), resetLocalEquipment?.(), resetLocalActivity?.(), resetLocalBingo?.()]);
    location.reload();
  }

  return (
    <>
      {/* 맨 위에는 로고 줄 없이 오른쪽 끝에 아이콘 두 개만 둔다: 테마 전환, 그 오른쪽에 로그아웃. 내용과 함께 스크롤된다.
          프로필은 그만큼 위로 올라와 화면 맨 위에서 시작한다. */}
      <PageHeader title="더보기" toolsOnly>
        <>
          <ThemeToggle />
          {session.logout && (
            <button type="button" className="icon-button" onClick={() => void session.logout?.()} aria-label="로그아웃"><LogoutIcon /></button>
          )}
        </>
      </PageHeader>
      <main className="content">
        {/* 로그인한 계정의 프로필. 이름을 정했으면 이름을 크게, 아니면 직책(회장, 부회장, 운영진)을 크게 보여준다. 직책이 없는 관리자 계정은 관리자라고 보여준다. */}
        <section className="hero" aria-label="내 계정">
          <span className="hero-avatar" aria-hidden="true">{session.name ? session.name.slice(0, 1) : <UserIcon />}</span>
          <strong>{session.name || session.title || '관리자'}</strong>
          {session.name && <span>{session.title || '관리자'}</span>}
          <small>{session.email}</small>
        </section>

        {groups.filter((group) => session.isManager || !group.managerOnly).map((group) => (
          <section key={group.title} className="menu-group" aria-label={group.title}>
            <h2>{group.title}</h2>
            <ul className="list">
              {group.items.map((item) => (
                <li key={item.label}>
                  {item.to ? (
                    <Link to={item.to} className="row">
                      <span className="row-icon" aria-hidden="true"><item.icon /></span>
                      <span className="row-text"><strong>{item.label}</strong></span>
                      <ChevronIcon />
                    </Link>
                  ) : (
                    <div className="row static muted">
                      <span className="row-icon" aria-hidden="true"><item.icon /></span>
                      <span className="row-text"><strong>{item.label}</strong></span>
                      <span className="badge dashed">준비 중</span>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </section>
        ))}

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
