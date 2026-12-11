// 회의록의 자료형과 저장소 공통 규칙.
// 회의 하나에 회의록 하나를 둔다. 운영진만 읽고 쓰며, 쓰는 동안 화면이 알아서 저장한다.

export interface Meeting {
  id: string;
  semester: string;
  title: string; // 회의 이름. 비어 있으면 화면에서 "제목 없는 회의"로 보여준다
  heldAt: number; // 회의 날짜 (그날 0시, 1970년부터의 밀리초)
  body: string; // 회의록 본문
  createdAt: string;
  updatedAt: string;
}

export type MeetingFields = Pick<Meeting, 'title' | 'heldAt' | 'body'>;

// 화면은 이 인터페이스만 쓴다. 구현은 meetingsLocal.ts와 meetingsFirestore.ts에 있다.
export interface MeetingStore {
  list(semester: string): Promise<Meeting[]>; // 최근 회의부터
  get(semester: string, id: string): Promise<Meeting | null>;
  create(semester: string): Promise<Meeting>; // 오늘 날짜의 빈 회의록
  save(meeting: Pick<Meeting, 'semester' | 'id'>, fields: MeetingFields): Promise<void>;
  remove(meeting: Pick<Meeting, 'semester' | 'id'>): Promise<void>;
}

export const TITLE_MAX = 80;
export const BODY_MAX = 50000;

export function meetingTitle(meeting: Pick<Meeting, 'title'>): string {
  return meeting.title.trim() || '제목 없는 회의';
}

export function formatMeetingDate(at: number): string {
  return new Date(at).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', weekday: 'short' });
}

// 새 회의록의 기본값. 예: 12월 11일에 만들면 "12월 11일 회의"
export function newMeetingFields(now = new Date()): MeetingFields {
  return { title: `${now.getMonth() + 1}월 ${now.getDate()}일 회의`, heldAt: new Date(now).setHours(0, 0, 0, 0), body: '' };
}

export function sortMeetings(rows: Meeting[]): Meeting[] {
  return rows.sort((a, b) => b.heldAt - a.heldAt || b.createdAt.localeCompare(a.createdAt));
}

// 입력을 다듬고 검증한다. firestore.rules에도 같은 조건이 있으니 함께 고친다.
// 쓰는 도중에도 저장하므로 제목이 비어 있어도 받는다.
export function cleanMeetingFields(fields: MeetingFields): MeetingFields {
  const clean = { title: fields.title.trim(), heldAt: fields.heldAt, body: fields.body };
  if (clean.title.length > TITLE_MAX) throw new Error(`회의 이름은 ${TITLE_MAX}자까지 입력할 수 있습니다.`);
  if (!Number.isInteger(clean.heldAt)) throw new Error('회의 날짜를 확인해 주세요.');
  if (clean.body.length > BODY_MAX) throw new Error(`회의록은 ${BODY_MAX.toLocaleString('ko-KR')}자까지 쓸 수 있습니다.`);
  return clean;
}
