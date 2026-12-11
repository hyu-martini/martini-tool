// 회의록 데이터 계층의 입구. 화면은 여기서만 가져다 쓴다.
import { logged } from './activity';
import { isFirebaseConfigured } from './firebaseConfig';
import { createFirestoreMeetingStore } from './meetingsFirestore';
import { createLocalMeetingStore } from './meetingsLocal';
import type { MeetingStore } from './meetingModel';

export * from './meetingModel';

const localStore = isFirebaseConfigured ? null : createLocalMeetingStore();

// 회의록 내용은 쓰는 동안 계속 자동 저장되므로 적지 않고, 만들기와 작성 완료, 삭제만 적는다.
export const meetingStore: MeetingStore = logged(localStore ?? createFirestoreMeetingStore(), {
  create: () => ({ area: '회의록', text: '회의록 새로 만들기' }),
  finalize: () => ({ area: '회의록', text: '회의록 작성 완료' }),
  reopen: () => ({ area: '회의록', text: '작성 완료한 회의록 다시 열기' }),
  remove: () => ({ area: '회의록', text: '회의록 삭제' }),
});

// 브라우저 저장소 모드에서만 있는 개발용 기능.
export const resetLocalMeetings = localStore ? () => localStore.reset() : null;
