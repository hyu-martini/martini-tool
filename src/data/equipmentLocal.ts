// 브라우저 저장소 구현. Firebase 설정값이 없을 때만 쓰는 개발용이다.
import {
  cleanGearInput, cleanStockInput, sortGear, sortStock,
  type EquipmentStore, type GearItem, type StockCategory, type StockItem, type StockUnit,
} from './equipmentModel';

const KEY = 'martini-tool:equipment';

interface State {
  stock: StockItem[];
  gear: GearItem[];
}

// 가상 재고의 한 병 용량과 부족 기준.
const SEED_SIZE: Record<string, number> = { 'seed-1': 700, 'seed-2': 750, 'seed-3': 700, 'seed-4': 700, 'seed-5': 750, 'seed-6': 1000, 'seed-8': 500 };
const SEED_MINIMUM: Record<string, number> = { 'seed-1': 1400, 'seed-2': 1500, 'seed-3': 350, 'seed-6': 500, 'seed-8': 250 };

// 화면 확인용 가상 자료.
function seed(): State {
  const at = new Date().toISOString();
  const stock = (id: string, name: string, category: StockCategory, quantity: number, unit: StockUnit = 'ml', note = ''): StockItem =>
    ({ id, name, category, unit, quantity, size: SEED_SIZE[id] ?? 0, minimum: SEED_MINIMUM[id] ?? 0, note, createdAt: at, updatedAt: at });
  const gear = (id: string, name: string, quantity: number, location: string, description: string, precautions: string, lendable = true): GearItem =>
    ({ id, name, quantity, location, description, precautions, photo: '', lendable, createdAt: at, updatedAt: at });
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
      gear('seed-a', '돗자리', 2, '동아리방 소파 옆', '야외 행사용 대형 돗자리', '젖었으면 말려서 넣어 주세요.'),
      gear('seed-b', '워터저그', 1, '동아리방 책장 아래 칸', '10L 워터저그', '사용 후 씻어서 말려 주세요.'),
      gear('seed-c', '블루투스 스피커', 1, '회장 보관', '', '', false),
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
    if (raw) return JSON.parse(raw) as State;
  } catch {
    // 저장소를 읽을 수 없으면 가상 데이터로 시작한다.
  }
  const state = seed();
  persist(state);
  return state;
}

export function createLocalEquipmentStore(): EquipmentStore & { reset(): Promise<void> } {
  let state = load();
  const commit = (next: State) => { state = next; persist(state); };

  // 있던 것이면 바꾸고, 없던 것이면 새 번호로 더한다.
  function upsert<T extends { id: string; createdAt: string; updatedAt: string }>(rows: T[], id: string | undefined, fields: Omit<T, 'id' | 'createdAt' | 'updatedAt'>): { rows: T[]; saved: T } {
    const now = new Date().toISOString();
    const old = rows.find((r) => r.id === id);
    if (id && !old) throw new Error('이미 삭제된 품목입니다. 목록을 새로 불러와 주세요.');
    const saved = { ...fields, id: old?.id ?? crypto.randomUUID(), createdAt: old?.createdAt ?? now, updatedAt: now } as T;
    return { rows: old ? rows.map((r) => (r.id === old.id ? saved : r)) : [...rows, saved], saved };
  }

  return {
    async listStock() {
      return sortStock([...state.stock]);
    },
    async saveStock(input) {
      const { rows, saved } = upsert(state.stock, input.id, cleanStockInput(input));
      commit({ ...state, stock: rows });
      return saved;
    },
    async removeStock(item) {
      commit({ ...state, stock: state.stock.filter((r) => r.id !== item.id) });
    },
    async listGear() {
      return sortGear([...state.gear]);
    },
    async saveGear(input) {
      const { rows, saved } = upsert(state.gear, input.id, cleanGearInput(input));
      commit({ ...state, gear: rows });
      return saved;
    },
    async removeGear(item) {
      commit({ ...state, gear: state.gear.filter((r) => r.id !== item.id) });
    },
    async reset() {
      commit(seed());
    },
  };
}
