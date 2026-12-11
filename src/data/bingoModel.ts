// 빙고 이벤트의 자료형과 점수 계산.
// 조마다 같은 빙고판을 채우는 이벤트다. 칸을 채우면 칸 점수를, 한 줄을 완성하면 줄 점수를 받고,
// 판 밖에 여러 번 또는 한 번 인정하는 추가 미션을 둘 수 있다. 판의 크기·칸·점수·조는 이벤트마다 정한다.
// 인정 여부는 운영진이 판단해 기록한다. 점수는 저장하지 않고 기록에서 그때그때 계산한다.

export type BingoStatus = 'draft' | 'open' | 'closed';
export const BINGO_STATUS_LABEL: Record<BingoStatus, string> = { draft: '준비 중', open: '진행 중', closed: '종료' };
export const BINGO_SIZES = [3, 4, 5] as const;

export interface BingoCell {
  id: string; // 판이 바뀌어도 기록이 따라가도록 칸마다 고정된 번호
  title: string;
  points: number;
  detail: string; // 짧은 조건 안내 (예: "조원 전원 참여"). 없으면 빈 값
}

export interface BingoExtra {
  id: string;
  title: string;
  points: number;
  repeat: boolean; // true: 기록할 때마다 점수, false: 조마다 한 번만
}

export interface BingoTeam {
  id: string;
  name: string;
}

export interface Bingo {
  id: string;
  semester: string; // 조원을 고르는 명부의 학기. 그 학기 부원에게 보인다
  title: string;
  description: string;
  status: BingoStatus; // 준비 중에는 부원에게 보이지 않는다
  size: number; // 한 변의 칸 수
  cells: BingoCell[]; // 왼쪽 위부터 가로로, size × size개
  allBonus: number; // 조원 전원이 참여한 칸마다 더하는 점수. 0이면 쓰지 않는다
  lineBonus: number; // 완성한 줄(가로·세로·대각선)마다 더하는 점수. 0이면 쓰지 않는다
  extras: BingoExtra[];
  teams: BingoTeam[];
  createdAt: string;
  updatedAt: string;
}

export type BingoInput = Omit<Bingo, 'id' | 'createdAt' | 'updatedAt'> & { id?: string };

// 기록의 종류. cell: 빙고 칸, once: 한 번만 인정하는 추가 미션, repeat: 여러 번 인정하는 추가 미션.
export type BingoRecordKind = 'cell' | 'once' | 'repeat';

export interface BingoRecord {
  id: string; // 칸과 한 번짜리 미션은 "조_항목"이라 같은 것을 두 번 기록할 수 없다
  teamId: string;
  kind: BingoRecordKind;
  itemId: string; // 칸이나 추가 미션의 번호
  all: boolean; // 조원 전원 참여 (칸에서만 쓴다)
  doneAt: string; // 수행한 때 (ISO)
  note: string;
  by: string; // 기록한 운영진
  createdAt: string;
}

export type BingoRecordInput = Pick<BingoRecord, 'teamId' | 'kind' | 'itemId' | 'all' | 'doneAt' | 'note'> & { id?: string };

// 조원 배정. 문서 ID는 학번이다. 부원은 자기 것만 읽어서 자기 조를 안다.
export interface BingoAssignment {
  studentId: string;
  name: string;
  teamId: string;
}

// 화면은 이 인터페이스만 쓴다. 구현은 bingoLocal.ts와 bingoFirestore.ts에 있다.
export interface BingoStore {
  list(): Promise<Bingo[]>; // 운영진: 모든 이벤트, 최근 것부터
  listForMember(semester: string): Promise<Bingo[]>; // 부원: 그 학기의 진행 중·종료된 이벤트
  get(id: string): Promise<Bingo | null>;
  save(input: BingoInput): Promise<Bingo>; // 회장·부회장
  remove(bingo: Bingo): Promise<void>; // 기록과 조원 배정도 함께 지운다
  records(bingoId: string): Promise<BingoRecord[]>; // 최근 수행한 것부터
  saveRecord(bingo: Bingo, input: BingoRecordInput, by: string): Promise<void>; // 운영진
  removeRecord(bingo: Bingo, record: BingoRecord): Promise<void>;
  assignments(bingoId: string): Promise<BingoAssignment[]>; // 운영진
  saveAssignments(bingo: Bingo, next: BingoAssignment[]): Promise<void>; // 회장·부회장. 통째로 바꾼다
  myTeam(bingoId: string, studentId: string): Promise<string | null>; // 부원: 내 조. 배정되지 않았으면 null
}

export const MAX_TEAMS = 20;
export const MAX_EXTRAS = 20;
export const NOTE_MAX = 300;

const newId = () => Math.random().toString(36).slice(2, 10);

// 판 크기를 바꾼다. 있던 칸은 순서대로 남기고 모자라면 빈 칸을 채운다. 넘치는 칸은 잘린다.
export function resizeCells(cells: BingoCell[], size: number): BingoCell[] {
  return Array.from({ length: size * size }, (_, i) => cells[i] ?? { id: newId(), title: '', points: 10, detail: '' });
}

export const emptyBingo = (semester: string): BingoInput => ({
  semester, title: '', description: '', status: 'draft', size: 4, cells: resizeCells([], 4), allBonus: 5, lineBonus: 30, extras: [],
  teams: [1, 2, 3].map((n) => ({ id: newId(), name: `${n}조` })),
});
export const newExtra = (): BingoExtra => ({ id: newId(), title: '', points: 10, repeat: true });
export const newTeam = (name: string): BingoTeam => ({ id: newId(), name });

// 칸과 한 번짜리 미션의 기록 번호. 같은 조가 같은 항목을 두 번 기록하지 못하게 한다.
export const fixedRecordId = (teamId: string, itemId: string) => `${teamId}_${itemId}`;

// 줄: 가로 size개, 세로 size개, 대각선 2개. 칸 번호가 아니라 자리(0부터)로 적는다.
export function bingoLines(size: number): number[][] {
  const range = Array.from({ length: size }, (_, i) => i);
  return [
    ...range.map((row) => range.map((col) => row * size + col)),
    ...range.map((col) => range.map((row) => row * size + col)),
    range.map((i) => i * size + i),
    range.map((i) => i * size + (size - 1 - i)),
  ];
}

export interface BingoScore {
  cellPoints: number; // 채운 칸의 점수
  allPoints: number; // 전원 참여 보너스
  linePoints: number; // 완성한 줄 보너스
  extraPoints: number; // 추가 미션
  total: number;
  doneCells: number;
  lines: number; // 완성한 줄 수
  done: Map<string, BingoRecord>; // 칸 번호 → 그 칸의 기록
}

// 한 조의 점수. 판에서 사라진 칸이나 미션의 기록은 세지 않는다.
export function scoreOf(bingo: Bingo, records: BingoRecord[], teamId: string): BingoScore {
  const mine = records.filter((r) => r.teamId === teamId);
  const done = new Map<string, BingoRecord>();
  let cellPoints = 0, allPoints = 0, extraPoints = 0;
  for (const cell of bingo.cells) {
    const record = mine.find((r) => r.kind === 'cell' && r.itemId === cell.id);
    if (!record) continue;
    done.set(cell.id, record);
    cellPoints += cell.points;
    if (record.all) allPoints += bingo.allBonus;
  }
  for (const extra of bingo.extras) {
    const count = mine.filter((r) => r.kind !== 'cell' && r.itemId === extra.id).length;
    extraPoints += extra.points * (extra.repeat ? count : Math.min(1, count));
  }
  const lines = bingoLines(bingo.size).filter((line) => line.every((i) => bingo.cells[i] && done.has(bingo.cells[i].id))).length;
  const linePoints = lines * bingo.lineBonus;
  return { cellPoints, allPoints, linePoints, extraPoints, total: cellPoints + allPoints + linePoints + extraPoints, doneCells: done.size, lines, done };
}

// 조를 점수 높은 순으로. 점수가 같으면 같은 순위를 준다.
export function rankTeams(bingo: Bingo, records: BingoRecord[]): { team: BingoTeam; score: BingoScore; rank: number }[] {
  const rows = bingo.teams.map((team) => ({ team, score: scoreOf(bingo, records, team.id) })).sort((a, b) => b.score.total - a.score.total);
  return rows.map((row, i) => ({ ...row, rank: rows.findIndex((other) => other.score.total === row.score.total) + 1 || i + 1 }));
}

// 기록이 가리키는 칸이나 미션의 이름과 점수. 판에서 지워졌으면 null.
export function itemOf(bingo: Bingo, record: Pick<BingoRecord, 'kind' | 'itemId'>): { title: string; points: number } | null {
  return (record.kind === 'cell' ? bingo.cells : bingo.extras).find((item) => item.id === record.itemId) ?? null;
}

// 입력을 다듬고 검증한다. 문제가 있으면 화면에 보여줄 문장으로 오류를 던진다. firestore.rules에도 큰 틀의 조건이 있다.
export function cleanBingoInput(input: BingoInput): Omit<BingoInput, 'id'> {
  const points = (value: number, what: string, max: number) => {
    if (!Number.isInteger(value) || value < 0 || value > max) throw new Error(`${what}은(는) 0~${max} 사이의 숫자로 입력해 주세요.`);
    return value;
  };
  const clean = {
    semester: input.semester,
    title: input.title.trim(),
    description: input.description.trim(),
    status: input.status,
    size: input.size,
    cells: input.cells.map((c) => ({ id: c.id, title: c.title.trim(), points: c.points, detail: c.detail.trim() })),
    allBonus: points(input.allBonus, '전원 참여 점수', 100),
    lineBonus: points(input.lineBonus, '줄 완성 점수', 500),
    extras: input.extras.map((e) => ({ id: e.id, title: e.title.trim(), points: e.points, repeat: e.repeat })),
    teams: input.teams.map((t) => ({ id: t.id, name: t.name.trim() })),
  };
  if (!/^\d{4}-[12]$/.test(clean.semester)) throw new Error('학기를 확인해 주세요.');
  if (!clean.title) throw new Error('이벤트 이름을 입력해 주세요.');
  if (clean.title.length > 60) throw new Error('이벤트 이름은 60자까지 입력할 수 있습니다.');
  if (clean.description.length > 500) throw new Error('안내는 500자까지 입력할 수 있습니다.');
  if (!(BINGO_SIZES as readonly number[]).includes(clean.size)) throw new Error('판 크기를 확인해 주세요.');
  if (clean.cells.length !== clean.size * clean.size) throw new Error('칸 수가 판 크기와 맞지 않습니다.');
  clean.cells.forEach((cell, i) => {
    if (!cell.title) throw new Error(`${i + 1}번 칸의 미션을 입력해 주세요.`);
    if (cell.title.length > 30) throw new Error(`${i + 1}번 칸의 미션은 30자까지 입력할 수 있습니다.`);
    if (cell.detail.length > 40) throw new Error(`${i + 1}번 칸의 안내는 40자까지 입력할 수 있습니다.`);
    points(cell.points, `${i + 1}번 칸의 점수`, 1000);
  });
  if (clean.extras.length > MAX_EXTRAS) throw new Error(`추가 미션은 ${MAX_EXTRAS}개까지 둘 수 있습니다.`);
  for (const extra of clean.extras) {
    if (!extra.title) throw new Error('추가 미션의 이름을 입력해 주세요.');
    if (extra.title.length > 30) throw new Error('추가 미션의 이름은 30자까지 입력할 수 있습니다.');
    points(extra.points, `${extra.title}의 점수`, 1000);
  }
  if (clean.teams.length < 1) throw new Error('조를 하나 이상 만들어 주세요.');
  if (clean.teams.length > MAX_TEAMS) throw new Error(`조는 ${MAX_TEAMS}개까지 만들 수 있습니다.`);
  for (const team of clean.teams) {
    if (!team.name) throw new Error('조 이름을 입력해 주세요.');
    if (team.name.length > 20) throw new Error('조 이름은 20자까지 입력할 수 있습니다.');
  }
  if (new Set(clean.teams.map((t) => t.name)).size !== clean.teams.length) throw new Error('조 이름이 겹칩니다.');
  return clean;
}

export function cleanRecordInput(bingo: Bingo, input: BingoRecordInput): Omit<BingoRecord, 'by' | 'createdAt'> {
  const note = input.note.trim();
  if (!bingo.teams.some((t) => t.id === input.teamId)) throw new Error('조를 확인해 주세요.');
  if (!itemOf(bingo, input)) throw new Error('미션을 확인해 주세요.');
  if (!input.doneAt || Number.isNaN(new Date(input.doneAt).getTime())) throw new Error('수행한 때를 확인해 주세요.');
  if (note.length > NOTE_MAX) throw new Error(`메모는 ${NOTE_MAX}자까지 입력할 수 있습니다.`);
  // 칸과 한 번짜리 미션은 번호가 정해져 있다. 여러 번 인정하는 미션만 새 번호를 받는다.
  const id = input.kind === 'repeat' ? input.id ?? newId() + newId() : fixedRecordId(input.teamId, input.itemId);
  return { id, teamId: input.teamId, kind: input.kind, itemId: input.itemId, all: input.kind === 'cell' && input.all, doneAt: new Date(input.doneAt).toISOString(), note };
}

export const sortRecords = (rows: BingoRecord[]) => rows.sort((a, b) => b.doneAt.localeCompare(a.doneAt) || a.id.localeCompare(b.id));
export const ALREADY_DONE_MESSAGE = '이미 기록한 미션입니다. 기존 기록을 고쳐 주세요.';
