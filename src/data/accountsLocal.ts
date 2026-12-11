// 브라우저 저장소 구현. Firebase 설정값이 없을 때만 쓰는 개발용이다.
import { cleanAccountInput, sortAccounts, type Account, type AccountStore } from './accountModel';

const KEY = 'martini-tool:accounts';

// 화면 확인용 가상 계좌. 실제 계좌가 아니다.
function seed(): Account[] {
  const at = new Date().toISOString();
  return [
    { id: 'seed-1', bank: '예시은행', number: '000-0000-0000', holder: '마티니', memo: '회비용', isDefault: true, createdAt: at, updatedAt: at },
    { id: 'seed-2', bank: '보기은행', number: '111-11-111111', holder: '김하늘', memo: '행사 참가비', isDefault: false, createdAt: at, updatedAt: at },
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

export function createLocalAccountStore(): AccountStore & { reset(): Promise<void> } {
  let rows = load();
  return {
    async list() {
      return sortAccounts([...rows]);
    },
    async save(input) {
      const fields = cleanAccountInput(input);
      const now = new Date().toISOString();
      const old = rows.find((a) => a.id === input.id);
      const next: Account = {
        id: old?.id ?? crypto.randomUUID(),
        ...fields,
        isDefault: fields.isDefault || rows.length === 0,
        createdAt: old?.createdAt ?? now,
        updatedAt: now,
      };
      rows = (old ? rows.map((a) => (a.id === old.id ? next : a)) : [...rows, next])
        .map((a) => (next.isDefault && a.id !== next.id ? { ...a, isDefault: false } : a));
      persist(rows);
      return next;
    },
    async remove(account) {
      rows = rows.filter((a) => a.id !== account.id);
      persist(rows);
    },
    async reset() {
      rows = seed();
      persist(rows);
    },
  };
}
