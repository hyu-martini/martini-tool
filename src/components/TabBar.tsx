import type { CSSProperties, ReactNode } from 'react';
import { NavLink, useLocation } from 'react-router-dom';

export interface Tab {
  to: string;
  label: string;
  icon: () => ReactNode;
  // 처리할 일이 있음을 알리는 빨간 점과, 화면 낭독기에 덧붙일 설명
  alert?: string;
}

// 화면 아래에 떠 있는 탭. 운영 화면과 부원 화면이 함께 쓴다.
export default function TabBar({ tabs }: { tabs: Tab[] }) {
  const { pathname } = useLocation();
  const active = tabs.findIndex((tab) => pathname === tab.to || pathname.startsWith(tab.to + '/'));

  return (
    <nav className="tabbar" aria-label="주요 메뉴" style={{ '--tabs': tabs.length, '--index': Math.max(active, 0) } as CSSProperties}>
      {/* key가 바뀔 때마다 안쪽 요소가 새로 만들어져 늘어나는 애니메이션이 다시 재생된다. */}
      {active >= 0 && <span className="tab-indicator" aria-hidden="true"><span key={active} /></span>}
      {tabs.map(({ to, label, icon: Icon, alert }) => (
        <NavLink key={to} to={to} className="tab">
          <span className="tab-icon">
            <Icon />
            {alert && <span className="dot" aria-hidden="true" />}
          </span>
          <span>{label}{alert && <span className="sr-only"> ({alert})</span>}</span>
        </NavLink>
      ))}
    </nav>
  );
}
