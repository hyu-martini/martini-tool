// 운영진 권한 데이터 계층의 입구. 화면은 여기서만 가져다 쓴다.
import { logged } from './activity';
import { isFirebaseConfigured } from './firebaseConfig';
import { createFirestoreStaffStore } from './staffFirestore';
import { createLocalStaffStore } from './staffLocal';
import { displayName, type StaffStore } from './staffModel';

export * from './staffModel';
export { LOCAL_UID } from './staffLocal';

const localStore = isFirebaseConfigured ? null : createLocalStaffStore();

export const staffStore: StaffStore = logged(localStore ?? createFirestoreStaffStore(), {
  save: ([account, title, name]) => ({ area: '운영진 권한', text: `${displayName(account)}: 직책 ${title || '없음'}${name ? `, 이름 ${name}` : ''}` }),
  dismiss: ([account]) => ({ area: '운영진 권한', text: `${displayName(account)}: 승인 대기에서 삭제` }),
});

// 브라우저 저장소 모드에서만 있는 개발용 기능.
export const resetLocalStaff = localStore ? () => localStore.reset() : null;
