// 가입 신청의 자료형과 저장소 공통 규칙.
import { GENDERS, GRADES } from './colleges';
// 흐름: 부원이 링크로 신청 → 운영진이 입금 확인 → 수락하면 그 학기 명부에 들어간다.

// 학기별 가입 신청 설정. 로그인 없이도 읽을 수 있으므로 공개해도 되는 내용만 둔다.
export interface JoinForm {
  semester: string;
  open: boolean; // 신청을 받는 중인지
  fee: string; // 회비 안내 (예: "20,000원")
  account: string; // 입금 계좌 안내
  notice: string; // 예전의 신청 완료 후 안내. 이제 쓰지 않고 늘 빈 값으로 저장한다
}

export interface Application {
  id: string; // 학번
  semester: string;
  name: string;
  studentId: string;
  college: string; // 단과대학. 목록은 colleges.ts
  department: string;
  grade: string; // '1학년' 등. 목록은 colleges.ts
  gender: string; // '남성' | '여성'. 학년과 성별이 생기기 전의 신청은 비어 있다
  phone: string; // 숫자만
  paid: boolean; // 운영진이 입금을 확인했는지
  createdAt: string;
}

export type ApplicationInput = Pick<Application, 'name' | 'studentId' | 'college' | 'department' | 'grade' | 'gender' | 'phone'>;

export interface JoinStore {
  // 누구나
  getForm(semester: string): Promise<JoinForm>;
  apply(semester: string, input: ApplicationInput): Promise<void>;
  // 운영진만
  saveForm(form: JoinForm): Promise<void>;
  listApplications(semester: string): Promise<Application[]>;
  countApplications(semester: string): Promise<number>; // 처리할 신청 수. 목록을 내려받지 않고 수만 묻는다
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
  sections: [
    {
      heading: '1. 개인정보 수집, 이용 목적',
      items: ['동아리 가입 신청자 확인 및 회원 관리', '동아리 활동 관련 안내 및 연락', '동아리 운영에 필요한 사항 안내'],
    },
    {
      heading: '2. 수집하는 개인정보 항목',
      items: ['필수항목: 성명, 성별, 학번, 학과(전공), 학년, 연락처', '선택항목: 가입 신청자가 자발적으로 작성한 정보'],
    },
    {
      heading: '3. 개인정보 보유 및 이용 기간',
      body: [
        '수집된 개인정보는 동아리 회원 관리 목적으로 회원 활동 기간 동안 보유하며, 해당 학기 종료 후 지체 없이 파기합니다.',
        '단, 관계 법령에 따라 보존할 필요가 있는 경우에는 해당 법령에서 정한 기간 동안 보관할 수 있습니다.',
      ],
    },
    {
      heading: '4. 개인정보 수집, 이용 동의 거부에 관한 사항',
      body: [
        '신청자는 개인정보 수집, 이용에 대한 동의를 거부할 권리가 있습니다.',
        '다만, 필수 개인정보 수집에 동의하지 않을 경우 해당 신청서 작성 및 가입이 불가합니다.',
      ],
    },
  ] as { heading: string; items?: string[]; body?: string[] }[],
};

// 입력을 다듬고 검증한다. firestore.rules에도 같은 조건이 있으니 함께 고친다.
export function cleanApplicationInput(input: ApplicationInput): ApplicationInput {
  const clean = {
    name: input.name.trim(),
    studentId: input.studentId.trim(),
    college: input.college.trim(),
    department: input.department.trim(),
    grade: input.grade,
    gender: input.gender,
    phone: input.phone.replace(/\D/g, ''),
  };
  if (!clean.name) throw new Error('이름을 입력해 주세요.');
  if (!/^\d{8,10}$/.test(clean.studentId)) throw new Error('학번은 숫자 8~10자리로 입력해 주세요.');
  if (!clean.college) throw new Error('단과대학을 선택해 주세요.');
  if (!clean.department) throw new Error('학과/학부를 선택해 주세요.');
  if (!(GRADES as readonly string[]).includes(clean.grade)) throw new Error('학년을 선택해 주세요.');
  if (!(GENDERS as readonly string[]).includes(clean.gender)) throw new Error('성별을 선택해 주세요.');
  if (!/^\d{10,11}$/.test(clean.phone)) throw new Error('연락처는 숫자 10~11자리로 입력해 주세요.');
  return clean;
}

export function sortByOldest(rows: Application[]): Application[] {
  return rows.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}
