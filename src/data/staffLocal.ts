// 브라우저 저장소 구현. Firebase 설정값이 없을 때만 쓰는 개발용이다.
import { sortAccounts, type Account, type StaffStore } from './staffModel';

const KEY = 'martini-tool:staff';
export const LOCAL_UID = 'local-me';

// 화면 확인용 가상 계정. 실제 인물이 아니다.
function seed(): Account[] {
  const at = (daysAgo: number) => new Date(Date.now() - daysAgo * 86400000).toISOString();
  return [
    { uid: LOCAL_UID, email: 'me@example.com', lastLoginAt: at(0), level: 'admin', title: '회장' },
    { uid: 'local-2', email: 'vice@example.com', lastLoginAt: at(1), level: 'staff', title: '부회장' },
    { uid: 'local-3', email: 'education@example.com', lastLoginAt: at(3), level: 'staff', title: '' },
    { uid: 'local-4', email: 'newcomer@example.com', lastLoginAt: at(0), level: 'none', title: '' },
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
    async save(account, level, title) {
      rows = rows.map((row) => {
        if (row.uid === account.uid) return { ...row, level, title: level === 'none' ? '' : title };
        return title && level !== 'none' && row.title === title ? { ...row, title: '' } : row;
      });
      persist(rows);
    },
    async reset() {
      rows = seed();
      persist(rows);
    },
  };
}
