// 회의록의 자료형과 저장소 공통 규칙.
// 회의 하나에 회의록 하나를 둔다. 운영진만 읽고 쓰며, 쓰는 동안 화면이 알아서 저장한다.
// 출석은 운영진 권한에서 직책을 받은 계정(회장, 부회장, 운영진)을 놓고 회의별로 기록한다. 관리자 계정은 명단에 넣지 않는다.

export interface Meeting {
  id: string;
  semester: string;
  title: string; // 회의 이름. 비어 있으면 화면에서 "제목 없는 회의"로 보여준다
  heldAt: number; // 회의 날짜 (그날 0시, 1970년부터의 밀리초)
  body: string; // 회의록 본문
  attendees: string[]; // 출석한 운영진 계정의 id. 명단에 있는데 여기 없으면 불참이다. 예전 회의록에는 학번이 들어 있다
  lockedAt: string; // 작성 완료한 시각. 비어 있으면 아직 쓰는 중이다. 완료한 회의록은 고칠 수 없다
  createdAt: string;
  updatedAt: string;
}

export type MeetingFields = Pick<Meeting, 'title' | 'heldAt' | 'body' | 'attendees'>;

// 출석 칸에 나오는 운영진 한 사람.
export interface MeetingPerson {
  id: string; // 운영진 계정의 id
  name: string; // 운영진 권한에서 정한 이름. 없으면 이메일
}

// 화면은 이 인터페이스만 쓴다. 구현은 meetingsLocal.ts와 meetingsFirestore.ts에 있다.
export interface MeetingStore {
  list(semester: string): Promise<Meeting[]>; // 최근 회의부터
  get(semester: string, id: string): Promise<Meeting | null>;
  create(semester: string): Promise<Meeting>; // 오늘 날짜의 빈 회의록
  save(meeting: Pick<Meeting, 'semester' | 'id'>, fields: MeetingFields): Promise<void>;
  // 작성 완료: 마지막 내용을 저장하고 잠근다. 그 뒤로는 save가 실패한다.
  finalize(meeting: Pick<Meeting, 'semester' | 'id'>, fields: MeetingFields): Promise<string>; // 완료 시각
  // 작성 완료를 풀어 다시 쓸 수 있게 한다. 회장과 관리자 계정만 할 수 있다.
  reopen(meeting: Pick<Meeting, 'semester' | 'id'>): Promise<void>;
  remove(meeting: Pick<Meeting, 'semester' | 'id'>): Promise<void>;
  // 운영진 명단: 운영진 권한에서 직책을 받은 계정. 관리자 계정은 빠진다. 모든 회의록의 출석 칸이 이 명단을 쓴다.
  staff(): Promise<MeetingPerson[]>;
}

export const TITLE_MAX = 80;
export const BODY_MAX = 50000;
export const STAFF_MAX = 100;

export function meetingTitle(meeting: Pick<Meeting, 'title'>): string {
  return meeting.title.trim() || '제목 없는 회의';
}

export function formatMeetingDate(at: number): string {
  return new Date(at).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', weekday: 'short' });
}

// 새 회의록의 기본값. 예: 12월 11일에 만들면 "12월 11일 회의"
export function newMeetingFields(now = new Date()): MeetingFields {
  return { title: `${now.getMonth() + 1}월 ${now.getDate()}일 회의`, heldAt: new Date(now).setHours(0, 0, 0, 0), body: '', attendees: [] };
}

// 운영진 계정 목록에서 출석 명단을 만든다. 회장, 부회장, 운영진 순서이고 같은 직책 안에서는 이름 순서다.
const TITLE_ORDER = ['회장', '부회장'];
export function toMeetingStaff(accounts: { uid: string; level: string; title: string; name: string; email: string }[]): MeetingPerson[] {
  const order = (title: string) => { const at = TITLE_ORDER.indexOf(title); return at < 0 ? TITLE_ORDER.length : at; };
  return accounts
    .filter((a) => a.level === 'staff')
    .map((a) => ({ id: a.uid, name: a.name || a.email || '이름 없음', title: a.title }))
    .sort((a, b) => order(a.title) - order(b.title) || a.name.localeCompare(b.name, 'ko'))
    .map(({ id, name }) => ({ id, name }));
}

export function sortMeetings(rows: Meeting[]): Meeting[] {
  return rows.sort((a, b) => b.heldAt - a.heldAt || b.createdAt.localeCompare(a.createdAt));
}

// 출석 기록에서 겹치는 것을 빼고 정렬한다. 계정 id와, 예전 회의록의 학번을 함께 받는다.
export function cleanAttendees(ids: string[]): string[] {
  const clean = [...new Set(ids)].sort();
  if (clean.length > STAFF_MAX) throw new Error(`출석은 ${STAFF_MAX}명까지 기록할 수 있습니다.`);
  if (!clean.every((id) => /^[\w-]{1,128}$/.test(id))) throw new Error('출석 기록을 확인해 주세요.');
  return clean;
}

// 입력을 다듬고 검증한다. firestore.rules에도 같은 조건이 있으니 함께 고친다.
// 쓰는 도중에도 저장하므로 제목이 비어 있어도 받는다.
export function cleanMeetingFields(fields: MeetingFields): MeetingFields {
  const clean = { title: fields.title.trim(), heldAt: fields.heldAt, body: fields.body, attendees: cleanAttendees(fields.attendees) };
  if (clean.title.length > TITLE_MAX) throw new Error(`회의 이름은 ${TITLE_MAX}자까지 입력할 수 있습니다.`);
  if (!Number.isInteger(clean.heldAt)) throw new Error('회의 날짜를 확인해 주세요.');
  if (clean.body.length > BODY_MAX) throw new Error(`회의록은 ${BODY_MAX.toLocaleString('ko-KR')}자까지 쓸 수 있습니다.`);
  return clean;
}
