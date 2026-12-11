// 부원 명부의 자료형과 저장소 공통 규칙.
import { GENDERS, GRADES } from './colleges';

export interface Member {
  id: string;
  semester: string; // 예: "2026-2"
  name: string;
  studentId: string;
  college: string; // 단과대학. 목록은 colleges.ts
  department: string;
  grade: string; // '' | '1학년' 등. 목록은 colleges.ts
  gender: string; // '' | '남성' | '여성'
  phone: string; // 숫자만
  note: string;
  createdAt: string;
  updatedAt: string;
}

export type MemberFields = Pick<Member, 'semester' | 'name' | 'studentId' | 'college' | 'department' | 'grade' | 'gender' | 'phone' | 'note'>;
export type MemberInput = MemberFields & { id?: string };

// 화면은 이 인터페이스만 쓴다. 구현은 membersLocal.ts와 membersFirestore.ts에 있다.
export interface MemberStore {
  list(semester: string): Promise<Member[]>;
  semesters(): Promise<string[]>;
  save(input: MemberInput): Promise<Member>;
  remove(member: Member): Promise<void>;
}

export const DUPLICATE_MESSAGE = '이 학기에 같은 학번의 부원이 이미 있습니다.';

export function currentSemester(now = new Date()): string {
  const year = now.getFullYear();
  const month = now.getMonth() + 1;
  if (month <= 2) return `${year - 1}-2`;
  return month <= 8 ? `${year}-1` : `${year}-2`;
}

// 화면에 보여줄 학기 이름. 저장값 "2026-2"를 "2026 2학기"로 쓴다. (주소와 저장에는 저장값을 그대로 쓴다)
export function semesterLabel(semester: string): string {
  return semester.replace('-', ' ') + '학기';
}

export function formatPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length === 11) return `${digits.slice(0, 3)}-${digits.slice(3, 7)}-${digits.slice(7)}`;
  if (digits.length === 10) return `${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6)}`;
  return digits;
}

export function sortByName(rows: Member[]): Member[] {
  return rows.sort((a, b) => a.name.localeCompare(b.name, 'ko'));
}

// 입력을 다듬고 검증한다. 문제가 있으면 화면에 보여줄 문장으로 오류를 던진다.
// firestore.rules에도 같은 조건이 있으니 함께 고친다.
export function cleanMemberInput(input: MemberInput): MemberFields {
  const clean = {
    semester: input.semester,
    name: input.name.trim(),
    studentId: input.studentId.trim(),
    college: input.college.trim(),
    department: input.department.trim(),
    grade: input.grade,
    gender: input.gender,
    phone: input.phone.replace(/\D/g, ''),
    note: input.note.trim(),
  };
  if (!/^\d{4}-[12]$/.test(clean.semester)) throw new Error('학기를 확인해 주세요.');
  if (!clean.name) throw new Error('이름을 입력해 주세요.');
  if (!/^\d{8,10}$/.test(clean.studentId)) throw new Error('학번은 숫자 8~10자리로 입력해 주세요.');
  if (clean.grade && !(GRADES as readonly string[]).includes(clean.grade)) throw new Error('학년을 확인해 주세요.');
  if (clean.gender && !(GENDERS as readonly string[]).includes(clean.gender)) throw new Error('성별을 확인해 주세요.');
  if (clean.phone && !/^\d{10,11}$/.test(clean.phone)) throw new Error('연락처는 숫자 10~11자리로 입력해 주세요.');
  return clean;
}
