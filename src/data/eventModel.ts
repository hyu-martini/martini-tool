// 행사의 자료형과 저장소 공통 규칙.
// 흐름: 운영진이 행사를 만들고 링크를 공유 → 부원이 로그인 없이 신청 → 운영진이 입금·출석을 확인.
// 서버가 없어서 정원은 신청을 막지 않는다. 신청 순서대로 정원까지가 참가 등록, 그 뒤는 대기다.

export const EVENT_TYPES = ['class', 'meeting', 'social', 'workshop', 'other'] as const;
export type EventType = (typeof EVENT_TYPES)[number];
export const TYPE_LABEL: Record<EventType, string> = {
  class: '칵테일 교육', meeting: '총회', social: '친목 모임', workshop: '워크숍', other: '기타',
};

// 저장하는 상태는 세 가지뿐이다. 모집 예정·마감·진행 완료는 시각으로 판정한다.
export type StoredStatus = 'draft' | 'open' | 'cancelled';
export type EventStatus = StoredStatus | 'scheduled' | 'closed' | 'completed';
export const STATUS_LABEL: Record<EventStatus, string> = {
  draft: '초안', scheduled: '모집 예정', open: '모집 중', closed: '모집 마감', completed: '진행 완료', cancelled: '취소',
};

// 로그인 없이도 읽을 수 있으므로 공개해도 되는 내용만 둔다. 시각은 모두 1970년부터의 밀리초다.
export interface ClubEvent {
  id: string;
  semester: string;
  title: string;
  type: EventType;
  description: string;
  location: string;
  startsAt: number;
  endsAt: number;
  opensAt: number; // 신청 시작
  closesAt: number; // 신청 마감
  cancelUntil: number; // 취소 마감. 이 시각까지 운영진에게 알리면 취소할 수 있다고 안내한다
  capacity: number;
  fee: string; // 참가비 안내 (예: "5,000원"). 비어 있으면 무료
  account: string; // 입금 계좌 안내
  status: StoredStatus;
  // 부원 화면의 행사 목록에서 숨길지. 숨겨도 링크로는 열고 신청할 수 있고, 신청한 부원에게는 목록에 보인다.
  hidden: boolean;
  createdAt: string;
  updatedAt: string;
}

// 목록에 보여줄 신청 인원을 더한 것.
export type EventSummary = ClubEvent & { applied: number; refunds: number }; // refunds: 환불을 기다리는 취소 수

export type EventFields = Omit<ClubEvent, 'id' | 'createdAt' | 'updatedAt'>;
export type EventInput = EventFields & { id?: string };

export type Attendance = 'unchecked' | 'present' | 'absent';
export const ATTENDANCE_LABEL: Record<Attendance, string> = { unchecked: '미확인', present: '출석', absent: '불참' };

export interface EventApplication {
  id: string; // 학번
  semester: string;
  eventId: string;
  name: string;
  studentId: string;
  paid: boolean; // 운영진이 참가비 입금을 확인했는지
  attendance: Attendance;
  createdAt: string;
}

export type ApplicantInput = Pick<EventApplication, 'name' | 'studentId'>;

// 부원이 신청 화면에서 직접 취소한 기록. 운영진이 환불할 사람을 알 수 있게 남긴다.
export interface EventCancellation {
  id: string; // 학번
  name: string;
  studentId: string;
  cancelledAt: string;
  // 환불. none: 입금 확인 전에 취소해 환불할 것이 없음, requested: 입금한 뒤 취소해 환불을 기다림, done: 운영진이 환불함
  refund: Refund;
  refundedAt: string; // 환불 완료로 적은 시각. 아니면 빈 값
}
export type Refund = 'none' | 'requested' | 'done';

// 화면은 이 인터페이스만 쓴다. 구현은 eventsLocal.ts와 eventsFirestore.ts에 있다.
export interface EventStore {
  // 누구나 (초안은 운영진만 읽을 수 있다)
  get(semester: string, id: string): Promise<ClubEvent | null>;
  apply(event: ClubEvent, input: ApplicantInput): Promise<void>;
  // 취소 마감 전까지 본인이 직접 취소. 입금이 확인된 신청이면 환불 신청으로 남는다 (refund: true).
  // paid는 화면이 아는 입금 여부로, 먼저 시도할 쪽을 고르는 데만 쓴다. 실제 판단은 서버가 한다.
  cancel(event: ClubEvent, input: ApplicantInput, paid?: boolean): Promise<{ refund: boolean }>;
  appliedCount(event: ClubEvent): Promise<number | null>; // 지금 신청한 인원. 신청 화면에 보여준다. 알 수 없으면 null
  // 로그인한 부원 (부원 화면의 행사 탭)
  listForMember(semester: string): Promise<ClubEvent[]>; // 초안을 뺀 그 학기의 행사. 숨긴 행사도 들어 있으니 화면에서 visibleToMember로 거른다
  myApplication(event: ClubEvent, studentId: string): Promise<EventApplication | null>; // 내 신청. 없으면 null
  myCancellation(event: ClubEvent, studentId: string): Promise<EventCancellation | null>; // 내 취소 기록 (환불 상태를 보여준다). 없으면 null
  // 운영진만
  list(semester: string): Promise<EventSummary[]>;
  save(input: EventInput): Promise<ClubEvent>;
  remove(event: ClubEvent): Promise<void>; // 신청도 함께 지운다
  listApplications(event: ClubEvent): Promise<EventApplication[]>; // 신청 순
  listCancellations(event: ClubEvent): Promise<EventCancellation[]>; // 최근 취소 순
  addApplicant(event: ClubEvent, input: ApplicantInput): Promise<void>; // 모집 기간과 상관없이 직접 추가
  setPaid(application: EventApplication, paid: boolean): Promise<void>;
  setAttendance(application: EventApplication, attendance: Attendance): Promise<void>;
  removeApplication(application: EventApplication): Promise<void>;
  setRefunded(event: ClubEvent, cancellation: EventCancellation, done: boolean): Promise<void>; // 환불 완료로 적거나 되돌린다
  pendingRefunds(): Promise<number>; // 환불을 기다리는 취소 수 (모든 행사)
}

export const APPLY_BLOCKED_MESSAGE = '신청하지 못했습니다. 이름과 학번이 부원 명부와 같은지, 이미 신청하지 않았는지 확인해 주세요. 환불을 기다리는 중이라면 환불이 끝난 뒤에 다시 신청할 수 있습니다. 계속 안 되면 운영진에게 문의해 주세요.';
export const CANCEL_BLOCKED_MESSAGE = '취소하지 못했습니다. 신청할 때 쓴 이름과 학번이 맞는지 확인해 주세요. 취소 마감이 지났다면 운영진에게 문의해 주세요.';
export const ALREADY_APPLIED_MESSAGE = '이미 신청한 부원입니다.';
export const NOT_MEMBER_MESSAGE = '이 학기 명부에서 이름과 학번을 확인할 수 없습니다.';

// 신청 화면의 개인정보 수집 동의 문구. 내용이 바뀌면 운영진이 직접 검토한다.
export const EVENT_CONSENT = {
  title: '개인정보 수집 · 이용에 동의합니다',
  items: [
    '수집 항목: 이름, 학번',
    '이용 목적: 부원 확인, 행사 참가 신청과 출석 관리',
    '보관 기간: 해당 학기 활동 종료 후 정리합니다',
    '동의하지 않으면 온라인으로 신청할 수 없습니다',
  ],
};

export function eventStatus(event: Pick<ClubEvent, 'status' | 'opensAt' | 'closesAt' | 'endsAt'>, now = Date.now()): EventStatus {
  if (event.status !== 'open') return event.status;
  if (event.endsAt <= now) return 'completed';
  if (event.closesAt <= now) return 'closed';
  return event.opensAt > now ? 'scheduled' : 'open';
}

// 부원 화면의 행사 목록에 보일지. 숨긴 행사는 이미 신청한 부원에게만 보인다.
export function visibleToMember(event: Pick<ClubEvent, 'hidden'>, applied: boolean): boolean {
  return !event.hidden || applied;
}

// 부원이 직접 취소할 수 있는 때인지. 초안과 취소된 행사는 대상이 아니다.
export function canCancel(event: Pick<ClubEvent, 'status' | 'cancelUntil'>, now = Date.now()): boolean {
  return event.status === 'open' && now < event.cancelUntil;
}

// 신청 순서에서의 자리. 정원 안이면 참가 등록, 넘으면 대기 순번(1부터)이다.
export function seatOf(index: number, capacity: number): { registered: boolean; waitingNumber: number } {
  return { registered: index < capacity, waitingNumber: Math.max(0, index - capacity + 1) };
}

export function formatWhen(at: number): string {
  return new Date(at).toLocaleString('ko-KR', { month: 'long', day: 'numeric', weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false });
}

export function sortByOldest(rows: EventApplication[]): EventApplication[] {
  return rows.sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
}

// 입력을 다듬고 검증한다. 문제가 있으면 화면에 보여줄 문장으로 오류를 던진다.
// firestore.rules에도 같은 조건이 있으니 함께 고친다.
export function cleanEventInput(input: EventInput): EventFields {
  const clean: EventFields = {
    semester: input.semester,
    title: input.title.trim(),
    type: input.type,
    description: input.description.trim(),
    location: input.location.trim(),
    startsAt: input.startsAt,
    endsAt: input.endsAt,
    opensAt: input.opensAt,
    closesAt: input.closesAt,
    cancelUntil: input.cancelUntil,
    capacity: input.capacity,
    fee: input.fee.trim(),
    account: input.account.trim(),
    status: input.status,
    hidden: input.hidden === true,
  };
  if (!/^\d{4}-[12]$/.test(clean.semester)) throw new Error('학기를 확인해 주세요.');
  if (!clean.title) throw new Error('행사 이름을 입력해 주세요.');
  if (!EVENT_TYPES.includes(clean.type)) throw new Error('행사 유형을 확인해 주세요.');
  if (![clean.startsAt, clean.endsAt, clean.opensAt, clean.closesAt, clean.cancelUntil].every(Number.isInteger)) throw new Error('날짜와 시간을 모두 입력해 주세요.');
  if (clean.startsAt >= clean.endsAt) throw new Error('종료 시간은 시작 시간보다 뒤여야 합니다.');
  if (clean.opensAt >= clean.closesAt) throw new Error('신청 마감은 신청 시작보다 뒤여야 합니다.');
  if (clean.closesAt > clean.startsAt) throw new Error('신청 마감은 행사 시작보다 늦을 수 없습니다.');
  if (clean.cancelUntil > clean.startsAt) throw new Error('취소 마감은 행사 시작보다 늦을 수 없습니다.');
  if (clean.cancelUntil <= clean.opensAt) throw new Error('취소 마감은 신청 시작보다 뒤여야 합니다.');
  if (!Number.isInteger(clean.capacity) || clean.capacity < 1 || clean.capacity > 500) throw new Error('정원은 1~500명으로 입력해 주세요.');
  if (!['draft', 'open', 'cancelled'].includes(clean.status)) throw new Error('상태를 확인해 주세요.');
  return clean;
}

export function cleanApplicantInput(input: ApplicantInput): ApplicantInput {
  const clean = { name: input.name.trim(), studentId: input.studentId.trim() };
  if (!clean.name) throw new Error('이름을 입력해 주세요.');
  if (!/^\d{8,10}$/.test(clean.studentId)) throw new Error('학번은 숫자 8~10자리로 입력해 주세요.');
  return clean;
}
