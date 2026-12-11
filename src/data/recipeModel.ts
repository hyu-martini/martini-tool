// 칵테일 레시피와 교육 준비 계산.
//   레시피: 한 잔에 들어가는 재료와 양. 재료는 재고 품목 중에서 고른다.
//   준비 계획: 한 행사에서 만들 레시피와 인원. 여기서 재료별 필요량과 부족한 양을 계산한다.
// 실습은 한 사람이 한 잔씩 만든다. 필요량 = 한 잔 분량 × (인원 + 시연 잔 수) × (1 + 여유분).
import { describeStock, type StockItem, type StockUnit } from './equipmentModel';

export interface Ingredient {
  stockId: string; // 재고 품목 번호
  name: string; // 고를 때의 품목 이름. 품목이 지워져도 무엇이었는지 보여주려고 함께 적어 둔다
  amount: number; // 한 잔에 들어가는 양 (그 품목의 단위)
}

export interface Recipe {
  id: string;
  name: string;
  ingredients: Ingredient[];
  note: string; // 가니시, 잔, 만드는 법처럼 계산에 들어가지 않는 것
  createdAt: string;
  updatedAt: string;
}

export type RecipeInput = Pick<Recipe, 'name' | 'ingredients' | 'note'> & { id?: string };

// 한 행사의 준비 계획.
export interface PrepPlan {
  recipeIds: string[];
  people: number | null; // 실습 인원. null이면 그 행사의 참가 등록 인원을 쓴다
  demo: number; // 앞에서 보여주는 시연 잔 수
  used: Usage[]; // 교육 뒤에 재고에서 뺀 양. 아직 빼지 않았으면 비어 있다
  usedAt: string; // 재고에서 뺀 시각. 아직 빼지 않았으면 빈 값
}

// 재고에서 빼는(뺀) 재료 한 줄.
export interface Usage {
  stockId: string;
  name: string;
  amount: number;
}

export const EMPTY_PLAN: PrepPlan = { recipeIds: [], people: null, demo: 1, used: [], usedAt: '' };

// 흘리거나 다시 만드는 분량으로 더 잡는 비율.
export const SPARE = 0.1;
export const MAX_INGREDIENTS = 20;
export const MAX_PLAN_RECIPES = 10;

// 화면은 이 인터페이스만 쓴다. 구현은 recipesLocal.ts와 recipesFirestore.ts에 있다.
export interface RecipeStore {
  list(): Promise<Recipe[]>;
  save(input: RecipeInput): Promise<Recipe>;
  remove(recipe: Recipe): Promise<void>;
  getPlan(semester: string, eventId: string): Promise<PrepPlan>;
  savePlan(semester: string, eventId: string, plan: PrepPlan): Promise<void>;
  // 교육에 쓴 양을 재고에서 빼고, 무엇을 얼마나 뺐는지 계획에 적어 둔다. 재고보다 많이 빼려 하면 있는 만큼만 뺀다.
  // 실제로 뺀 내용이 담긴 계획을 돌려준다. 한 행사에서 한 번만 할 수 있다.
  applyUsage(semester: string, eventId: string, plan: PrepPlan, usage: Usage[]): Promise<PrepPlan>;
  // 뺐던 양을 재고에 되돌리고 기록을 지운다.
  undoUsage(semester: string, eventId: string, plan: PrepPlan): Promise<PrepPlan>;
}

export const ALREADY_USED_MESSAGE = '이미 재고에 반영한 행사입니다. 화면을 새로 불러와 주세요.';

export const sortRecipes = (rows: Recipe[]) => rows.sort((a, b) => a.name.localeCompare(b.name, 'ko'));

// 입력을 다듬고 검증한다. 문제가 있으면 화면에 보여줄 문장으로 오류를 던진다.
// firestore.rules에도 같은 조건이 있으니 함께 고친다.
export function cleanRecipeInput(input: RecipeInput): Pick<Recipe, 'name' | 'ingredients' | 'note'> {
  const clean = {
    name: input.name.trim(),
    ingredients: input.ingredients.map((i) => ({ stockId: i.stockId, name: i.name.trim(), amount: i.amount })),
    note: input.note.trim(),
  };
  if (!clean.name || clean.name.length > 60) throw new Error('칵테일 이름을 60자 이내로 입력해 주세요.');
  if (clean.ingredients.length === 0) throw new Error('재료를 하나 이상 넣어 주세요.');
  if (clean.ingredients.length > MAX_INGREDIENTS) throw new Error(`재료는 ${MAX_INGREDIENTS}개까지 넣을 수 있습니다.`);
  for (const i of clean.ingredients) {
    if (!i.stockId || !Number.isFinite(i.amount) || i.amount <= 0 || i.amount > 100000) throw new Error(`${i.name || '재료'}의 한 잔 분량을 입력해 주세요.`);
  }
  if (new Set(clean.ingredients.map((i) => i.stockId)).size !== clean.ingredients.length) throw new Error('같은 재료가 두 번 들어 있습니다.');
  if (clean.note.length > 1000) throw new Error('메모는 1000자 이내로 입력해 주세요.');
  return clean;
}

export function cleanPlan(plan: PrepPlan): PrepPlan {
  const people = plan.people === null ? null : Math.max(0, Math.min(500, Math.round(plan.people)));
  return {
    recipeIds: [...new Set(plan.recipeIds)].slice(0, MAX_PLAN_RECIPES),
    people,
    demo: Math.max(0, Math.min(20, Math.round(plan.demo))),
    used: cleanUsage(plan.used ?? []),
    usedAt: plan.usedAt ?? '',
  };
}

// 0보다 큰 양만 남기고 정수로 맞춘다.
export const cleanUsage = (usage: Usage[]): Usage[] => usage
  .map((u) => ({ stockId: u.stockId, name: u.name, amount: Math.round(u.amount) }))
  .filter((u) => u.stockId && u.amount > 0)
  .slice(0, 60);

// 교육에 쓴 양의 어림값: 한 잔 분량 × 잔 수. 살 때 더 잡는 여유분은 넣지 않는다.
// 재고에 남은 양보다 많이 쓸 수는 없으므로 남은 양까지만 잡는다. 재고에서 지워진 품목은 뺀다.
export function estimateUsage(recipes: Recipe[], stock: StockItem[], cups: number): (Usage & { unit: StockUnit; have: number })[] {
  const perCup = new Map<string, number>();
  for (const recipe of recipes) for (const i of recipe.ingredients) perCup.set(i.stockId, (perCup.get(i.stockId) ?? 0) + i.amount);
  return [...perCup]
    .map(([stockId, amount]) => ({ item: stock.find((s) => s.id === stockId), amount: Math.ceil(amount * cups) }))
    .filter((row): row is { item: StockItem; amount: number } => Boolean(row.item))
    .map(({ item, amount }) => ({ stockId: item.id, name: item.name, unit: item.unit, have: item.quantity, amount: Math.min(amount, item.quantity) }))
    .sort((a, b) => a.name.localeCompare(b.name, 'ko'));
}

// 재료 하나의 계산 결과.
export interface Need {
  stockId: string;
  name: string;
  unit: StockUnit | '';
  need: number; // 필요한 양 (여유분 포함)
  have: number; // 지금 재고에 남은 양
  short: number; // 모자란 양. 충분하면 0
  bottles: number; // 모자란 양을 채우려면 사야 하는 병 수. 병 용량을 모르면 0
  missing: boolean; // 재고에서 지워진 품목인지
  recipes: string[]; // 이 재료를 쓰는 레시피 이름
}

// 고른 레시피들을 cups잔씩 만들 때 재료별로 얼마나 필요하고 모자란지 계산한다. 같은 재료는 합친다.
// 모자란 것이 먼저, 그 안에서는 이름순이다.
export function computeNeeds(recipes: Recipe[], stock: StockItem[], cups: number): Need[] {
  const perCup = new Map<string, { name: string; amount: number; recipes: string[] }>();
  for (const recipe of recipes) {
    for (const i of recipe.ingredients) {
      const row = perCup.get(i.stockId) ?? { name: i.name, amount: 0, recipes: [] };
      row.amount += i.amount;
      row.recipes.push(recipe.name);
      perCup.set(i.stockId, row);
    }
  }
  const needs = [...perCup].map(([stockId, row]): Need => {
    const item = stock.find((s) => s.id === stockId);
    const need = Math.ceil(row.amount * cups * (1 + SPARE));
    const have = item?.quantity ?? 0;
    const short = Math.max(0, need - have);
    return {
      stockId,
      name: item?.name ?? row.name,
      unit: item?.unit ?? '',
      need,
      have,
      short,
      bottles: item && item.size > 0 && short > 0 ? Math.ceil(short / item.size) : 0,
      missing: !item,
      recipes: row.recipes,
    };
  });
  return needs.sort((a, b) => Number(b.short > 0) - Number(a.short > 0) || a.name.localeCompare(b.name, 'ko'));
}

export const amountText = (value: number, unit: string) => `${value.toLocaleString('ko-KR')}${unit}`;

// 단체방에 붙여 넣을 장볼 목록. 모자란 재료만 적는다.
export function shoppingText(title: string, cups: number, needs: Need[]): string {
  const short = needs.filter((n) => n.short > 0);
  if (short.length === 0) return `${title} 준비: 재고로 충분합니다. (${cups}잔 기준)`;
  return [
    `${title} 장볼 목록 (${cups}잔 기준)`,
    ...short.map((n) => `- ${n.name} ${amountText(n.short, n.unit)}${n.bottles ? ` (${n.bottles}병)` : ''}`),
  ].join('\n');
}

// 재고에 남은 양을 사람이 읽는 말로. 병 용량을 아는 품목은 병 수도 함께 보여준다.
export const haveText = (item: StockItem | undefined, need: Need) => (item && item.size > 0 ? `${amountText(need.have, need.unit)} (${describeStock(item)})` : amountText(need.have, need.unit));
