// 앱 전체에서 보는 학기. 운영 설정에서 관리자가 바꾸면 모든 운영진에게 함께 적용된다.
// 명부, 가입 신청, 행사가 이 학기를 따른다.
//
// Firebase를 쓸 때: Firestore의 settings/club 문서에 저장하고, 바뀌면 열려 있는 모든 기기에 바로 반영된다.
// 아직 정한 적이 없으면 달력상 지금 학기를 쓴다.
// Firebase 설정값이 없을 때(개발용): 이 브라우저에만 저장한다.
import { recordActivity } from './activity';
import { useSyncExternalStore } from 'react';
import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import { getDb } from './firebase';
import { isFirebaseConfigured } from './firebaseConfig';
import { currentSemester } from './memberModel';

const KEY = 'martini-tool:semester';
const listeners = new Set<() => void>();
const valid = (semester: unknown): semester is string => typeof semester === 'string' && /^\d{4}-[12]$/.test(semester);

function readLocal(): string {
  try {
    const saved = localStorage.getItem(KEY);
    if (valid(saved)) return saved;
  } catch {
    // 저장된 값을 읽을 수 없으면 지금 학기를 쓴다.
  }
  return currentSemester();
}

// Firebase를 쓸 때도 마지막으로 받은 학기를 기기에 적어 두고 그 값으로 시작한다.
// 앱을 다시 열 때 서버 값을 기다리지 않아도 지난번과 같은 학기가 바로 보인다.
let value = readLocal();

function apply(next: string) {
  if (next === value) return;
  value = next;
  try { localStorage.setItem(KEY, next); } catch { /* 저장소를 쓸 수 없으면 다음에 열 때 서버 값을 기다린다 */ }
  listeners.forEach((listener) => listener());
}

export function useSemester(): string {
  return useSyncExternalStore(
    (listener) => { listeners.add(listener); return () => listeners.delete(listener); },
    () => value,
  );
}

// ---- 서버와 맞추기 ----

const settingsRef = () => doc(getDb(), 'settings', 'club');
let unsubscribe: (() => void) | null = null;

// 서버의 학기를 지켜보기 시작한다. 첫 값을 받으면(또는 받지 못해도) 끝나는 약속을 돌려주므로,
// 화면을 그리기 전에 기다리면 예전 학기가 잠깐 보였다 바뀌는 일을 막을 수 있다.
export function startSemesterSync(): Promise<void> {
  if (!isFirebaseConfigured || unsubscribe) return Promise.resolve();
  return new Promise((resolve) => {
    // 서버가 늦더라도 화면을 붙잡아 두지 않는다.
    const timer = setTimeout(resolve, 4000);
    const done = () => { clearTimeout(timer); resolve(); };
    unsubscribe = onSnapshot(
      settingsRef(),
      (snap) => {
        const saved = snap.data()?.semester;
        apply(valid(saved) ? saved : currentSemester());
        done();
      },
      () => done(),
    );
  });
}

export function stopSemesterSync() {
  unsubscribe?.();
  unsubscribe = null;
}

// 학기를 바꾼다. Firebase를 쓸 때는 관리자만 할 수 있고(보안 규칙), 실패하면 오류를 던진다.
export async function saveSemester(next: string): Promise<void> {
  if (!valid(next)) throw new Error('학기를 확인해 주세요.');
  if (isFirebaseConfigured) {
    await setDoc(settingsRef(), { semester: next, updatedAt: new Date().toISOString() });
  } else {
    try {
      localStorage.setItem(KEY, next);
    } catch {
      // 저장소를 쓸 수 없으면 새로고침 전까지만 유지된다.
    }
  }
  apply(next);
  recordActivity({ area: '설정', text: `${next.replace('-', ' ')}학기로 학기 변경` });
}

export function nextSemester(semester: string): string {
  const [year, term] = semester.split('-').map(Number);
  return term === 1 ? `${year}-2` : `${year + 1}-1`;
}
