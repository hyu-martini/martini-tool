// 브라우저 저장소 구현. Firebase 설정값이 없을 때만 쓰는 개발용이다.
import { currentSemester } from './memberModel';
import { cleanMeetingFields, newMeetingFields, sortMeetings, toMeetingStaff, type Meeting, type MeetingStore } from './meetingModel';
import { staffStore } from './staff';

const KEY = 'martini-tool:meetings';
const DAY = 24 * 3600000;

// 화면 확인용 가상 회의록.
function seed(): Meeting[] {
  const at = new Date().toISOString();
  const heldAt = new Date(Date.now() - 7 * DAY).setHours(0, 0, 0, 0);
  return [{
    id: 'seed-meeting-note', semester: currentSemester(), title: '운영진 정기 회의', heldAt,
    body: '참석: 회장, 부회장, 교육부, 홍보부\n\n1. 종강총회 준비\n- 장소는 학생회관 대강당으로 확정\n- 참가 신청은 다음 주 월요일에 연다\n\n2. 다음 학기 모집\n- 홍보물 초안은 홍보부가 준비',
    // staffLocal.ts의 가상 계정: 회장과 부회장
    attendees: ['local-5', 'local-2'],
    lockedAt: '', createdAt: at, updatedAt: at,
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
    if (raw) return (JSON.parse(raw) as Meeting[]).map((m) => ({ ...m, attendees: m.attendees ?? [], lockedAt: m.lockedAt ?? '' }));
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
  return {
    async list(semester) {
      return sortMeetings(rows.filter((m) => m.semester === semester));
    },
    async get(semester, id) {
      return rows.find((m) => m.semester === semester && m.id === id) ?? null;
    },
    async create(semester) {
      const now = new Date().toISOString();
      const meeting: Meeting = { id: crypto.randomUUID(), semester, ...newMeetingFields(), lockedAt: '', createdAt: now, updatedAt: now };
      commit([...rows, meeting]);
      return meeting;
    },
    async save(meeting, fields) {
      const clean = cleanMeetingFields(fields);
      const found = rows.find((m) => m.id === meeting.id);
      if (!found) throw new Error('회의록을 찾을 수 없습니다.');
      if (found.lockedAt) throw new Error('작성 완료한 회의록은 고칠 수 없습니다.');
      commit(rows.map((m) => (m.id === meeting.id ? { ...m, ...clean, updatedAt: new Date().toISOString() } : m)));
    },
    async finalize(meeting, fields) {
      const clean = cleanMeetingFields(fields);
      const found = rows.find((m) => m.id === meeting.id);
      if (!found) throw new Error('회의록을 찾을 수 없습니다.');
      if (found.lockedAt) throw new Error('이미 작성 완료한 회의록입니다.');
      const now = new Date().toISOString();
      commit(rows.map((m) => (m.id === meeting.id ? { ...m, ...clean, lockedAt: now, updatedAt: now } : m)));
      return now;
    },
    async reopen(meeting) {
      if (!rows.some((m) => m.id === meeting.id)) throw new Error('회의록을 찾을 수 없습니다.');
      commit(rows.map((m) => (m.id === meeting.id ? { ...m, lockedAt: '', updatedAt: new Date().toISOString() } : m)));
    },
    async remove(meeting) {
      commit(rows.filter((m) => m.id !== meeting.id));
    },
    async staff() {
      return toMeetingStaff(await staffStore.list());
    },
    async reset() {
      commit(seed());
    },
  };
}
