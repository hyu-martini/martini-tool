// 브라우저 저장소 구현. Firebase 설정값이 없을 때만 쓰는 개발용이다.
import { cleanPlan, cleanRecipeInput, EMPTY_PLAN, sortRecipes, type PrepPlan, type Recipe, type RecipeStore } from './recipeModel';

const KEY = 'martini-tool:recipes';

interface State {
  recipes: Recipe[];
  plans: Record<string, PrepPlan>;
}

// 화면 확인용 가상 레시피. 재료는 equipmentLocal.ts의 가상 재고 품목이다.
function seed(): State {
  const at = new Date().toISOString();
  const recipe = (id: string, name: string, ingredients: [string, string, number][], note = ''): Recipe =>
    ({ id, name, note, createdAt: at, updatedAt: at, ingredients: ingredients.map(([stockId, label, amount]) => ({ stockId, name: label, amount })) });
  return {
    recipes: [
      recipe('seed-r1', '진 토닉', [['seed-1', '보기 진', 45], ['seed-7', '토닉워터', 120]], '하이볼 잔, 라임 조각'),
      recipe('seed-r2', '화이트 레이디', [['seed-1', '보기 진', 45], ['seed-3', '보기 트리플 섹', 15], ['seed-6', '레몬 주스', 15]], '칵테일 잔, 셰이크'),
      recipe('seed-r3', '보드카 사워', [['seed-2', '보기 보드카', 45], ['seed-6', '레몬 주스', 30], ['seed-8', '심플시럽', 15]]),
    ],
    plans: { 'seed-class': { recipeIds: ['seed-r2', 'seed-r3'], people: null, demo: 1 } },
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

export function createLocalRecipeStore(): RecipeStore & { reset(): Promise<void> } {
  let state = load();
  const commit = (next: State) => { state = next; persist(state); };

  return {
    async list() {
      return sortRecipes([...state.recipes]);
    },
    async save(input) {
      const fields = cleanRecipeInput(input);
      const now = new Date().toISOString();
      const old = state.recipes.find((r) => r.id === input.id);
      if (input.id && !old) throw new Error('이미 삭제된 레시피입니다. 목록을 새로 불러와 주세요.');
      const saved: Recipe = { ...fields, id: old?.id ?? crypto.randomUUID(), createdAt: old?.createdAt ?? now, updatedAt: now };
      commit({ ...state, recipes: old ? state.recipes.map((r) => (r.id === old.id ? saved : r)) : [...state.recipes, saved] });
      return saved;
    },
    async remove(recipe) {
      commit({ ...state, recipes: state.recipes.filter((r) => r.id !== recipe.id) });
    },
    // 가상 자료에서는 행사 번호가 학기와 상관없이 하나뿐이라 행사 번호만으로 찾는다.
    async getPlan(_semester, eventId) {
      return state.plans[eventId] ?? EMPTY_PLAN;
    },
    async savePlan(_semester, eventId, plan) {
      commit({ ...state, plans: { ...state.plans, [eventId]: cleanPlan(plan) } });
    },
    async reset() {
      commit(seed());
    },
  };
}
