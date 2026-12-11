// 앱 전체에서 보는 학기. 더보기에서 바꾸고, 명부와 가입 신청이 이 학기를 따른다.
import { useSyncExternalStore } from 'react';
import { currentSemester } from './memberModel';

const KEY = 'martini-tool:semester';
const listeners = new Set<() => void>();

// 고른 학기는 이 기기에 기억한다. 다만 달력상 학기가 넘어가면(예: 2학기 → 다음 해 1학기)
// 예전 학기에 머물지 않도록 새 학기로 되돌린다.
function read(): string {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { value?: string; chosenIn?: string } | null;
    if (saved?.chosenIn === currentSemester() && /^\d{4}-[12]$/.test(saved.value ?? '')) return saved.value!;
  } catch {
    // 저장된 값을 읽을 수 없으면 현재 학기를 쓴다.
  }
  return currentSemester();
}

let value = read();

export function setSemester(next: string) {
  value = next;
  try {
    localStorage.setItem(KEY, JSON.stringify({ value: next, chosenIn: currentSemester() }));
  } catch {
    // 저장소를 쓸 수 없으면 새로고침 전까지만 유지된다.
  }
  listeners.forEach((listener) => listener());
}

export function useSemester(): string {
  return useSyncExternalStore(
    (listener) => { listeners.add(listener); return () => listeners.delete(listener); },
    () => value,
  );
}

export function nextSemester(semester: string): string {
  const [year, term] = semester.split('-').map(Number);
  return term === 1 ? `${year}-2` : `${year + 1}-1`;
}
