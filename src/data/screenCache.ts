import { useCallback, useReducer } from 'react';

// 화면이 마지막으로 보여준 목록을 기억해 둔다. 같은 화면에 다시 들어오면 그 내용을 먼저 보여주고,
// 새로 받은 내용이 오면 바꿔 끼운다. 그래서 탭을 오갈 때마다 "불러오는 중"이 깜빡이지 않는다.
// 기기에 저장하지 않고 앱이 열려 있는 동안만 기억하며, 로그아웃하면 비운다.
const cache = new Map<string, unknown>();

// useState처럼 쓴다. 처음 값은 기억해 둔 것이고, 없으면 null(아직 불러오지 않음)이다.
export function useCached<T>(key: string): [T | null, (value: T) => void] {
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  const set = useCallback((value: T) => { cache.set(key, value); redraw(); }, [key]);
  return [(cache.get(key) as T | undefined) ?? null, set];
}

export const clearScreenCache = () => cache.clear();
