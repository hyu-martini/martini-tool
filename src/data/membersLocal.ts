// 브라우저 저장소(localStorage) 구현. Firebase 설정값이 없을 때만 쓰는 개발용이다.
import { cleanMemberInput, currentSemester, DUPLICATE_MESSAGE, sortByName, type Member, type MemberStore } from './memberModel';

const KEY = 'martini-tool:members';

// 화면 확인용 가상 부원. 실제 인물이 아니다.
function seed(): Member[] {
  const semester = currentSemester();
  const at = new Date().toISOString();
  const rows: [string, string, string, string, string][] = [
    ['김하늘', '2023000001', '소프트웨어학부', '01000000001', '회장'],
    ['이도윤', '2023000002', '경영학부', '01000000002', '부회장'],
    ['박서연', '2024000003', '산업디자인학과', '01000000003', ''],
    ['최민준', '2024000004', '기계공학과', '01000000004', ''],
    ['정유나', '2025000005', '광고홍보학과', '01000000005', '홍보부'],
    ['강지호', '2025000006', '전자공학부', '01000000006', ''],
    ['윤소희', '2026000007', '문화콘텐츠학과', '01000000007', ''],
    ['임태윤', '2026000008', '화학분자공학과', '01000000008', '교육부'],
  ];
  return rows.map(([name, studentId, department, phone, note], i) => ({
    id: `seed-${i + 1}`, semester, name, studentId, department, phone, note, createdAt: at, updatedAt: at,
  }));
}

function persist(rows: Member[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(rows));
  } catch {
    // 저장소를 쓸 수 없는 환경에서는 새로고침 전까지만 유지된다.
  }
}

function load(): Member[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as Member[];
  } catch {
    // 저장소를 읽을 수 없으면 가상 데이터로 시작한다.
  }
  const rows = seed();
  persist(rows);
  return rows;
}

export function createLocalStore(): MemberStore & { reset(): Promise<void> } {
  let rows = load();
  return {
    async list(semester) {
      return sortByName(rows.filter((m) => m.semester === semester));
    },
    async semesters() {
      return [...new Set([currentSemester(), ...rows.map((m) => m.semester)])].sort().reverse();
    },
    async save(input) {
      const clean = cleanMemberInput(input);
      if (rows.some((m) => m.id !== input.id && m.semester === clean.semester && m.studentId === clean.studentId)) {
        throw new Error(DUPLICATE_MESSAGE);
      }
      const now = new Date().toISOString();
      const old = rows.find((m) => m.id === input.id);
      const next: Member = old
        ? { ...old, ...clean, updatedAt: now }
        : { id: crypto.randomUUID(), ...clean, createdAt: now, updatedAt: now };
      rows = old ? rows.map((m) => (m.id === old.id ? next : m)) : [...rows, next];
      persist(rows);
      return next;
    },
    async remove(member) {
      rows = rows.filter((m) => m.id !== member.id);
      persist(rows);
    },
    async reset() {
      rows = seed();
      persist(rows);
    },
  };
}
