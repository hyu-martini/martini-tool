import { useRef, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';

const depth = (path: string) => path.split('/').filter(Boolean).length;

// 화면이 바뀔 때의 움직임을 정한다. 안쪽 화면으로 들어가면 오른쪽에서, 돌아오면 왼쪽에서 들어오고,
// 같은 깊이의 화면(탭)끼리는 짧게 겹쳐 바뀐다. 실제 움직임은 styles.css의 .stage 규칙이 맡는다.
// 자리를 차지하지 않는 틀(display: contents)이라 화면의 배치는 그대로다.
export default function RouteStage({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const last = useRef({ path: pathname, kind: 'tab' });

  if (last.current.path !== pathname) {
    const from = depth(last.current.path);
    const to = depth(pathname);
    last.current = { path: pathname, kind: to > from ? 'forward' : to < from ? 'back' : 'tab' };
  }

  // 주소가 바뀔 때마다 새로 만들어 들어오는 움직임이 다시 재생되게 한다.
  // 방향 이름을 그대로 클래스로 쓰지 않는다. 'tab'은 하단 탭 단추의 클래스(.tab)와 겹쳐서, 화면 전체에 탭 단추의 작은 글자 크기와 흐린 글자색이 물려 들어간다.
  return <div key={pathname} className={`stage via-${last.current.kind}`}>{children}</div>;
}
