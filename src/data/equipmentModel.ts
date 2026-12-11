// 비품 탭의 자료형과 저장소 공통 규칙. 두 가지를 다룬다.
//   재고(stock): 술과 재료처럼 쓰면 줄어드는 것. 남은 양을 적어 둔다.
//   대여 비품(gear): 돗자리처럼 빌려 쓰고 돌려놓는 것. 위치와 주의 사항을 적어 둔다.
// 학기와 상관없이 이어지는 자료라 학기 아래에 두지 않는다.

export const STOCK_CATEGORIES = ['증류주', '리큐르', '베르무트', '음료·주스', '시럽·믹스', '기타 재료'] as const;
export type StockCategory = (typeof STOCK_CATEGORIES)[number];

export const STOCK_UNITS = ['ml', '개', '병', '팩', 'g'] as const;
export type StockUnit = (typeof STOCK_UNITS)[number];

export interface StockItem {
  id: string;
  name: string;
  category: StockCategory;
  unit: StockUnit;
  quantity: number; // 남은 양. 0이면 소진
  size: number; // 한 병 용량(ml, g). 적어 두면 남은 양을 병 그림으로 보여준다. 없으면 0
  minimum: number; // 부족 기준. 남은 양이 이 값 이하면 부족으로 표시한다. 없으면 0
  note: string;
  createdAt: string;
  updatedAt: string;
}

export interface GearItem {
  id: string;
  name: string;
  quantity: number; // 보유 수량
  location: string; // 보관 위치
  description: string;
  precautions: string; // 사용할 때 주의할 점
  photo: string; // 줄여서 넣은 사진(data URL). 없으면 빈 값
  lendable: boolean; // 부원에게 빌려줄 수 있는지
  createdAt: string;
  updatedAt: string;
}

export type StockInput = Omit<StockItem, 'id' | 'createdAt' | 'updatedAt'> & { id?: string };
export type GearInput = Omit<GearItem, 'id' | 'createdAt' | 'updatedAt'> & { id?: string };

// 화면은 이 인터페이스만 쓴다. 구현은 equipmentLocal.ts와 equipmentFirestore.ts에 있다.
export interface EquipmentStore {
  listStock(): Promise<StockItem[]>;
  saveStock(input: StockInput): Promise<StockItem>;
  removeStock(item: StockItem): Promise<void>;
  listGear(): Promise<GearItem[]>;
  saveGear(input: GearInput): Promise<GearItem>;
  removeGear(item: GearItem): Promise<void>;
}

// 사진은 문서 하나에 함께 저장하므로 크기를 제한한다 (data URL 글자 수 기준, 약 300KB 사진).
export const MAX_PHOTO_LENGTH = 400000;
const PHOTO_PATTERN = /^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$/;

export const formatAmount = (item: Pick<StockItem, 'quantity' | 'unit'>) => `${item.quantity.toLocaleString('ko-KR')}${item.unit}`;

type Measured = Pick<StockItem, 'quantity' | 'unit' | 'size'>;

// 남은 양을 병으로 나눠 본다: 지금 쓰는 병에 남은 비율(level, 0~1)과 따지 않은 새 병 수(spare).
// 한 병 용량을 적지 않았거나 개수로 세는 품목은 null.
// 남은 양이 딱 몇 병이면 그중 하나를 "가득 찬 지금 병"으로 본다.
export function bottlesOf(item: Measured): { level: number; spare: number } | null {
  if ((item.unit !== 'ml' && item.unit !== 'g') || item.size <= 0) return null;
  const full = Math.floor(item.quantity / item.size);
  const rest = item.quantity - full * item.size;
  if (rest > 0) return { level: rest / item.size, spare: full };
  return full > 0 ? { level: 1, spare: full - 1 } : { level: 0, spare: 0 };
}

// 목록에 보여줄 남은 양. 병으로 나눌 수 있으면 "8병 + 86%", 아니면 "1,100ml".
export function describeStock(item: Measured): string {
  const bottles = bottlesOf(item);
  if (!bottles || item.quantity === 0) return formatAmount(item);
  if (bottles.level === 1) return `${bottles.spare + 1}병`;
  const percent = `${Math.round(bottles.level * 100)}%`;
  return bottles.spare > 0 ? `${bottles.spare}병 + ${percent}` : percent;
}

export type StockLevel = 'ok' | 'low' | 'empty';
export function stockLevel(item: Pick<StockItem, 'quantity' | 'minimum'>): StockLevel {
  if (item.quantity === 0) return 'empty';
  return item.minimum > 0 && item.quantity <= item.minimum ? 'low' : 'ok';
}

const byName = <T extends { name: string }>(a: T, b: T) => a.name.localeCompare(b.name, 'ko');
export const sortStock = (rows: StockItem[]) => rows.sort(byName);
export const sortGear = (rows: GearItem[]) => rows.sort(byName);

// 입력을 다듬고 검증한다. 문제가 있으면 화면에 보여줄 문장으로 오류를 던진다.
// firestore.rules에도 같은 조건이 있으니 함께 고친다.
export function cleanStockInput(input: StockInput): Omit<StockItem, 'id' | 'createdAt' | 'updatedAt'> {
  const clean = { name: input.name.trim(), category: input.category, unit: input.unit, quantity: input.quantity, size: input.size, minimum: input.minimum, note: input.note.trim() };
  if (!clean.name || clean.name.length > 60) throw new Error('품목 이름을 60자 이내로 입력해 주세요.');
  if (!STOCK_CATEGORIES.includes(clean.category)) throw new Error('분류를 골라 주세요.');
  if (!STOCK_UNITS.includes(clean.unit)) throw new Error('단위를 골라 주세요.');
  if (!Number.isInteger(clean.quantity) || clean.quantity < 0 || clean.quantity > 1000000) throw new Error('남은 양은 0 이상의 숫자로 입력해 주세요.');
  if (!Number.isInteger(clean.size) || clean.size < 0 || clean.size > 100000) throw new Error('한 병 용량은 0 이상의 숫자로 입력해 주세요.');
  if (!Number.isInteger(clean.minimum) || clean.minimum < 0 || clean.minimum > 1000000) throw new Error('부족 기준은 0 이상의 숫자로 입력해 주세요.');
  if (clean.note.length > 200) throw new Error('메모는 200자 이내로 입력해 주세요.');
  return clean;
}

export function cleanGearInput(input: GearInput): Omit<GearItem, 'id' | 'createdAt' | 'updatedAt'> {
  const clean = {
    name: input.name.trim(),
    quantity: input.quantity,
    location: input.location.trim(),
    description: input.description.trim(),
    precautions: input.precautions.trim(),
    photo: input.photo,
    lendable: input.lendable,
  };
  if (!clean.name || clean.name.length > 60) throw new Error('비품 이름을 60자 이내로 입력해 주세요.');
  if (!Number.isInteger(clean.quantity) || clean.quantity < 1 || clean.quantity > 1000) throw new Error('보유 수량은 1~1000으로 입력해 주세요.');
  if (clean.location.length > 100) throw new Error('보관 위치는 100자 이내로 입력해 주세요.');
  if (clean.description.length > 1000 || clean.precautions.length > 1000) throw new Error('설명과 주의 사항은 각각 1000자 이내로 입력해 주세요.');
  if (clean.photo && (clean.photo.length > MAX_PHOTO_LENGTH || !PHOTO_PATTERN.test(clean.photo))) throw new Error('사진을 다시 골라 주세요.');
  return clean;
}
