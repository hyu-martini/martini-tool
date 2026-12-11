import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import PageHeader from '../components/PageHeader';
import { ChevronIcon } from '../components/icons';
import { useSession } from '../auth/AuthGate';
import { resetLocalAccounts } from '../data/accounts';
import { resetLocalEvents } from '../data/events';
import { resetLocalJoin } from '../data/join';
import { currentSemester, memberStore, resetLocalMembers, semesterLabel } from '../data/members';
import { nextSemester, setSemester, useSemester } from '../data/semester';
import { resetLocalStaff } from '../data/staff';

// 아직 만들지 않은 메뉴. 자리만 잡아 둔다.
const upcoming = ['운영 설정', '변경 이력'];

export default function MorePage() {
  const session = useSession();
  const semester = useSemester();
  const [semesters, setSemesters] = useState<string[]>([semester]);
  const [done, setDone] = useState(false);

  // 고를 수 있는 학기: 명부가 있는 학기, 지금 학기, 다음 학기(미리 준비할 때).
  useEffect(() => {
    let stale = false;
    const base = [semester, currentSemester(), nextSemester(currentSemester())];
    memberStore.semesters()
      .then((known) => { if (!stale) setSemesters([...new Set([...base, ...known])].sort().reverse()); })
      .catch(() => { if (!stale) setSemesters([...new Set(base)].sort().reverse()); });
    return () => { stale = true; };
  }, [semester]);

  async function resetAll() {
    await Promise.all([resetLocalMembers?.(), resetLocalJoin?.(), resetLocalStaff?.(), resetLocalEvents?.(), resetLocalAccounts?.()]);
    location.reload();
  }

  return (
    <>
      <PageHeader title="더보기" />
      <main className="content">
        <section className="account">
          <div className="row-text">
            <strong>{session.email}</strong>
            <small>{[session.title, session.isManager ? '관리자' : '임원'].filter(Boolean).join(' · ')}</small>
          </div>
          {session.logout && <button type="button" className="button small" onClick={() => void session.logout?.()}>로그아웃</button>}
        </section>

        <ul className="list">
          <li>
            <div className="row static">
              <span className="row-text">
                <strong>학기</strong>
                <small>명부, 가입 신청, 행사에 적용</small>
              </span>
              <label className="chip-select">
                <span>{semesterLabel(semester)}</span>
                <ChevronIcon />
                <select aria-label="학기 선택" value={semester} onChange={(e) => setSemester(e.target.value)}>
                  {semesters.map((term) => <option key={term} value={term}>{semesterLabel(term)}</option>)}
                </select>
              </label>
            </div>
          </li>
          <li>
            <Link to="/more/join" className="row">
              <span className="row-text">
                <strong>가입 신청</strong>
                <small>신청 받기 · 링크 공유 · 회비 안내</small>
              </span>
              <ChevronIcon />
            </Link>
          </li>
          <li>
            <Link to="/more/accounts" className="row">
              <span className="row-text">
                <strong>계좌 설정</strong>
                <small>회비 · 참가비를 받을 입금 계좌</small>
              </span>
              <ChevronIcon />
            </Link>
          </li>
          {session.isManager && (
            <li>
              <Link to="/more/staff" className="row">
                <span className="row-text">
                  <strong>임원 권한</strong>
                  <small>계정 승인 · 관리자 지정 · 직책 설정</small>
                </span>
                <ChevronIcon />
              </Link>
            </li>
          )}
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
          </section>
        )}
      </main>
    </>
  );
}
