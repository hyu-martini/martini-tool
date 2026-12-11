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
  borrowed: number; // 지금 대여 중인 수량. 대여·반납할 때만 바뀐다
  createdAt: string;
  updatedAt: string;
}

export type StockInput = Omit<StockItem, 'id' | 'createdAt' | 'updatedAt'> & { id?: string };
export type GearInput = Omit<GearItem, 'id' | 'borrowed' | 'createdAt' | 'updatedAt'> & { id?: string };

// 대여 기록 한 건. 반납해도 지우지 않고 남겨서 누가 언제 썼는지 볼 수 있게 한다.
export interface GearLoan {
  id: string;
  gearId: string;
  gearName: string; // 빌릴 때의 비품 이름
  quantity: number;
  studentId: string;
  name: string;
  semester: string;
  note: string; // 용도 등
  dueDate: string; // 반납 예정일 "2026-12-18". 정하지 않았으면 빈 값
  status: 'borrowed' | 'returned';
  lentBy: 'member' | 'staff'; // 부원이 직접 빌렸는지, 운영진이 대신 적었는지
  returnedBy: '' | 'member' | 'staff';
  borrowedAt: string;
  returnedAt: string;
}

export interface Borrower {
  studentId: string;
  name: string;
  semester: string;
}

export interface BorrowInput {
  gear: GearItem;
  borrower: Borrower;
  quantity: number;
  note: string;
  dueDate: string;
  by: 'member' | 'staff';
}

type Stop = () => void;
type OnError = (error: unknown) => void;

// 화면은 이 인터페이스만 쓴다. 구현은 equipmentLocal.ts와 equipmentFirestore.ts에 있다.
export interface EquipmentStore {
  listStock(): Promise<StockItem[]>;
  saveStock(input: StockInput): Promise<StockItem>;
  removeStock(item: StockItem): Promise<void>;
  listGear(): Promise<GearItem[]>;
  saveGear(input: GearInput): Promise<GearItem>;
  removeGear(item: GearItem): Promise<void>; // 대여 중이면 지울 수 없다

  // 대여. watch로 시작하는 것은 바뀔 때마다 다시 알려 주고, 돌려준 함수를 부르면 멈춘다.
  watchGear(onData: (rows: GearItem[]) => void, onError: OnError): Stop; // 부원도 볼 수 있다
  watchLoans(onData: (rows: GearLoan[]) => void, onError: OnError): Stop; // 운영진: 전체 기록, 최근 순
  watchMyLoans(studentId: string, onData: (rows: GearLoan[]) => void, onError: OnError): Stop; // 부원: 내 기록
  borrow(input: BorrowInput): Promise<void>;
  returnLoan(loan: GearLoan, by: 'member' | 'staff'): Promise<void>;
  removeLoan(loan: GearLoan): Promise<void>; // 운영진: 반납이 끝난 기록 지우기
}

export const NOT_AVAILABLE_MESSAGE = '대여할 수 있는 수량이 부족합니다. 목록을 확인해 주세요.';
export const NOT_LENDABLE_MESSAGE = '지금은 대여할 수 없는 비품입니다.';
export const LOAN_BLOCKED_MESSAGE = '처리하지 못했습니다. 다시 로그인한 뒤 시도해 주세요. 계속 안 되면 운영진에게 문의해 주세요.';
export const IN_USE_MESSAGE = '대여 중인 비품은 삭제할 수 없습니다. 반납 처리를 먼저 해 주세요.';

export const availableOf = (gear: Pick<GearItem, 'quantity' | 'borrowed'>) => Math.max(0, gear.quantity - gear.borrowed);

// 기기 날짜 기준의 "2026-12-18".
export function dayString(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

// 반납 예정일이 지났는데 아직 돌려놓지 않았는지.
export const isOverdue = (loan: Pick<GearLoan, 'status' | 'dueDate'>, today = dayString()) => loan.status === 'borrowed' && loan.dueDate !== '' && loan.dueDate < today;

export const formatDay = (day: string) => (day ? new Date(`${day}T00:00:00`).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', weekday: 'short' }) : '');
// 목록 한 줄에 넣는 짧은 날짜 ("12월 12일"). 시각까지는 눌러서 여는 창에서 보여준다.
export const formatShortDay = (iso: string) => (iso ? new Date(iso.length === 10 ? `${iso}T00:00:00` : iso).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric' }) : '');
export const formatMoment = (iso: string) => (iso ? new Date(iso).toLocaleString('ko-KR', { month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }) : '');

// 대여 중인 것이 먼저, 그 안에서는 최근 것이 먼저.
export const sortLoans = (rows: GearLoan[]) => rows.sort((a, b) => Number(a.status === 'returned') - Number(b.status === 'returned') || b.borrowedAt.localeCompare(a.borrowedAt));

// firestore.rules에도 같은 조건이 있으니 함께 고친다.
export function cleanBorrowInput(input: BorrowInput) {
  const clean = { quantity: input.quantity, note: input.note.trim(), dueDate: input.dueDate };
  if (!Number.isInteger(clean.quantity) || clean.quantity < 1) throw new Error('수량을 1 이상으로 입력해 주세요.');
  if (clean.note.length > 200) throw new Error('메모는 200자 이내로 입력해 주세요.');
  if (clean.dueDate && (!/^\d{4}-\d{2}-\d{2}$/.test(clean.dueDate) || clean.dueDate < dayString())) throw new Error('반납 예정일은 오늘 이후로 골라 주세요.');
  return clean;
}

// 사진은 문서 하나에 함께 저장하므로 크기를 제한한다 (data URL 글자 수 기준, 약 300KB 사진).
// 이 값은 저장할 수 있는 한도이고(firestore.rules와 같다), 예전에 올린 큰 사진도 받아들인다.
export const MAX_PHOTO_LENGTH = 400000;
// 새로 고르는 사진은 이 크기 안으로 줄인다 (약 90KB). 비품 탭을 열 때 모든 사진을 함께 받으므로 작게 둔다.
// 화면에서 가장 크게 보일 때가 가로 480px이라 긴 변 800px이면 충분하다.
export const PHOTO_TARGET_LENGTH = 120000;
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

export function cleanGearInput(input: GearInput): Omit<GearItem, 'id' | 'borrowed' | 'createdAt' | 'updatedAt'> {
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
