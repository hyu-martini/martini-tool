// 운영진 권한의 자료형.
//   계정: 앱에 한 번이라도 로그인한 Firebase 계정
//   직책: 회장, 부회장, 운영진. 직책이 곧 권한이다.
//     회장·부회장  모든 기능 (운영진 권한, 계좌, 가입 신청 설정, 운영 설정 포함). 각각 한 사람만 맡는다.
//     운영진        명부·행사·비품과, 더보기의 회의록·대여 기록
//   관리자 계정: 처음부터 등록된 계정(level이 'admin'). 직책 없이 모든 권한을 갖고, 이 화면에서 바꿀 수 없다.
// firestore.rules에도 같은 구분이 있으니 함께 고친다.

export type Level = 'none' | 'staff' | 'admin';
export type Title = '' | '회장' | '부회장' | '운영진';

export const TITLES: Exclude<Title, ''>[] = ['회장', '부회장', '운영진'];
// 한 사람만 맡는 직책. 다른 사람에게 주면 맡고 있던 사람은 운영진이 된다.
export const SINGLE_TITLES: Title[] = ['회장', '부회장'];

export interface Account {
  uid: string;
  email: string;
  name: string; // 운영진 권한 화면에서 정하는 이름. 정하지 않았으면 빈 값
  lastLoginAt: string;
  level: Level; // none: 승인 대기, staff: 직책을 받은 계정, admin: 관리자 계정
  title: Title; // 관리자 계정과 승인 대기 계정은 빈 값
}

export interface StaffStore {
  list(): Promise<Account[]>;
  // 직책과 이름을 정한다. 직책이 빈 값이면 권한을 없앤다 (이름도 함께 지워진다).
  // 관리자 계정은 이름만 바뀐다. accounts는 같은 직책을 맡고 있던 계정을 찾는 데 쓴다.
  save(account: Account, title: Title, name: string, accounts: Account[]): Promise<void>;
}

// 저장된 값을 직책으로 읽는다. 직책 없이 권한만 있던 예전 계정은 운영진으로 본다.
export function toTitle(level: unknown, title: unknown): Title {
  if (level === 'admin') return '';
  return TITLES.includes(title as Exclude<Title, ''>) ? (title as Title) : '운영진';
}

// 모든 기능을 쓸 수 있는지: 관리자 계정이거나 회장·부회장.
export const hasFullAccess = (level: unknown, title: Title) => level === 'admin' || SINGLE_TITLES.includes(title);

export const MAX_NAME = 20;
// 목록과 프로필에 보여줄 이름. 이름을 정하지 않은 계정은 이메일로 보여준다.
export const displayName = (account: Pick<Account, 'name' | 'email'>) => account.name || account.email || '이메일 없음';

export const roleLabel = (account: Pick<Account, 'level' | 'title'>) => (account.level === 'admin' ? '관리자' : account.title || '권한 없음');

const ORDER = (a: Account) => (a.level === 'admin' ? 0 : a.level === 'none' ? 9 : 1 + TITLES.indexOf(a.title as Exclude<Title, ''>));
export function sortAccounts(rows: Account[]): Account[] {
  return rows.sort((a, b) => ORDER(a) - ORDER(b) || a.email.localeCompare(b.email));
}
