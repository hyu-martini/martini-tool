// 운영진 권한 데이터 계층의 입구. 화면은 여기서만 가져다 쓴다.
import { isFirebaseConfigured } from './firebaseConfig';
import { createFirestoreStaffStore } from './staffFirestore';
import { createLocalStaffStore } from './staffLocal';
import type { StaffStore } from './staffModel';

export * from './staffModel';
export { LOCAL_UID } from './staffLocal';

const localStore = isFirebaseConfigured ? null : createLocalStaffStore();

export const staffStore: StaffStore = localStore ?? createFirestoreStaffStore();

// 브라우저 저장소 모드에서만 있는 개발용 기능.
export const resetLocalStaff = localStore ? () => localStore.reset() : null;
