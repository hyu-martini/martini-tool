import { useEffect, useMemo, useRef, useState } from 'react';

const FIRST = 0xac00; // '가'
const LAST = 0xd7a3; // '힣'
const INITIALS = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';

// 한 글자를 치는 동안 화면에 보이는 모습들. 한글은 자판을 누르는 순서대로 조합된다.
//   '름' → ['ㄹ', '르', '름'],  '이' → ['ㅇ', '이'],  'a' → ['a']
function strokes(char: string): string[] {
  const code = char.charCodeAt(0);
  if (code < FIRST || code > LAST) return [char];
  const offset = code - FIRST;
  const initial = Math.floor(offset / 588);
  const hasFinal = offset % 28 !== 0;
  const withoutFinal = String.fromCharCode(code - (offset % 28));
  return hasFinal ? [INITIALS[initial], withoutFinal, char] : [INITIALS[initial], char];
}

// 문장 전체를 치는 동안 차례로 보이는 모습들.
function frames(text: string): string[] {
  const out: string[] = [];
  let typed = '';
  for (const char of text) {
    for (const partial of strokes(char)) out.push(typed + partial);
    typed += char;
  }
  return out;
}

interface Props {
  text: string;
  // 한 번 누를 때마다 걸리는 시간(ms)
  speed?: number;
  // 치기 시작하기 전의 뜸(ms)
  delay?: number;
  // 문장을 치기 시작할 때 한 번 부른다. 입력칸처럼 문장과 함께 나타날 것을 맞추는 데 쓴다.
  onStart?: () => void;
}

// 사람이 자판으로 치는 것처럼 글자가 나타나는 제목. 문장이 바뀌면 지우고 다시 친다.
// 화면 낭독기에는 완성된 문장만 전달하고, "동작 줄이기" 설정에서는 바로 완성된 문장을 보여준다.
export default function Typed({ text, speed = 26, delay = 120, onStart }: Props) {
  const sequence = useMemo(() => frames(text), [text]);
  const [index, setIndex] = useState(-1);
  // 부모가 다시 그려져 함수가 새로 만들어져도 타이핑을 처음부터 다시 하지 않도록 최신 것만 기억해 둔다.
  const started = useRef(onStart);
  started.current = onStart;

  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setIndex(sequence.length - 1);
      started.current?.();
      return;
    }
    setIndex(-1);
    let i = -1;
    let interval: ReturnType<typeof setInterval> | undefined;
    const start = setTimeout(() => {
      started.current?.();
      interval = setInterval(() => {
        i += 1;
        setIndex(i);
        if (i >= sequence.length - 1) clearInterval(interval);
      }, speed);
    }, delay);
    return () => { clearTimeout(start); clearInterval(interval); };
  }, [sequence, speed, delay]);

  const done = index >= sequence.length - 1;
  return (
    <h1 className="typed" aria-label={text}>
      <span aria-hidden="true">{index >= 0 ? sequence[index] : ''}</span>
      <span className={`type-caret ${done ? 'is-idle' : ''}`} aria-hidden="true" />
    </h1>
  );
}
