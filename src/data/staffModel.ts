// 운영진 권한의 자료형.
//   계정: 앱에 한 번이라도 로그인한 Firebase 계정
//   권한: 없음(앱을 쓸 수 없음) / 운영진(앱 사용) / 관리자(앱 사용 + 운영진 권한 설정)
//   직책: 회장, 부회장. 한 직책은 한 사람만 맡는다.

export type Level = 'none' | 'staff' | 'admin';
export type Title = '' | '회장' | '부회장';

export const TITLES: Title[] = ['회장', '부회장'];
export const LEVEL_LABEL: Record<Level, string> = { none: '권한 없음', staff: '운영진', admin: '관리자' };

export interface Account {
  uid: string;
  email: string;
  lastLoginAt: string;
  level: Level;
  title: Title;
}

export interface StaffStore {
  list(): Promise<Account[]>;
  // accounts는 직책이 겹치는 다른 계정을 찾는 데 쓴다.
  save(account: Account, level: Level, title: Title, accounts: Account[]): Promise<void>;
}

export const toTitle = (value: unknown): Title => (TITLES.includes(value as Title) ? (value as Title) : '');

const ORDER: Record<Level, number> = { admin: 0, staff: 1, none: 2 };
export function sortAccounts(rows: Account[]): Account[] {
  return rows.sort((a, b) => ORDER[a.level] - ORDER[b.level] || a.email.localeCompare(b.email));
}
