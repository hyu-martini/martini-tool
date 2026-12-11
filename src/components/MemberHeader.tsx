import { createContext, useContext } from 'react';
import { Link } from 'react-router-dom';
import type { MemberSession } from '../auth/memberSession';

// 로그인한 부원. 부원 화면(MemberHome)이 넣어 주고, 상단 헤더가 이름을 보여주는 데 쓴다.
export const MemberContext = createContext<MemberSession | null>(null);

// 부원 화면의 상단 헤더. 왼쪽에 글자가 들어간 로고, 오른쪽에 로그인한 부원의 이름을 둔다.
// 이름을 누르면 내 정보로 간다. 위에 고정하지 않고 내용과 함께 스크롤된다.
export default function MemberHeader({ title }: { title: string }) {
  const member = useContext(MemberContext);
  return (
    <header className="page-header tab-head member-head">
      <h1 className="sr-only">{title}</h1>
      <div className="header-row">
        <img className="wordmark" src="/wordmark.png" alt="Martini" width="98" height="22" />
        {member && (
          <Link to="/my" className="member-chip" aria-label={`${member.name} 님, 내 정보로 가기`}>
            <span>{member.name}</span> 님
            <span className="avatar" aria-hidden="true">{member.name.slice(0, 1)}</span>
          </Link>
        )}
      </div>
    </header>
  );
}
