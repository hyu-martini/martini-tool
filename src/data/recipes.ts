// 레시피와 교육 준비 데이터 계층의 입구. 화면은 여기서만 가져다 쓴다.
import { logged } from './activity';
import { equipmentStoreBase } from './equipment';
import { isFirebaseConfigured } from './firebaseConfig';
import { createFirestoreRecipeStore } from './recipesFirestore';
import { createLocalRecipeStore } from './recipesLocal';
import type { RecipeStore } from './recipeModel';

export * from './recipeModel';

const localStore = isFirebaseConfigured ? null : createLocalRecipeStore(equipmentStoreBase);

// 교육 준비에서 고른 칵테일과 인원(savePlan)은 자주 바뀌어서 적지 않는다.
export const recipeStore: RecipeStore = logged(localStore ?? createFirestoreRecipeStore(), {
  save: ([input], recipe) => ({ area: '레시피', text: `${recipe.name} 레시피 ${input.id ? '수정' : '추가'}` }),
  remove: ([recipe]) => ({ area: '레시피', text: `${recipe.name} 레시피 삭제` }),
  applyUsage: ([, , , usage]) => ({ area: '재고', text: `교육에 쓴 재료 ${usage.length}가지를 재고에서 뺌` }),
  undoUsage: () => ({ area: '재고', text: '교육에 쓴 재료의 재고 반영을 되돌림' }),
});

// 브라우저 저장소 모드에서만 있는 개발용 기능.
export const resetLocalRecipes = localStore ? () => localStore.reset() : null;
