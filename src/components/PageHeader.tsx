import type { ReactNode } from 'react';

interface Props {
  title: string;
  // 제목 옆에 붙는 개수 (예: 전체 인원). null이면 아직 모르는 상태다.
  count?: number | null;
  countUnit?: string;
  dummy?: boolean;
  // 제목 오른쪽에 놓는 요소 (예: 학기 선택)
  action?: ReactNode;
  // 제목 아래에 놓는 요소 (예: 검색)
  children?: ReactNode;
}

export default function PageHeader({ title, count, countUnit = '', dummy = false, action, children }: Props) {
  return (
    <header className="page-header">
      <div className="page-title">
        <h1>
          {title}
          {typeof count === 'number' && (
            <span className="title-count">
              <span className="sr-only">, 전체 </span>{count}<span className="sr-only">{countUnit}</span>
            </span>
          )}
        </h1>
        {action ?? (dummy && <span className="badge dashed">더미 화면</span>)}
      </div>
      {children}
    </header>
  );
}
