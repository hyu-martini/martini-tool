import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import PageHeader from '../components/PageHeader';
import { ChevronIcon } from '../components/icons';
import { useSession } from '../auth/AuthGate';
import { joinStore, resetLocalJoin } from '../data/join';
import { currentSemester, resetLocalMembers } from '../data/members';
import { resetLocalStaff } from '../data/staff';

// 아직 만들지 않은 메뉴. 자리만 잡아 둔다.
const upcoming = ['학기 · 운영 설정', '변경 이력'];

export default function MorePage() {
  const session = useSession();
  const semester = currentSemester();
  const [pending, setPending] = useState(0);
  const [done, setDone] = useState(false);

  useEffect(() => {
    let stale = false;
    joinStore.listApplications(semester)
      .then((rows) => { if (!stale) setPending(rows.length); })
      .catch(() => {});
    return () => { stale = true; };
  }, [semester]);

  async function resetAll() {
    await Promise.all([resetLocalMembers?.(), resetLocalJoin?.(), resetLocalStaff?.()]);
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
            <Link to={`/more/applications/${semester}`} className="row">
              <span className="row-text">
                <strong>가입 신청</strong>
                <small>{pending ? `처리할 신청이 ${pending}건 있습니다` : '신청 링크 공유 · 입금 확인 · 수락'}</small>
              </span>
              {pending > 0 && <span className="badge alert">{pending}</span>}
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
