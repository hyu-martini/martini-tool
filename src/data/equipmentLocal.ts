// 브라우저 저장소 구현. Firebase 설정값이 없을 때만 쓰는 개발용이다.
import {
  availableOf, cleanBorrowInput, cleanGearInput, cleanStockInput, dayString, IN_USE_MESSAGE, NOT_AVAILABLE_MESSAGE, NOT_LENDABLE_MESSAGE,
  sortGear, sortLoans, sortStock,
  type EquipmentStore, type GearItem, type GearLoan, type StockCategory, type StockItem, type StockUnit,
} from './equipmentModel';
import { currentSemester } from './memberModel';

const KEY = 'martini-tool:equipment';
const DAY = 86400000;

interface State {
  stock: StockItem[];
  gear: GearItem[];
  loans: GearLoan[];
}

// 가상 재고의 한 병 용량과 부족 기준.
const SEED_SIZE: Record<string, number> = { 'seed-1': 700, 'seed-2': 750, 'seed-3': 700, 'seed-4': 700, 'seed-5': 750, 'seed-6': 1000, 'seed-8': 500 };
const SEED_MINIMUM: Record<string, number> = { 'seed-1': 1400, 'seed-2': 1500, 'seed-3': 350, 'seed-6': 500, 'seed-8': 250 };

// 화면 확인용 가상 자료. 빌린 사람은 membersLocal.ts의 가상 부원이다.
function seed(): State {
  const now = Date.now();
  const at = new Date(now).toISOString();
  const semester = currentSemester();
  const stock = (id: string, name: string, category: StockCategory, quantity: number, unit: StockUnit = 'ml', note = ''): StockItem =>
    ({ id, name, category, unit, quantity, size: SEED_SIZE[id] ?? 0, minimum: SEED_MINIMUM[id] ?? 0, note, createdAt: at, updatedAt: at });
  const gear = (id: string, name: string, quantity: number, borrowed: number, location: string, description: string, precautions: string, lendable = true): GearItem =>
    ({ id, name, quantity, borrowed, location, description, precautions, photo: '', lendable, createdAt: at, updatedAt: at });
  const loan = (id: string, gearId: string, gearName: string, name: string, studentId: string, daysAgo: number, dueInDays: number | null, returnedDaysAgo: number | null): GearLoan => ({
    id, gearId, gearName, quantity: 1, studentId, name, semester, note: '', lentBy: 'member',
    dueDate: dueInDays === null ? '' : dayString(new Date(now + dueInDays * DAY)),
    status: returnedDaysAgo === null ? 'borrowed' : 'returned',
    returnedBy: returnedDaysAgo === null ? '' : 'member',
    borrowedAt: new Date(now - daysAgo * DAY).toISOString(),
    returnedAt: returnedDaysAgo === null ? '' : new Date(now - returnedDaysAgo * DAY).toISOString(),
  });
  return {
    stock: [
      stock('seed-1', '보기 진', '증류주', 6200),
      stock('seed-2', '보기 보드카', '증류주', 950),
      stock('seed-3', '보기 트리플 섹', '리큐르', 210),
      stock('seed-4', '보기 피치 리큐르', '리큐르', 0),
      stock('seed-5', '보기 드라이 베르무트', '베르무트', 450),
      stock('seed-6', '레몬 주스', '음료·주스', 1100),
      stock('seed-7', '토닉워터', '음료·주스', 0),
      stock('seed-8', '심플시럽', '시럽·믹스', 150),
      stock('seed-9', '소금', '기타 재료', 1, '팩'),
      stock('seed-10', '비터', '기타 재료', 1, '병', '개봉함'),
    ],
    gear: [
      gear('seed-a', '돗자리', 2, 1, '동아리방 소파 옆', '야외 행사용 대형 돗자리', '젖었으면 말려서 넣어 주세요.'),
      gear('seed-b', '워터저그', 1, 1, '동아리방 책장 아래 칸', '10L 워터저그', '사용 후 씻어서 말려 주세요.'),
      gear('seed-c', '블루투스 스피커', 1, 0, '회장 보관', '', '', false),
    ],
    loans: [
      loan('seed-l1', 'seed-a', '돗자리', '최민준', '2024000004', 2, 5, null),
      loan('seed-l2', 'seed-b', '워터저그', '정유나', '2025000005', 9, -2, null), // 반납 예정일이 지남
      loan('seed-l3', 'seed-a', '돗자리', '박서연', '2024000003', 20, null, 18),
    ],
  };
}

function persist(state: State) {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // 저장소를 쓸 수 없는 환경에서는 새로고침 전까지만 유지된다.
  }
}

function load(): State {
  try {
    const raw = localStorage.getItem(KEY);
    // 대여 기능이 생기기 전에 저장된 자료는 가상 자료로 다시 시작한다.
    if (raw && Array.isArray((JSON.parse(raw) as State).loans)) return JSON.parse(raw) as State;
  } catch {
    // 저장소를 읽을 수 없으면 가상 데이터로 시작한다.
  }
  const state = seed();
  persist(state);
  return state;
}

export function createLocalEquipmentStore(): EquipmentStore & { reset(): Promise<void> } {
  let state = load();
  const watchers = new Set<() => void>();
  const commit = (next: State) => { state = next; persist(state); watchers.forEach((notify) => notify()); };
  // 지금 값을 바로 알려 주고, 바뀔 때마다 다시 알려 준다.
  const watch = (notify: () => void) => { watchers.add(notify); queueMicrotask(notify); return () => { watchers.delete(notify); }; };

  return {
    async listStock() {
      return sortStock([...state.stock]);
    },
    async saveStock(input) {
      const fields = cleanStockInput(input);
      const now = new Date().toISOString();
      const old = state.stock.find((r) => r.id === input.id);
      if (input.id && !old) throw new Error('이미 삭제된 품목입니다. 목록을 새로 불러와 주세요.');
      const saved: StockItem = { ...fields, id: old?.id ?? crypto.randomUUID(), createdAt: old?.createdAt ?? now, updatedAt: now };
      commit({ ...state, stock: old ? state.stock.map((r) => (r.id === old.id ? saved : r)) : [...state.stock, saved] });
      return saved;
    },
    async removeStock(item) {
      commit({ ...state, stock: state.stock.filter((r) => r.id !== item.id) });
    },

    async listGear() {
      return sortGear([...state.gear]);
    },
    async saveGear(input) {
      const fields = cleanGearInput(input);
      const now = new Date().toISOString();
      const old = state.gear.find((r) => r.id === input.id);
      if (input.id && !old) throw new Error('이미 삭제된 비품입니다. 목록을 새로 불러와 주세요.');
      if (old && fields.quantity < old.borrowed) throw new Error(`지금 ${old.borrowed}개가 대여 중이라 보유 수량을 그보다 적게 할 수 없습니다.`);
      const saved: GearItem = { ...fields, id: old?.id ?? crypto.randomUUID(), borrowed: old?.borrowed ?? 0, createdAt: old?.createdAt ?? now, updatedAt: now };
      commit({ ...state, gear: old ? state.gear.map((r) => (r.id === old.id ? saved : r)) : [...state.gear, saved] });
      return saved;
    },
    async removeGear(item) {
      if ((state.gear.find((r) => r.id === item.id)?.borrowed ?? 0) > 0) throw new Error(IN_USE_MESSAGE);
      commit({ ...state, gear: state.gear.filter((r) => r.id !== item.id) });
    },

    watchGear(onData) {
      return watch(() => onData(sortGear([...state.gear])));
    },
    watchLoans(onData) {
      return watch(() => onData(sortLoans([...state.loans])));
    },
    watchMyLoans(studentId, onData) {
      return watch(() => onData(sortLoans(state.loans.filter((l) => l.studentId === studentId))));
    },

    async borrow(input) {
      const clean = cleanBorrowInput(input);
      const gear = state.gear.find((r) => r.id === input.gear.id);
      if (!gear || (!gear.lendable && input.by === 'member')) throw new Error(NOT_LENDABLE_MESSAGE);
      if (availableOf(gear) < clean.quantity) throw new Error(NOT_AVAILABLE_MESSAGE);
      const loan: GearLoan = {
        id: crypto.randomUUID(), gearId: gear.id, gearName: gear.name, ...clean, ...input.borrower,
        status: 'borrowed', lentBy: input.by, returnedBy: '', borrowedAt: new Date().toISOString(), returnedAt: '',
      };
      commit({
        ...state,
        gear: state.gear.map((r) => (r.id === gear.id ? { ...r, borrowed: r.borrowed + clean.quantity } : r)),
        loans: [...state.loans, loan],
      });
    },
    async returnLoan(loan, by) {
      const current = state.loans.find((l) => l.id === loan.id);
      if (!current || current.status !== 'borrowed') return;
      commit({
        ...state,
        gear: state.gear.map((r) => (r.id === current.gearId ? { ...r, borrowed: Math.max(0, r.borrowed - current.quantity) } : r)),
        loans: state.loans.map((l) => (l.id === current.id ? { ...l, status: 'returned', returnedBy: by, returnedAt: new Date().toISOString() } : l)),
      });
    },
    async removeLoan(loan) {
      commit({ ...state, loans: state.loans.filter((l) => l.id !== loan.id) });
    },

    async reset() {
      commit(seed());
    },
  };
}
