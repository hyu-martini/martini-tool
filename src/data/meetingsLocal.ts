// 브라우저 저장소 구현. Firebase 설정값이 없을 때만 쓰는 개발용이다.
import { currentSemester } from './memberModel';
import { cleanMeetingFields, cleanStudentIds, newMeetingFields, sortMeetings, type Meeting, type MeetingStore } from './meetingModel';

const KEY = 'martini-tool:meetings';
const STAFF_KEY = 'martini-tool:meeting-staff';
// 화면 확인용 가상 운영진. membersLocal.ts의 가상 명부에 있는 사람이다.
const SEED_STAFF = ['2023000001', '2023000002', '2025000005', '2026000008'];
const DAY = 24 * 3600000;

// 화면 확인용 가상 회의록.
function seed(): Meeting[] {
  const at = new Date().toISOString();
  const heldAt = new Date(Date.now() - 7 * DAY).setHours(0, 0, 0, 0);
  return [{
    id: 'seed-meeting-note', semester: currentSemester(), title: '운영진 정기 회의', heldAt,
    body: '참석: 회장, 부회장, 교육부, 홍보부\n\n1. 종강총회 준비\n- 장소는 학생회관 대강당으로 확정\n- 참가 신청은 다음 주 월요일에 연다\n\n2. 다음 학기 모집\n- 홍보물 초안은 홍보부가 준비',
    attendees: ['2023000001', '2023000002', '2026000008'],
    createdAt: at, updatedAt: at,
  }];
}

function persist(rows: Meeting[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(rows));
  } catch {
    // 저장소를 쓸 수 없는 환경에서는 새로고침 전까지만 유지된다.
  }
}

function load(): Meeting[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return (JSON.parse(raw) as Meeting[]).map((m) => ({ ...m, attendees: m.attendees ?? [] }));
  } catch {
    // 저장소를 읽을 수 없으면 가상 데이터로 시작한다.
  }
  const rows = seed();
  persist(rows);
  return rows;
}

export function createLocalMeetingStore(): MeetingStore & { reset(): Promise<void> } {
  let rows = load();
  const commit = (next: Meeting[]) => { rows = next; persist(rows); };
  // 학기별 운영진 명단. 저장한 적이 없는 학기는 가상 운영진으로 시작한다.
  const readStaff = (): Record<string, string[]> => {
    try { return JSON.parse(localStorage.getItem(STAFF_KEY) ?? '{}') as Record<string, string[]>; } catch { return {}; }
  };
  return {
    async list(semester) {
      return sortMeetings(rows.filter((m) => m.semester === semester));
    },
    async get(semester, id) {
      return rows.find((m) => m.semester === semester && m.id === id) ?? null;
    },
    async create(semester) {
      const now = new Date().toISOString();
      const meeting: Meeting = { id: crypto.randomUUID(), semester, ...newMeetingFields(), createdAt: now, updatedAt: now };
      commit([...rows, meeting]);
      return meeting;
    },
    async save(meeting, fields) {
      const clean = cleanMeetingFields(fields);
      if (!rows.some((m) => m.id === meeting.id)) throw new Error('회의록을 찾을 수 없습니다.');
      commit(rows.map((m) => (m.id === meeting.id ? { ...m, ...clean, updatedAt: new Date().toISOString() } : m)));
    },
    async remove(meeting) {
      commit(rows.filter((m) => m.id !== meeting.id));
    },
    async staff(semester) {
      return readStaff()[semester] ?? SEED_STAFF;
    },
    async saveStaff(semester, studentIds) {
      try { localStorage.setItem(STAFF_KEY, JSON.stringify({ ...readStaff(), [semester]: cleanStudentIds(studentIds) })); } catch { /* 저장소를 못 쓰면 유지되지 않는다 */ }
    },
    async reset() {
      commit(seed());
      try { localStorage.removeItem(STAFF_KEY); } catch { /* 지울 것이 없다 */ }
    },
  };
}
