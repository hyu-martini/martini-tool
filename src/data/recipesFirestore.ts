// Firestore 구현.
//   recipes/{id}                 레시피 (운영진만 읽고 쓰기)
//   eventPrep/{학기}_{행사}       그 행사의 준비 계획: 만들 레시피, 인원, 시연 잔 수 (운영진만 읽고 쓰기)
import { collection, deleteDoc, doc, getDoc, getDocs, setDoc, type DocumentData } from 'firebase/firestore';
import { getDb } from './firebase';
import { cleanPlan, cleanRecipeInput, EMPTY_PLAN, sortRecipes, type Recipe, type RecipeStore } from './recipeModel';

const recipesRef = () => collection(getDb(), 'recipes');
const planRef = (semester: string, eventId: string) => doc(getDb(), 'eventPrep', `${semester}_${eventId}`);

function toRecipe(id: string, data: DocumentData): Recipe {
  return {
    id,
    name: data.name ?? '',
    ingredients: Array.isArray(data.ingredients)
      ? data.ingredients.map((i: DocumentData) => ({ stockId: String(i.stockId ?? ''), name: String(i.name ?? ''), amount: Number(i.amount ?? 0) }))
      : [],
    note: data.note ?? '',
    createdAt: data.createdAt ?? '',
    updatedAt: data.updatedAt ?? '',
  };
}

export function createFirestoreRecipeStore(): RecipeStore {
  return {
    async list() {
      const snap = await getDocs(recipesRef());
      return sortRecipes(snap.docs.map((d) => toRecipe(d.id, d.data())));
    },
    async save(input) {
      const fields = cleanRecipeInput(input);
      const now = new Date().toISOString();
      const target = input.id ? doc(recipesRef(), input.id) : doc(recipesRef());
      const old = input.id ? (await getDoc(target)).data() : undefined;
      if (input.id && !old) throw new Error('이미 삭제된 레시피입니다. 목록을 새로 불러와 주세요.');
      const data = { ...fields, createdAt: old?.createdAt ?? now, updatedAt: now };
      await setDoc(target, data);
      return toRecipe(target.id, data);
    },
    async remove(recipe) {
      await deleteDoc(doc(recipesRef(), recipe.id));
    },
    async getPlan(semester, eventId) {
      const data = (await getDoc(planRef(semester, eventId))).data();
      if (!data) return EMPTY_PLAN;
      return cleanPlan({
        recipeIds: Array.isArray(data.recipeIds) ? data.recipeIds.map(String) : [],
        people: typeof data.people === 'number' ? data.people : null,
        demo: typeof data.demo === 'number' ? data.demo : EMPTY_PLAN.demo,
      });
    },
    async savePlan(semester, eventId, plan) {
      await setDoc(planRef(semester, eventId), { ...cleanPlan(plan), updatedAt: new Date().toISOString() });
    },
  };
}
