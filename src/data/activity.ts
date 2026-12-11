// 활동 기록: 운영진이 앱에서 무엇을 바꿨는지 남긴다 (누가, 언제, 어느 기능에서, 무엇을).
//   activity/{자동 ID}  { at, uid, actor, area, text }
//   만들기: 로그인한 운영진 누구나 (자기 이름으로만). 읽기: 회장·부회장과 관리자 계정. 고치기·지우기: 아무도 못 한다.
// 화면은 기록을 직접 남기지 않는다. 각 기능의 저장소를 logged()로 감싸 두면, 바꾸는 동작이 성공한 뒤에 기록이 남는다.
// 기록을 남기지 못해도 하던 일은 그대로 끝난다.
import { addDoc, collection, getDocs, limit, orderBy, query, serverTimestamp } from 'firebase/firestore';
import { getDb } from './firebase';
import { isFirebaseConfigured } from './firebaseConfig';

export const AREAS = ['명부', '가입 신청', '행사', '재고', '대여 비품', '계좌', '운영진 권한', '레시피', '회의록', '빙고', '설정'] as const;
export type Area = (typeof AREAS)[number];

export interface Activity {
  id: string;
  at: string; // 기록한 시각 (ISO)
  uid: string; // 한 사람의 계정
  actor: string; // 한 사람의 이름이나 직책 (그때의 표기)
  area: Area;
  text: string; // 무엇을 했는지. 예: "홍길동(2026012345) 부원 추가"
}

export interface ActivityEntry {
  area: Area;
  text: string;
}

const MAX_TEXT = 200;

// ---------- 지금 로그인한 운영진 ----------
// 로그인 확인(AuthGate)이 알려 준다. 부원 화면이나 로그인 전에는 없고, 그때는 기록하지 않는다.
let actor: { uid: string; label: string } | null = null;
export function setActivityActor(next: { uid: string; label: string } | null) {
  actor = next;
}

// ---------- 저장 ----------
interface ActivityStore {
  add(entry: Omit<Activity, 'id' | 'at'>): Promise<void>;
  list(max: number): Promise<Activity[]>; // 최근 것부터
}

function createFirestoreActivityStore(): ActivityStore {
  const ref = () => collection(getDb(), 'activity');
  return {
    async add(entry) {
      await addDoc(ref(), { ...entry, at: serverTimestamp() });
    },
    async list(max) {
      const snap = await getDocs(query(ref(), orderBy('at', 'desc'), limit(max)));
      return snap.docs.map((d) => {
        const data = d.data();
        return { id: d.id, at: data.at?.toDate?.().toISOString() ?? '', uid: data.uid ?? '', actor: data.actor ?? '', area: data.area ?? '설정', text: data.text ?? '' };
      });
    },
  };
}

// 브라우저 저장소 구현. Firebase 설정값이 없을 때만 쓰는 개발용이다.
const LOCAL_KEY = 'martini-tool:activity';
function createLocalActivityStore(): ActivityStore & { reset(): Promise<void> } {
  const read = (): Activity[] => { try { return JSON.parse(localStorage.getItem(LOCAL_KEY) ?? '[]') as Activity[]; } catch { return []; } };
  const write = (rows: Activity[]) => { try { localStorage.setItem(LOCAL_KEY, JSON.stringify(rows.slice(0, 500))); } catch { /* 새로고침 전까지만 유지된다 */ } };
  return {
    async add(entry) {
      write([{ ...entry, id: crypto.randomUUID(), at: new Date().toISOString() }, ...read()]);
    },
    async list(max) {
      return read().slice(0, max);
    },
    async reset() {
      write([]);
    },
  };
}

const localStore = isFirebaseConfigured ? null : createLocalActivityStore();
const store: ActivityStore = localStore ?? createFirestoreActivityStore();

export const listActivity = (max: number) => store.list(max);
// 브라우저 저장소 모드에서만 있는 개발용 기능.
export const resetLocalActivity = localStore ? () => localStore.reset() : null;

// 기록 한 줄을 남긴다. 운영진으로 로그인하지 않았으면 아무것도 하지 않는다. 실패는 삼킨다.
export function recordActivity(entry: ActivityEntry | null | undefined): void {
  if (!entry || !actor) return;
  void store.add({ uid: actor.uid, actor: actor.label.slice(0, 60), area: entry.area, text: entry.text.slice(0, MAX_TEXT) }).catch(() => {});
}

// ---------- 저장소 감싸기 ----------
// 저장소의 기능마다 "성공하면 무엇이라고 적을지"를 정해 준다. 적지 않은 기능은 그대로 둔다.
// 설명 함수는 그 기능이 받은 값(args)과 돌려준 값(result)을 받는다. null을 돌려주면 기록하지 않는다.
type Describers<T> = {
  [K in keyof T]?: T[K] extends (...args: infer A) => Promise<infer R> ? (args: A, result: R) => ActivityEntry | null : never;
};

export function logged<T extends object>(base: T, describers: Describers<T>): T {
  const wrapped = { ...base } as Record<string, unknown>;
  for (const key of Object.keys(describers)) {
    const original = (base as Record<string, unknown>)[key] as (...args: unknown[]) => Promise<unknown>;
    const describe = (describers as Record<string, (args: unknown[], result: unknown) => ActivityEntry | null>)[key];
    wrapped[key] = async (...args: unknown[]) => {
      const result = await original.apply(base, args);
      try { recordActivity(describe(args, result)); } catch { /* 설명을 만들지 못해도 하던 일은 끝낸다 */ }
      return result;
    };
  }
  return wrapped as T;
}
