import type { ReactNode } from 'react';

// 탭 화면 맨 위에 붙어 있는 줄. 왼쪽에 글자가 들어간 로고, 오른쪽에 그 화면의 아이콘 버튼(알림, 테마, 로그아웃)을 둔다.
// 스크롤해도 위에 고정된다. 운영진 화면과 부원 화면이 같이 쓴다.
export default function BrandBar({ children }: { children?: ReactNode }) {
  return (
    <div className="brand-bar">
      <img className="wordmark" src="/wordmark.png" alt="Martini" width="98" height="22" />
      {children && <div className="header-row tools">{children}</div>}
    </div>
  );
}
