// 브라우저 저장소 구현. Firebase 설정값이 없을 때만 쓰는 개발용이다.
import { SINGLE_TITLES, sortAccounts, type Account, type StaffStore } from './staffModel';

const KEY = 'martini-tool:staff-v3';
export const LOCAL_UID = 'local-me';

// 화면 확인용 가상 계정. 실제 인물이 아니다.
function seed(): Account[] {
  const at = (daysAgo: number) => new Date(Date.now() - daysAgo * 86400000).toISOString();
  return [
    { uid: LOCAL_UID, email: 'me@example.com', name: '', lastLoginAt: at(0), level: 'admin', title: '' },
    { uid: 'local-5', email: 'president@example.com', name: '김하늘', lastLoginAt: at(0), level: 'staff', title: '회장' },
    { uid: 'local-2', email: 'vice@example.com', name: '이도윤', lastLoginAt: at(1), level: 'staff', title: '부회장' },
    { uid: 'local-3', email: 'education@example.com', name: '', lastLoginAt: at(3), level: 'staff', title: '운영진' },
    { uid: 'local-4', email: 'newcomer@example.com', name: '', lastLoginAt: at(0), level: 'none', title: '' },
  ];
}

function persist(rows: Account[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(rows));
  } catch {
    // 저장소를 쓸 수 없는 환경에서는 새로고침 전까지만 유지된다.
  }
}

function load(): Account[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as Account[];
  } catch {
    // 저장소를 읽을 수 없으면 가상 데이터로 시작한다.
  }
  const rows = seed();
  persist(rows);
  return rows;
}

export function createLocalStaffStore(): StaffStore & { reset(): Promise<void> } {
  let rows = load();
  return {
    async list() {
      return sortAccounts([...rows]);
    },
    async save(account, title, name) {
      const cleanName = name.trim();
      rows = rows.map((row) => {
        // 관리자 계정은 이름만 바뀐다.
        if (row.uid === account.uid) return row.level === 'admin' ? { ...row, name: cleanName } : { ...row, level: title ? 'staff' : 'none', title, name: title ? cleanName : '' };
        // 회장·부회장은 한 사람만 맡는다. 맡고 있던 다른 계정은 운영진이 된다.
        return account.level !== 'admin' && SINGLE_TITLES.includes(title) && row.level === 'staff' && row.title === title ? { ...row, title: '운영진' } : row;
      });
      persist(rows);
    },
    async dismiss(account) {
      if (account.level !== 'none') throw new Error('승인 대기 계정만 지울 수 있습니다.');
      rows = rows.filter((row) => row.uid !== account.uid);
      persist(rows);
    },
    async reset() {
      rows = seed();
      persist(rows);
    },
  };
}
