import { Component, lazy, type ComponentType, type ReactNode } from 'react';
import LoadError from './LoadError';

// 화면별로 코드를 나눠 받는 데 쓰는 것들.
// 부원은 운영진 화면의 코드를 받지 않고, 운영진도 자주 쓰지 않는 화면은 열 때 받는다.

const RELOADED = 'martini-tool:chunk-reload';

// 화면 코드를 필요할 때 받아 온다.
// 새 버전이 배포된 뒤에도 예전 화면이 열려 있으면, 받으려는 파일이 서버에서 이미 사라졌을 수 있다.
// 그때는 한 번만 새로고침해 새 버전으로 다시 연다. 그래도 안 되면(연결 없음 등) ChunkBoundary가 안내한다.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function lazyPage<T extends ComponentType<any>>(load: () => Promise<{ default: T }>) {
  return lazy(() => load().then(
    (module) => {
      try { sessionStorage.removeItem(RELOADED); } catch { /* 저장소를 못 써도 화면은 연다 */ }
      return module;
    },
    (error) => {
      let reloaded = true;
      try { reloaded = sessionStorage.getItem(RELOADED) === '1'; if (!reloaded) sessionStorage.setItem(RELOADED, '1'); } catch { /* 저장소를 못 쓰면 새로고침을 되풀이하지 않게 안내로 넘어간다 */ }
      if (navigator.onLine && !reloaded) {
        location.reload();
        return new Promise<never>(() => {}); // 새로고침될 때까지 기다리게 둔다
      }
      throw error;
    },
  ));
}

// 화면 코드를 받지 못했을 때 빈 화면 대신 안내를 보여준다.
export class ChunkBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="app">
        <main className="content">
          <LoadError title="화면을 불러오지 못했습니다" message="연결을 확인하고 다시 시도해 주세요." onRetry={() => location.reload()} />
        </main>
      </div>
    );
  }
}

// 화면 코드를 받는 동안 보여주는 시작 화면. index.html의 .boot와 같은 모양이라 앱이 뜨는 동안 화면이 바뀌어 보이지 않는다.
export function BootSplash() {
  return (
    <div className="boot steady" role="status" aria-label="마티니를 여는 중">
      <img className="boot-mark" src="/wordmark.png" alt="Martini" width="197" height="44" />
      <div className="boot-bar" />
      <p className="boot-foot">한양대학교 ERICA 칵테일 동아리</p>
    </div>
  );
}
