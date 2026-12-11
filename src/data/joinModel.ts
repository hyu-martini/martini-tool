// 가입 신청의 자료형과 저장소 공통 규칙.
// 흐름: 부원이 링크로 신청 → 운영진이 입금 확인 → 수락하면 그 학기 명부에 들어간다.

// 학기별 가입 신청 설정. 로그인 없이도 읽을 수 있으므로 공개해도 되는 내용만 둔다.
export interface JoinForm {
  semester: string;
  open: boolean; // 신청을 받는 중인지
  fee: string; // 회비 안내 (예: "20,000원")
  account: string; // 입금 계좌 안내
  notice: string; // 신청 완료 화면에 보여줄 추가 안내
}

export interface Application {
  id: string; // 학번
  semester: string;
  name: string;
  studentId: string;
  department: string;
  phone: string; // 숫자만
  paid: boolean; // 운영진이 입금을 확인했는지
  createdAt: string;
}

export type ApplicationInput = Pick<Application, 'name' | 'studentId' | 'department' | 'phone'>;

export interface JoinStore {
  // 누구나
  getForm(semester: string): Promise<JoinForm>;
  apply(semester: string, input: ApplicationInput): Promise<void>;
  // 운영진만
  saveForm(form: JoinForm): Promise<void>;
  listApplications(semester: string): Promise<Application[]>;
  setPaid(application: Application, paid: boolean): Promise<void>;
  accept(application: Application): Promise<void>; // 명부에 넣고 신청을 지운다
  reject(application: Application): Promise<void>; // 신청을 지운다
}

export const emptyForm = (semester: string): JoinForm => ({ semester, open: false, fee: '', account: '', notice: '' });

export const ALREADY_MEMBER_MESSAGE = '이미 이 학기 명부에 있는 학번입니다.';
export const APPLY_BLOCKED_MESSAGE = '이미 신청했거나 신청이 마감되었습니다. 운영진에게 문의해 주세요.';

// 신청 화면의 개인정보 수집 동의 문구. 내용이 바뀌면 운영진이 직접 검토한다.
export const CONSENT = {
  title: '개인정보 수집 · 이용에 동의합니다',
  items: [
    '수집 항목: 이름, 학번, 학과, 연락처',
    '이용 목적: 가입 처리와 동아리 부원 명부 관리',
    '보관 기간: 해당 학기 활동 종료 후 정리하며, 가입하지 않게 된 신청은 바로 삭제합니다',
    '동의하지 않으면 온라인으로 가입을 신청할 수 없습니다',
  ],
};

// 입력을 다듬고 검증한다. firestore.rules에도 같은 조건이 있으니 함께 고친다.
export function cleanApplicationInput(input: ApplicationInput): ApplicationInput {
  const clean = {
    name: input.name.trim(),
    studentId: input.studentId.trim(),
    department: input.department.trim(),
    phone: input.phone.replace(/\D/g, ''),
  };
  if (!clean.name) throw new Error('이름을 입력해 주세요.');
  if (!/^\d{8,10}$/.test(clean.studentId)) throw new Error('학번은 숫자 8~10자리로 입력해 주세요.');
  if (!clean.department) throw new Error('학과를 입력해 주세요.');
  if (!/^\d{10,11}$/.test(clean.phone)) throw new Error('연락처는 숫자 10~11자리로 입력해 주세요.');
  return clean;
}

export function sortByOldest(rows: Application[]): Application[] {
  return rows.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}
