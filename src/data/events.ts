// 행사 데이터 계층의 입구. 화면은 여기서만 가져다 쓴다.
import { isFirebaseConfigured } from './firebaseConfig';
import { createFirestoreEventStore } from './eventsFirestore';
import { createLocalEventStore } from './eventsLocal';
import { memberStore } from './members';
import type { EventStore } from './eventModel';

export * from './eventModel';

const localStore = isFirebaseConfigured ? null : createLocalEventStore(memberStore);

export const eventStore: EventStore = localStore ?? createFirestoreEventStore();

// 브라우저 저장소 모드에서만 있는 개발용 기능.
export const resetLocalEvents = localStore ? () => localStore.reset() : null;

export const eventLink = (event: { semester: string; id: string }) => `${location.origin}/event/${event.semester}/${event.id}`;
