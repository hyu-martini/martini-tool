// 부원 명부 데이터 계층의 입구. 화면은 여기서만 가져다 쓴다.
// Firebase 설정값(.env.local)이 있으면 Firestore에, 없으면 브라우저 저장소에 저장한다.
import { isFirebaseConfigured } from './firebaseConfig';
import { createFirestoreStore } from './membersFirestore';
import { createLocalStore } from './membersLocal';
import type { MemberStore } from './memberModel';

export * from './memberModel';

const localStore = isFirebaseConfigured ? null : createLocalStore();

export const memberStore: MemberStore = localStore ?? createFirestoreStore();

// 브라우저 저장소 모드에서만 있는 개발용 기능.
export const resetLocalMembers = localStore ? () => localStore.reset() : null;
