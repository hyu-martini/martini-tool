import { useSyncExternalStore } from 'react';

// 밝은·어두운 테마. 처음에는 기기 설정을 따르고, 더보기에서 한 번 바꾸면 그 선택을 이 기기에 기억한다.
// 선택은 <html data-theme="light|dark">로 표시하고, 색은 styles.css가 그 표시를 보고 정한다.
// 화면이 뜨기 전에 깜빡이지 않도록 index.html의 짧은 스크립트가 같은 값을 먼저 적용한다.
export type Theme = 'light' | 'dark';

const KEY = 'martini-tool:theme';
const system = matchMedia('(prefers-color-scheme: dark)');
const listeners = new Set<() => void>();

function saved(): Theme | null {
  try {
    const value = localStorage.getItem(KEY);
    return value === 'light' || value === 'dark' ? value : null;
  } catch {
    return null;
  }
}

// 지금 화면에 적용된 테마.
export const currentTheme = (): Theme => saved() ?? (system.matches ? 'dark' : 'light');

// 기기 상단 알림바가 앱과 이어져 보이도록 알림바 색을 앱 배경색과 같게 둔다.
export function syncThemeColor() {
  const background = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
  if (background) document.querySelector('meta[name="theme-color"]')?.setAttribute('content', background);
}

function apply() {
  const choice = saved();
  if (choice) document.documentElement.dataset.theme = choice;
  else delete document.documentElement.dataset.theme;
  syncThemeColor();
  listeners.forEach((listener) => listener());
}

export function toggleTheme() {
  const next: Theme = currentTheme() === 'dark' ? 'light' : 'dark';
  try { localStorage.setItem(KEY, next); } catch { /* 저장소를 못 쓰면 이번에 열어 둔 동안만 적용된다 */ }
  apply();
}

// 기기 설정이 바뀌면, 직접 고른 적이 없는 경우에 따라 바뀐다.
system.addEventListener('change', apply);
apply();

export function useTheme(): Theme {
  return useSyncExternalStore(
    (listener) => { listeners.add(listener); return () => listeners.delete(listener); },
    currentTheme,
  );
}
