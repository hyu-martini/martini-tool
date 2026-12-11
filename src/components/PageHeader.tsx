import { createContext, useContext, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { BackIcon, BellIcon } from './icons';

// 상단바의 알림 버튼에 띄울 처리할 가입 신청 수. 운영 화면(App.tsx)만 값을 넣는다.
// 값이 없으면(부원 화면) 알림 버튼을 보여주지 않는다.
export const NoticeContext = createContext<number | null>(null);

interface Props {
  // 화면 이름. 탭 화면에서는 보이지 않고 화면 낭독기에만 전달된다 (하단 탭이 이미 알려준다).
  title: string;
  // 하위 화면이면 돌아갈 곳을 준다. 그러면 뒤로 가기와 작은 제목이 보인다.
  back?: { to: string; label: string };
  // 제목 옆 숫자 (하위 화면에서만 보인다)
  count?: number | null;
  countUnit?: string;
  // 하위 화면 제목 오른쪽에 놓는 요소
  action?: ReactNode;
  // 탭 화면의 상단바 아래에 놓는 도구 (예: 검색)
  children?: ReactNode;
}

export default function PageHeader({ title, back, count, countUnit = '', action, children }: Props) {
  const pending = useContext(NoticeContext);

  if (back) {
    return (
      <header className="page-header sub">
        <Link to={back.to} className="icon-button" aria-label={`${back.label}(으)로 돌아가기`}><BackIcon /></Link>
        <h1>
          {title}
          {typeof count === 'number' && (
            <span className="title-count"><span className="sr-only">, 전체 </span>{count}<span className="sr-only">{countUnit}</span></span>
          )}
        </h1>
        {action}
      </header>
    );
  }

  // 탭 화면: 왼쪽에 로고, 오른쪽에 알림 버튼이 있는 상단바. 스크롤해도 위에 붙어 있다.
  return (
    <header className="page-header top">
      <div className="topbar">
        <img className="wordmark" src="/wordmark.png" alt="Martini" width="107" height="24" />
        {pending !== null && (
          <Link to="/members/applications" className="icon-button bell" aria-label={pending ? `가입 신청 ${pending}건` : '가입 신청'}>
            <BellIcon />
            {pending > 0 && <span className="badge alert" aria-hidden="true">{pending}</span>}
          </Link>
        )}
      </div>
      <h1 className="sr-only">{title}</h1>
      {children}
    </header>
  );
}
