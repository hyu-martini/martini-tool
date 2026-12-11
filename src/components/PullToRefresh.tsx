import { useEffect, useRef, useState } from 'react';

const TRIGGER = 64; // 이만큼 당기면 새로고침한다 (px)
const MAX = 96;

// 화면 맨 위에서 아래로 당기면 새로 불러온다. 목록 화면에 한 줄 넣어 쓴다.
// 맨 위가 아니거나 시트가 열려 있을 때는 반응하지 않는다.
export default function PullToRefresh({ onRefresh }: { onRefresh: () => Promise<unknown> | void }) {
  const [pull, setPull] = useState(0);
  const [busy, setBusy] = useState(false);
  const latest = useRef(onRefresh);
  latest.current = onRefresh;

  useEffect(() => {
    let startY = 0;
    let tracking = false;
    let distance = 0;
    let running = false;

    const start = (e: TouchEvent) => {
      tracking = !running && window.scrollY <= 0 && !document.querySelector('dialog[open]') && e.touches.length === 1;
      startY = e.touches[0].clientY;
      distance = 0;
    };
    const move = (e: TouchEvent) => {
      if (!tracking) return;
      // 손가락을 따라가되 절반만 움직여 당기는 느낌을 준다.
      distance = (e.touches[0].clientY - startY) * 0.5;
      if (distance <= 0 || window.scrollY > 0) {
        distance = 0;
        setPull(0);
        if (window.scrollY > 0) tracking = false;
        return;
      }
      setPull(Math.min(distance, MAX));
    };
    const end = async () => {
      if (!tracking) return;
      tracking = false;
      if (distance < TRIGGER) return setPull(0);
      running = true;
      setBusy(true);
      setPull(TRIGGER);
      try {
        // 너무 빨리 끝나면 눈에 보이지 않으므로 잠깐은 돌게 둔다.
        await Promise.all([latest.current(), new Promise((resolve) => setTimeout(resolve, 450))]);
      } finally {
        running = false;
        setBusy(false);
        setPull(0);
      }
    };

    window.addEventListener('touchstart', start, { passive: true });
    window.addEventListener('touchmove', move, { passive: true });
    window.addEventListener('touchend', end);
    window.addEventListener('touchcancel', end);
    return () => {
      window.removeEventListener('touchstart', start);
      window.removeEventListener('touchmove', move);
      window.removeEventListener('touchend', end);
      window.removeEventListener('touchcancel', end);
    };
  }, []);

  if (pull === 0 && !busy) return null;
  return (
    <div className={`pull ${busy ? 'busy' : ''} ${pull >= TRIGGER ? 'ready' : ''}`} style={{ transform: `translate(-50%, ${pull}px)`, opacity: Math.min(1, pull / TRIGGER) }} role={busy ? 'status' : undefined} aria-label={busy ? '새로 불러오는 중' : undefined}>
      <span style={{ transform: busy ? undefined : `rotate(${pull * 4}deg)` }} />
    </div>
  );
}
