import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { BackIcon } from './icons';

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
  // 탭 화면 상단에 놓는 도구 (예: 검색)
  children?: ReactNode;
}

export default function PageHeader({ title, back, count, countUnit = '', action, children }: Props) {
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

  return (
    <header className={`page-header ${children ? '' : 'bare'}`}>
      <h1 className="sr-only">{title}</h1>
      {children}
    </header>
  );
}
