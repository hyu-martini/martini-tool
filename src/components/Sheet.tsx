import { useCallback, useEffect, useRef, type PointerEvent, type ReactNode } from 'react';
import { CloseIcon } from './icons';

interface Props {
  title: string;
  onClose: () => void;
  children: ReactNode;
}

let nextId = 0;
// 지금 열려 있는 시트의 번호
const open = new Set<number>();
const CLOSE_MS = 180;

// 화면 아래에서 올라오는 시트. <dialog>를 써서 포커스 가두기와 Esc 닫기를 브라우저에 맡긴다.
// 닫는 방법: 닫기 버튼, 바깥 누르기, Esc, 위쪽 손잡이를 아래로 끌기, 기기의 뒤로 가기.
// 어느 쪽이든 아래로 내려가는 움직임을 보여준 뒤 onClose를 부른다.
export default function Sheet({ title, onClose, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  // 늦게 실행되는 닫기가 가장 최근의 onClose를 부르도록 따로 들고 있는다.
  const latestClose = useRef(onClose);
  latestClose.current = onClose;
  const closing = useRef(false);

  const requestClose = useCallback(() => {
    const dialog = ref.current;
    if (closing.current || !dialog) return;
    closing.current = true;
    dialog.classList.add('closing');
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.setTimeout(() => {
      latestClose.current();
      // 닫기 전에 저장을 마무리하는 화면처럼 바로 닫히지 않는 경우, 잠깐 뒤에도 남아 있으면 다시 보여준다.
      window.setTimeout(() => {
        if (!ref.current) return;
        closing.current = false;
        ref.current.classList.remove('closing');
        ref.current.style.transform = '';
      }, 1500);
    }, reduced ? 0 : CLOSE_MS);
  }, []);

  useEffect(() => {
    const dialog = ref.current!;
    if (!dialog.open) dialog.showModal();
    return () => dialog.close();
  }, []);

  // 기기의 뒤로 가기가 화면을 떠나지 않고 시트를 먼저 닫게 한다.
  // 시트가 열릴 때 방문 기록을 하나 쌓고, 뒤로 가기로 그 기록이 빠지면 닫는다.
  // 다른 방법으로 닫혔을 때는 쌓아 둔 기록을 스스로 되돌린다.
  useEffect(() => {
    const id = ++nextId;
    open.add(id);
    // 방금 닫힌 시트가 쌓아 둔 기록이 아직 맨 위에 있으면(시트에서 다른 시트로 넘어갈 때) 새로 쌓지 않고 그 자리를 이어 쓴다.
    const stale = typeof history.state?.sheet === 'number' && !open.has(history.state.sheet);
    history[stale ? 'replaceState' : 'pushState']({ ...history.state, sheet: id }, '');
    const onPop = () => { if (history.state?.sheet !== id) requestClose(); };
    window.addEventListener('popstate', onPop);
    return () => {
      open.delete(id);
      window.removeEventListener('popstate', onPop);
      // 곧바로 되돌리지 않고 한 박자 뒤에 확인한다. 그 사이 다른 화면으로 넘어갔으면 건드리지 않는다.
      window.setTimeout(() => { if (history.state?.sheet === id) history.back(); }, 0);
    };
  }, [requestClose]);

  // 위쪽 손잡이와 제목 줄을 아래로 끌어 닫는다. 조금만 끌다 놓으면 제자리로 돌아온다.
  const drag = useRef<{ startY: number; startAt: number; moved: number } | null>(null);
  function onDragStart(e: PointerEvent<HTMLDivElement>) {
    if ((e.target as HTMLElement).closest('button') || closing.current) return;
    drag.current = { startY: e.clientY, startAt: e.timeStamp, moved: 0 };
    e.currentTarget.setPointerCapture(e.pointerId);
    ref.current!.style.transition = 'none';
  }
  function onDragMove(e: PointerEvent<HTMLDivElement>) {
    if (!drag.current) return;
    drag.current.moved = Math.max(0, e.clientY - drag.current.startY);
    ref.current!.style.transform = `translateY(${drag.current.moved}px)`;
  }
  function onDragEnd(e: PointerEvent<HTMLDivElement>) {
    const state = drag.current;
    const dialog = ref.current;
    drag.current = null;
    if (!state || !dialog) return;
    const speed = state.moved / Math.max(1, e.timeStamp - state.startAt); // px/ms
    dialog.style.transition = '';
    if (state.moved > 110 || (state.moved > 30 && speed > 0.6)) {
      // 끌던 자리에서 이어서 내려가도록, 닫는 움직임의 시작 위치를 알려 준다.
      dialog.style.setProperty('--from', `${state.moved}px`);
      dialog.style.transform = '';
      requestClose();
    } else {
      dialog.style.transform = '';
    }
  }

  return (
    <dialog
      ref={ref}
      className="sheet"
      aria-label={title}
      onCancel={(e) => { e.preventDefault(); requestClose(); }}
      onClick={(e) => { if (e.target === ref.current) requestClose(); }}
    >
      <div className="sheet-drag" onPointerDown={onDragStart} onPointerMove={onDragMove} onPointerUp={onDragEnd} onPointerCancel={onDragEnd}>
        <div className="sheet-grip" aria-hidden="true" />
        <header className="sheet-head">
          <h2>{title}</h2>
          <button type="button" className="icon-button" onClick={requestClose} aria-label="닫기"><CloseIcon /></button>
        </header>
      </div>
      <div className="sheet-body">
        {children}
      </div>
    </dialog>
  );
}
