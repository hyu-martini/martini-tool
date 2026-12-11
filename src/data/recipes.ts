// 레시피와 교육 준비 데이터 계층의 입구. 화면은 여기서만 가져다 쓴다.
import { equipmentStore } from './equipment';
import { isFirebaseConfigured } from './firebaseConfig';
import { createFirestoreRecipeStore } from './recipesFirestore';
import { createLocalRecipeStore } from './recipesLocal';
import type { RecipeStore } from './recipeModel';

export * from './recipeModel';

const localStore = isFirebaseConfigured ? null : createLocalRecipeStore(equipmentStore);

export const recipeStore: RecipeStore = localStore ?? createFirestoreRecipeStore();

// 브라우저 저장소 모드에서만 있는 개발용 기능.
export const resetLocalRecipes = localStore ? () => localStore.reset() : null;
