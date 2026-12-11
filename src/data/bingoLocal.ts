// 브라우저 저장소 구현. Firebase 설정값이 없을 때만 쓰는 개발용이다.
import { currentSemester } from './memberModel';
import {
  ALREADY_DONE_MESSAGE, cleanBingoInput, cleanRecordInput, fixedRecordId, sortRecords,
  type Bingo, type BingoAssignment, type BingoRecord, type BingoStore,
} from './bingoModel';

const KEY = 'martini-tool:bingos';

interface State {
  bingos: Bingo[];
  records: (BingoRecord & { bingoId: string })[];
  assignments: (BingoAssignment & { bingoId: string })[];
}

// 화면 확인용 가상 이벤트. 조원은 membersLocal.ts의 가상 부원이다.
function seed(): State {
  const at = new Date().toISOString();
  const titles: [string, number, string?][] = [
    ['인스타 팔로우', 10, '조원 전원 참여'], ['볼링 치기', 40], ['영화 보기', 40], ['서로 팔로우', 10, '조원 전원 참여'],
    ['운영진과 사진', 20], ['인생네컷', 20], ['정기교육 참여', 30], ['호수공원 한 잔', 30, '술이 아니어도 가능'],
    ['카페 가기', 10], ['단골 바 방문', 40], ['동방에서 한 잔', 30], ['밥 먹기', 10],
    ['술집 가기', 20], ['단체 사진', 20], ['노래방 가기', 10], ['다른 지역 놀러가기', 60],
  ];
  const bingo: Bingo = {
    id: 'seed-bingo', semester: currentSemester(), title: '친해지길 바라', description: '조원들과 미션을 함께하고 빙고를 완성해요.', status: 'open', size: 4,
    cells: titles.map(([title, points, detail], i) => ({ id: `c${i}`, title, points, detail: detail ?? '' })),
    allBonus: 5, lineBonus: 30,
    extras: [
      { id: 'x-meal', title: '밥 먹기', points: 10, repeat: true },
      { id: 'x-bar', title: '술집 가기', points: 20, repeat: true },
      { id: 'x-class', title: '이벤트 클래스 참여', points: 50, repeat: false },
    ],
    teams: [{ id: 't1', name: '1조' }, { id: 't2', name: '2조' }, { id: 't3', name: '3조' }],
    createdAt: at, updatedAt: at,
  };
  const day = (ago: number) => new Date(Date.now() - ago * 86400000).toISOString();
  const cell = (teamId: string, index: number, ago: number, all = false): State['records'][number] => ({
    bingoId: bingo.id, id: fixedRecordId(teamId, `c${index}`), teamId, kind: 'cell', itemId: `c${index}`, all, doneAt: day(ago), note: '', by: '관리자', createdAt: day(ago),
  });
  return {
    bingos: [bingo],
    records: [
      cell('t1', 0, 9, true), cell('t1', 1, 7), cell('t1', 2, 6), cell('t1', 3, 5, true), cell('t1', 5, 3), cell('t1', 10, 2),
      cell('t2', 0, 8, true), cell('t2', 4, 6), cell('t2', 8, 4), cell('t2', 12, 1),
      cell('t3', 6, 2),
      { bingoId: bingo.id, id: 'r-meal-1', teamId: 't1', kind: 'repeat', itemId: 'x-meal', all: false, doneAt: day(4), note: '학식', by: '관리자', createdAt: day(4) },
      { bingoId: bingo.id, id: fixedRecordId('t2', 'x-class'), teamId: 't2', kind: 'once', itemId: 'x-class', all: false, doneAt: day(3), note: '', by: '관리자', createdAt: day(3) },
    ],
    assignments: [
      { bingoId: bingo.id, studentId: '2024000003', name: '박서연', teamId: 't1' },
      { bingoId: bingo.id, studentId: '2024000004', name: '최민준', teamId: 't1' },
      { bingoId: bingo.id, studentId: '2025000005', name: '정유나', teamId: 't2' },
      { bingoId: bingo.id, studentId: '2025000006', name: '강지호', teamId: 't3' },
    ],
  };
}

function persist(state: State) {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* 저장소를 쓸 수 없으면 새로고침 전까지만 유지된다 */ }
}

function load(): State {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as State;
  } catch { /* 읽을 수 없으면 가상 데이터로 시작한다 */ }
  const state = seed();
  persist(state);
  return state;
}

export function createLocalBingoStore(): BingoStore & { reset(): Promise<void> } {
  let state = load();
  const commit = (next: State) => { state = next; persist(state); };
  const strip = <T extends { bingoId: string }>({ bingoId: _, ...rest }: T) => rest;

  return {
    async list() {
      return [...state.bingos].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },
    async listForMember(semester) {
      return state.bingos.filter((b) => b.semester === semester && b.status !== 'draft');
    },
    async get(id) {
      return state.bingos.find((b) => b.id === id) ?? null;
    },
    async save(input) {
      const clean = cleanBingoInput(input);
      const now = new Date().toISOString();
      const old = state.bingos.find((b) => b.id === input.id);
      if (input.id && !old) throw new Error('이벤트를 찾을 수 없습니다. 목록을 새로 불러와 주세요.');
      const next: Bingo = old ? { ...old, ...clean, updatedAt: now } : { id: crypto.randomUUID(), ...clean, createdAt: now, updatedAt: now };
      commit({ ...state, bingos: old ? state.bingos.map((b) => (b.id === next.id ? next : b)) : [...state.bingos, next] });
      return next;
    },
    async remove(bingo) {
      commit({
        bingos: state.bingos.filter((b) => b.id !== bingo.id),
        records: state.records.filter((r) => r.bingoId !== bingo.id),
        assignments: state.assignments.filter((a) => a.bingoId !== bingo.id),
      });
    },
    async records(bingoId) {
      return sortRecords(state.records.filter((r) => r.bingoId === bingoId).map(strip));
    },
    async saveRecord(bingo, input, by) {
      const clean = cleanRecordInput(bingo, input);
      const old = state.records.find((r) => r.bingoId === bingo.id && r.id === clean.id);
      if (!input.id && old) throw new Error(ALREADY_DONE_MESSAGE);
      if (input.id && !old) throw new Error('기록을 찾을 수 없습니다. 새로 불러와 주세요.');
      const next = { ...clean, bingoId: bingo.id, by: old?.by ?? by, createdAt: old?.createdAt ?? new Date().toISOString() };
      commit({ ...state, records: old ? state.records.map((r) => (r === old ? next : r)) : [...state.records, next] });
    },
    async removeRecord(bingo, record) {
      commit({ ...state, records: state.records.filter((r) => !(r.bingoId === bingo.id && r.id === record.id)) });
    },
    async assignments(bingoId) {
      return state.assignments.filter((a) => a.bingoId === bingoId).map(strip);
    },
    async saveAssignments(bingo, next) {
      commit({ ...state, assignments: [...state.assignments.filter((a) => a.bingoId !== bingo.id), ...next.map((a) => ({ ...a, bingoId: bingo.id }))] });
    },
    async myTeam(bingoId, studentId) {
      return state.assignments.find((a) => a.bingoId === bingoId && a.studentId === studentId)?.teamId ?? null;
    },
    async reset() {
      commit(seed());
    },
  };
}
