// 가입 신청 데이터 계층의 입구. 화면은 여기서만 가져다 쓴다.
import { logged } from './activity';
import { isFirebaseConfigured } from './firebaseConfig';
import { createFirestoreJoinStore } from './joinFirestore';
import { createLocalJoinStore } from './joinLocal';
import { memberStoreBase } from './members';
import { publicLink } from './site';
import type { JoinStore } from './joinModel';

export * from './joinModel';

const localStore = isFirebaseConfigured ? null : createLocalJoinStore(memberStoreBase);

export const joinStore: JoinStore = logged(localStore ?? createFirestoreJoinStore(), {
  saveForm: () => ({ area: '가입 신청', text: '가입 신청 설정 변경' }),
  setPaid: ([application, paid]) => ({ area: '가입 신청', text: `${application.name}(${application.studentId}) 회비 입금 ${paid ? '확인' : '확인 취소'}` }),
  accept: ([application]) => ({ area: '가입 신청', text: `${application.name}(${application.studentId}) 가입 수락` }),
  reject: ([application]) => ({ area: '가입 신청', text: `${application.name}(${application.studentId}) 가입 신청 삭제` }),
});

// 브라우저 저장소 모드에서만 있는 개발용 기능.
export const resetLocalJoin = localStore ? () => localStore.reset() : null;

// 신청이 접수·처리되어 건수가 바뀌었음을 알리는 창 이벤트 이름. 하단 탭의 빨간 점이 듣는다.
export const JOIN_CHANGED = 'martini:join-changed';

export const joinLink = (semester: string) => publicLink(`/join/${semester}`);
