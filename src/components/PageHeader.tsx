import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import BrandBar from './BrandBar';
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
  // 탭 화면 첫 줄의 왼쪽에 놓는 작은 글자 (예: "전체 8명")
  label?: ReactNode;
  // 탭 화면 맨 위 한 줄을 통째로 바꿔 놓을 도구 (예: 검색창, 보기 전환)
  children?: ReactNode;
  // 로고 줄 없이 children만 오른쪽 위에 놓는다 (더보기·내 정보의 테마·로그아웃 아이콘). 내용과 함께 스크롤된다.
  toolsOnly?: boolean;
  // 탭 화면의 로고 줄 오른쪽에 놓는 아이콘 버튼 (예: 알림)
  brandAction?: ReactNode;
}

export default function PageHeader({ title, back, count, countUnit = '', action, label, children, toolsOnly = false, brandAction }: Props) {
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

  if (toolsOnly) {
    return (
      <header className="page-header tab-head tools-only">
        <h1 className="sr-only">{title}</h1>
        <div className="header-row tools">{children}</div>
      </header>
    );
  }

  // 탭 화면: 맨 위에는 로고 줄(BrandBar)이 고정된다. 그 아래에 보여줄 것(검색, 인원, 보기 전환)이 있는 화면만
  // 내용의 첫 줄로 놓고, 그 줄은 내용과 함께 스크롤된다.
  const row = children ?? (label || action ? (
    <div className="header-row">
      <p className="roster-label">{label}</p>
      {action}
    </div>
  ) : null);
  return (
    <>
      <BrandBar>{brandAction}</BrandBar>
      <header className={`page-header tab-head ${row ? '' : 'bare'}`}>
        <h1 className="sr-only">{title}</h1>
        {row}
      </header>
    </>
  );
}