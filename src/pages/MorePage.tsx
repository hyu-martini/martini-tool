import { useState } from 'react';
import { Link } from 'react-router-dom';
import PageHeader from '../components/PageHeader';
import { ChevronIcon, UserIcon } from '../components/icons';
import { previewMemberScreen, useSession } from '../auth/AuthGate';
import { resetLocalAccounts } from '../data/accounts';
import { resetLocalEvents } from '../data/events';
import { resetLocalJoin } from '../data/join';
import { resetLocalMeetings } from '../data/meetings';
import { resetLocalMembers, semesterLabel } from '../data/members';
import { useSemester } from '../data/semester';
import { resetLocalStaff } from '../data/staff';

const menus = [
  { to: '/more/meetings', label: '회의록', managerOnly: false },
  { to: '/more/loans', label: '대여 기록', managerOnly: false },
  { to: '/more/join', label: '가입 신청', managerOnly: true },
  { to: '/more/accounts', label: '계좌 설정', managerOnly: true },
  { to: '/more/staff', label: '운영진 권한', managerOnly: true },
  { to: '/more/settings', label: '운영 설정', managerOnly: true },
];

// 아직 만들지 않은 메뉴. 자리만 잡아 둔다.
const upcoming = ['변경 이력'];

export default function MorePage() {
  const session = useSession();
  const semester = useSemester();
  const [done, setDone] = useState(false);

  async function resetAll() {
    await Promise.all([resetLocalMembers?.(), resetLocalJoin?.(), resetLocalStaff?.(), resetLocalEvents?.(), resetLocalAccounts?.(), resetLocalMeetings?.()]);
    location.reload();
  }

  return (
    <>
      <PageHeader title="더보기" />
      <main className="content">
        {/* 로그인한 계정의 프로필. 이름을 정했으면 이름을 크게, 아니면 직책(회장, 부회장, 운영진)을 크게 보여준다. 직책이 없는 관리자 계정은 관리자라고 보여준다. */}
        <section className="me" aria-label="내 계정">
          <span className="me-avatar" aria-hidden="true"><UserIcon /></span>
          <div className="me-text">
            <strong>{session.name || session.title || '관리자'}</strong>
            <span>{session.email}</span>
            <small>{[session.name && (session.title || '관리자'), semesterLabel(semester)].filter(Boolean).join(' · ')}</small>
          </div>
          {session.logout && <button type="button" className="button small" onClick={() => void session.logout?.()}>로그아웃</button>}
        </section>

        {/* 운영진은 회의록과 대여 기록만 쓴다. 나머지 메뉴는 회장·부회장과 관리자 계정에게만 보인다. */}
        <ul className="list">
          {menus.filter((menu) => session.isManager || !menu.managerOnly).map((menu) => (
            <li key={menu.to}>
              <Link to={menu.to} className="row">
                <span className="row-text">
                  <strong>{menu.label}</strong>
                </span>
                <ChevronIcon />
              </Link>
            </li>
          ))}
          {session.isManager && upcoming.map((menu) => (
            <li key={menu}>
              <div className="row static muted">
                <span className="row-text"><strong>{menu}</strong></span>
                <span className="badge dashed">준비 중</span>
              </div>
            </li>
          ))}
        </ul>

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
