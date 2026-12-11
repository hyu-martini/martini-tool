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
        {/* 로그인한 운영진의 프로필. 직책이 있으면 직책을, 없으면 권한을 크게 보여준다. */}
        <section className="me" aria-label="내 계정">
          <span className="me-avatar" aria-hidden="true"><UserIcon /></span>
          <div className="me-text">
            <strong>{session.title || (session.isManager ? '관리자' : '운영진')}</strong>
            <span>{session.email}</span>
            <small>{[session.title && (session.isManager ? '관리자' : '운영진'), semesterLabel(semester)].filter(Boolean).join(' · ')}</small>
          </div>
          {session.logout && <button type="button" className="button small" onClick={() => void session.logout?.()}>로그아웃</button>}
        </section>

        <ul className="list">
          <li>
            <Link to="/more/meetings" className="row">
              <span className="row-text">
                <strong>회의록</strong>
              </span>
              <ChevronIcon />
            </Link>
          </li>
          <li>
            <Link to="/more/join" className="row">
              <span className="row-text">
                <strong>가입 신청</strong>
              </span>
              <ChevronIcon />
            </Link>
          </li>
          <li>
            <Link to="/more/loans" className="row">
              <span className="row-text">
                <strong>대여 기록</strong>
              </span>
              <ChevronIcon />
            </Link>
          </li>
          <li>
            <Link to="/more/accounts" className="row">
              <span className="row-text">
                <strong>계좌 설정</strong>
              </span>
              <ChevronIcon />
            </Link>
          </li>
          {session.isManager && (
            <li>
              <Link to="/more/staff" className="row">
                <span className="row-text">
                  <strong>운영진 권한</strong>
                </span>
                <ChevronIcon />
              </Link>
            </li>
          )}
          <li>
            <Link to="/more/settings" className="row">
              <span className="row-text">
                <strong>운영 설정</strong>
              </span>
              <ChevronIcon />
            </Link>
          </li>
          {upcoming.map((menu) => (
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
