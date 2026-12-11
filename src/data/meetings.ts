// 회의록 데이터 계층의 입구. 화면은 여기서만 가져다 쓴다.
import { isFirebaseConfigured } from './firebaseConfig';
import { createFirestoreMeetingStore } from './meetingsFirestore';
import { createLocalMeetingStore } from './meetingsLocal';
import type { MeetingStore } from './meetingModel';

export * from './meetingModel';

const localStore = isFirebaseConfigured ? null : createLocalMeetingStore();

export const meetingStore: MeetingStore = localStore ?? createFirestoreMeetingStore();

// 브라우저 저장소 모드에서만 있는 개발용 기능.
export const resetLocalMeetings = localStore ? () => localStore.reset() : null;
