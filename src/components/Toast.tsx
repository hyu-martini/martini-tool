import { useCallback, useEffect, useState } from 'react';

// 저장·삭제 같은 동작의 결과를 잠깐 알려준다.
export function useToast() {
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(''), 2400);
    return () => clearTimeout(timer);
  }, [message]);

  const show = useCallback((text: string) => setMessage(text), []);
  // 같은 요소를 계속 두어야 화면 낭독기가 바뀐 문구를 읽는다.
  const toast = (
    <div role="status" aria-live="polite">
      {message && <div className="toast" key={message}>{message}</div>}
    </div>
  );
  return { show, toast };
}
