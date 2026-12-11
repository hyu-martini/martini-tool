import { useSyncExternalStore } from 'react';

function subscribe(listener: () => void) {
  window.addEventListener('online', listener);
  window.addEventListener('offline', listener);
  return () => {
    window.removeEventListener('online', listener);
    window.removeEventListener('offline', listener);
  };
}

// 연결이 끊기면 화면 위에 작게 알린다. 저장이나 불러오기가 왜 안 되는지 바로 알 수 있다.
export default function OfflineNotice() {
  const online = useSyncExternalStore(subscribe, () => navigator.onLine);
  if (online) return null;
  return <p className="offline" role="status">인터넷에 연결되어 있지 않습니다</p>;
}
