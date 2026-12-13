// 행사 데이터 계층의 입구. 화면은 여기서만 가져다 쓴다.
import { logged } from './activity';
import { isFirebaseConfigured } from './firebaseConfig';
import { createFirestoreEventStore } from './eventsFirestore';
import { createLocalEventStore } from './eventsLocal';
import { memberStoreBase } from './members';
import { publicLink } from './site';
import type { EventStore } from './eventModel';

export * from './eventModel';

const localStore = isFirebaseConfigured ? null : createLocalEventStore(memberStoreBase);

// 부원이 직접 하는 신청·취소는 여기에 적지 않는다 (신청 목록과 취소 기록에 따로 남는다).
export const eventStore: EventStore = logged(localStore ?? createFirestoreEventStore(), {
  save: ([input], event) => ({ area: '행사', text: `${event.title} 행사 ${input.id ? '수정' : '만들기'}` }),
  remove: ([event]) => ({ area: '행사', text: `${event.title} 행사 삭제` }),
  addApplicant: ([event, input]) => ({ area: '행사', text: `${event.title}: ${input.name} 참가자 추가` }),
  setPaid: ([application, paid]) => ({ area: '행사', text: `${application.name} 참가비 입금 ${paid ? '확인' : '확인 취소'}` }),
  setAttendance: ([application, attendance]) => ({ area: '행사', text: `${application.name} ${attendance === 'present' ? '출석 확인' : attendance === 'absent' ? '불참으로 표시' : '출석 확인 취소'}` }),
  removeApplication: ([application]) => ({ area: '행사', text: `${application.name} 행사 신청 삭제` }),
  setRefunded: ([event, cancellation, done]) => ({ area: '행사', text: `${event.title}: ${cancellation.name} 환불 ${done ? '완료' : '대기로 되돌림'}` }),
});

// 브라우저 저장소 모드에서만 있는 개발용 기능.
export const resetLocalEvents = localStore ? () => localStore.reset() : null;

export const eventLink = (event: { semester: string; id: string }) => publicLink(`/event/${event.semester}/${event.id}`);
