// 부원 명부 데이터 계층의 입구. 화면은 여기서만 가져다 쓴다.
// Firebase 설정값(.env.local)이 있으면 Firestore에, 없으면 브라우저 저장소에 저장한다.
import { logged } from './activity';
import { isFirebaseConfigured } from './firebaseConfig';
import { createFirestoreStore } from './membersFirestore';
import { createLocalStore } from './membersLocal';
import type { MemberStore } from './memberModel';

export * from './memberModel';

const localStore = isFirebaseConfigured ? null : createLocalStore();

// 활동 기록을 남기지 않는 원래 저장소. 다른 저장소가 안에서 명부를 고칠 때 쓴다 (그쪽이 자기 이름으로 기록한다).
export const memberStoreBase: MemberStore = localStore ?? createFirestoreStore();
export const memberStore: MemberStore = logged(memberStoreBase, {
  save: ([input], member) => ({ area: '명부', text: `${member.name}(${member.studentId}) 부원 ${input.id ? '수정' : '추가'}` }),
  remove: ([member]) => ({ area: '명부', text: `${member.name}(${member.studentId}) 부원 삭제` }),
});

// 브라우저 저장소 모드에서만 있는 개발용 기능.
export const resetLocalMembers = localStore ? () => localStore.reset() : null;
