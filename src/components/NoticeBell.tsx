import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Sheet from './Sheet';
import { BellIcon, ChevronIcon } from './icons';

// 알림 한 줄. 따로 저장하는 알림은 없고, 화면이 지금 자료에서 만들어 넘겨준다.
export interface Notice {
  key: string; // 같은 알림인지 가리는 값. 열어 본 알림을 기억하는 데 쓴다
  title: string;
  detail: string;
  urgent: boolean; // 빨간 글자로 맨 위에 보여준다
  to: string; // 눌렀을 때 갈 화면
  state?: Record<string, string>; // 그 화면에 넘길 값 (예: 바로 열 행사나 대여 기록)
}

const readSeen = (storageKey: string): string[] => {
  try { return JSON.parse(localStorage.getItem(storageKey) ?? '[]') as string[]; } catch { return []; }
};

// 로고 줄 오른쪽의 알림 버튼과, 누르면 열리는 알림 시트.
// 아직 열어 보지 않은 알림이 있으면 버튼에 개수가 붙고, 시트를 열면 모두 본 것으로 기억한다 (기기마다 따로).
export default function NoticeBell({ notices, storageKey }: { notices: Notice[]; storageKey: string }) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState(() => readSeen(storageKey));

  // 급한 것을 위로 올린다. 같은 급에서는 넘겨받은 순서를 지킨다.
  const sorted = [...notices].sort((a, b) => Number(b.urgent) - Number(a.urgent));
  const unread = sorted.filter((n) => !seen.includes(n.key)).length;

  const openSheet = () => {
    setOpen(true);
    const keys = sorted.map((n) => n.key);
    setSeen(keys);
    try { localStorage.setItem(storageKey, JSON.stringify(keys)); } catch { /* 저장하지 못해도 알림은 보여준다 */ }
  };

  // 알림을 누르면 그 화면으로 간다. 먼저 시트를 닫아 시트가 쌓아 둔 방문 기록이 빠지기를 기다린 뒤에 이동한다.
  // 순서를 지키지 않으면 시트의 기록 정리와 이동이 엇갈려, 원래 보던 화면이 방문 기록에서 사라진다.
  const go = (notice: Notice) => {
    const same = window.location.pathname === notice.to;
    let moved = false;
    const move = () => {
      if (moved) return;
      moved = true;
      window.removeEventListener('popstate', move);
      // 뒤로 가기가 처리되는 도중에 곧바로 이동하면 브라우저가 새 기록을 쌓지 않고 덮어쓸 수 있어 한 박자 늦춘다.
      window.setTimeout(() => navigate(notice.to, { replace: same, state: notice.state ?? null }), 0);
    };
    window.addEventListener('popstate', move);
    window.setTimeout(move, 400); // 기록이 빠졌다는 신호가 오지 않아도 이동은 한다
    setOpen(false);
  };

  return (
    <>
      <button type="button" className="icon-button bell" onClick={openSheet} aria-label={unread ? `알림 ${unread}건` : '알림'}>
        <BellIcon />
        {unread > 0 && <span className="badge alert" aria-hidden="true">{unread}</span>}
      </button>
      {open && (
        <Sheet title="알림" onClose={() => setOpen(false)}>
          {sorted.length === 0 ? (
            <p className="hint flush">새 알림이 없습니다</p>
          ) : (
            <ul className="notice-list">
              {sorted.map((n) => (
                <li key={n.key} className={n.urgent ? 'urgent' : undefined}>
                  <button type="button" onClick={() => go(n)}>
                    <span><strong>{n.title}</strong><small>{n.detail}</small></span>
                    <ChevronIcon />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Sheet>
      )}
    </>
  );
}

// 알림에서 넘어온 값을 한 번만 꺼내 쓴다. 꺼낸 값은 방문 기록에서 곧바로 지워서,
// 창을 닫은 뒤 뒤로 가기나 새로고침으로 같은 창이 다시 열리지 않게 한다.
export function consumeNoticeState(): void {
  window.history.replaceState({ ...window.history.state, usr: null }, '');
}
