// Firestore 구현.
//   recipes/{id}                 레시피 (운영진만 읽고 쓰기)
//   eventPrep/{학기}_{행사}       그 행사의 준비 계획: 만들 레시피, 인원, 시연 잔 수 (운영진만 읽고 쓰기)
import { collection, deleteDoc, doc, getDoc, getDocs, runTransaction, setDoc, type DocumentData } from 'firebase/firestore';
import { getDb } from './firebase';
import { ALREADY_USED_MESSAGE, cleanPlan, cleanRecipeInput, cleanUsage, EMPTY_PLAN, sortRecipes, type PrepPlan, type Recipe, type RecipeStore, type Usage } from './recipeModel';

const recipesRef = () => collection(getDb(), 'recipes');
const planRef = (semester: string, eventId: string) => doc(getDb(), 'eventPrep', `${semester}_${eventId}`);

const stockRef = (id: string) => doc(getDb(), 'stock', id);

function toPlan(data: DocumentData | undefined): PrepPlan {
  if (!data) return EMPTY_PLAN;
  return cleanPlan({
    recipeIds: Array.isArray(data.recipeIds) ? data.recipeIds.map(String) : [],
    people: typeof data.people === 'number' ? data.people : null,
    demo: typeof data.demo === 'number' ? data.demo : EMPTY_PLAN.demo,
    used: Array.isArray(data.used) ? data.used.map((u: DocumentData) => ({ stockId: String(u.stockId ?? ''), name: String(u.name ?? ''), amount: Number(u.amount ?? 0) })) : [],
    usedAt: typeof data.usedAt === 'string' ? data.usedAt : '',
  });
}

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
      return toPlan((await getDoc(planRef(semester, eventId))).data());
    },
    async savePlan(semester, eventId, plan) {
      await setDoc(planRef(semester, eventId), { ...cleanPlan(plan), updatedAt: new Date().toISOString() });
    },

    // 재고와 계획을 한 묶음으로 고친다. 그 사이 다른 사람이 재고를 고쳤어도 최신 값에서 뺀다.
    async applyUsage(semester, eventId, plan, usage) {
      const wanted = cleanUsage(usage);
      const now = new Date().toISOString();
      return runTransaction(getDb(), async (tx) => {
        if (toPlan((await tx.get(planRef(semester, eventId))).data()).usedAt) throw new Error(ALREADY_USED_MESSAGE);
        const snaps = await Promise.all(wanted.map((u) => tx.get(stockRef(u.stockId))));
        const used: Usage[] = [];
        snaps.forEach((snap, i) => {
          const data = snap.data();
          if (!data) return; // 그 사이 지워진 품목
          const taken = Math.min(wanted[i].amount, data.quantity ?? 0);
          if (taken <= 0) return;
          // 예전에 옮겨 온 품목은 용량·부족 기준 칸이 없을 수 있어 함께 채운다 (규칙이 요구한다).
          tx.update(snap.ref, { quantity: data.quantity - taken, size: data.size ?? 0, minimum: data.minimum ?? 0, updatedAt: now });
          used.push({ ...wanted[i], amount: taken });
        });
        const next = cleanPlan({ ...plan, used, usedAt: now });
        tx.set(planRef(semester, eventId), { ...next, updatedAt: now });
        return next;
      });
    },

    async undoUsage(semester, eventId, plan) {
      const now = new Date().toISOString();
      return runTransaction(getDb(), async (tx) => {
        const current = toPlan((await tx.get(planRef(semester, eventId))).data());
        const snaps = await Promise.all(current.used.map((u) => tx.get(stockRef(u.stockId))));
        snaps.forEach((snap, i) => {
          const data = snap.data();
          if (!data) return; // 그 사이 지워진 품목은 되돌릴 곳이 없다
          tx.update(snap.ref, { quantity: Math.min(1000000, (data.quantity ?? 0) + current.used[i].amount), size: data.size ?? 0, minimum: data.minimum ?? 0, updatedAt: now });
        });
        const next = cleanPlan({ ...plan, used: [], usedAt: '' });
        tx.set(planRef(semester, eventId), { ...next, updatedAt: now });
        return next;
      });
    },
  };
}
