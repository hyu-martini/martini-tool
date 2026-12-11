// 가입 신청 데이터 계층의 입구. 화면은 여기서만 가져다 쓴다.
import { isFirebaseConfigured } from './firebaseConfig';
import { createFirestoreJoinStore } from './joinFirestore';
import { createLocalJoinStore } from './joinLocal';
import { memberStore } from './members';
import { publicLink } from './site';
import type { JoinStore } from './joinModel';

export * from './joinModel';

const localStore = isFirebaseConfigured ? null : createLocalJoinStore(memberStore);

export const joinStore: JoinStore = localStore ?? createFirestoreJoinStore();

// 브라우저 저장소 모드에서만 있는 개발용 기능.
export const resetLocalJoin = localStore ? () => localStore.reset() : null;

// 신청이 접수·처리되어 건수가 바뀌었음을 알리는 창 이벤트 이름. 하단 탭의 빨간 점이 듣는다.
export const JOIN_CHANGED = 'martini:join-changed';

export const joinLink = (semester: string) => publicLink(`/join/${semester}`);
