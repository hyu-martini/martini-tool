// 브라우저 저장소 구현. Firebase 설정값이 없을 때만 쓰는 개발용이다.
import { currentSemester, type MemberStore } from './memberModel';
import {
  ALREADY_MEMBER_MESSAGE, APPLY_BLOCKED_MESSAGE, cleanApplicationInput, emptyForm, sortByOldest,
  type Application, type JoinForm, type JoinStore,
} from './joinModel';

const KEY = 'martini-tool:join';

interface State {
  forms: JoinForm[];
  applications: Application[];
}

// 화면 확인용 가상 신청. 실제 인물이 아니다.
function seed(): State {
  const semester = currentSemester();
  const at = (minutesAgo: number) => new Date(Date.now() - minutesAgo * 60000).toISOString();
  return {
    forms: [{ semester, open: true, fee: '20,000원', account: '예시은행 000-0000-0000 (예금주 마티니)', notice: '' }],
    applications: [
      { id: '2026000101', semester, name: '한지우', studentId: '2026000101', college: '경상대학', department: '경제학부', grade: '1학년', gender: '여성', phone: '01000000101', paid: true, createdAt: at(180) },
      { id: '2026000102', semester, name: '오서준', studentId: '2026000102', college: '공학대학', department: '건축학부', grade: '2학년', gender: '남성', phone: '01000000102', paid: false, createdAt: at(45) },
    ],
  };
}

function persist(state: State) {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // 저장소를 쓸 수 없는 환경에서는 새로고침 전까지만 유지된다.
  }
}

function load(): State {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      // 단과대학·학년·성별이 생기기 전에 저장된 신청에는 빈 값을 채운다.
      const saved = JSON.parse(raw) as State;
      return { ...saved, applications: saved.applications.map((a) => ({ ...a, college: a.college ?? '', grade: a.grade ?? '', gender: a.gender ?? '' })) };
    }
  } catch {
    // 저장소를 읽을 수 없으면 가상 데이터로 시작한다.
  }
  const state = seed();
  persist(state);
  return state;
}

export function createLocalJoinStore(members: MemberStore): JoinStore & { reset(): Promise<void> } {
  let state = load();
  const commit = (next: State) => { state = next; persist(state); };
  const without = (application: Application) => state.applications.filter((a) => !(a.semester === application.semester && a.id === application.id));

  return {
    async getForm(semester) {
      return state.forms.find((f) => f.semester === semester) ?? emptyForm(semester);
    },
    async apply(semester, input) {
      const clean = cleanApplicationInput(input);
      const form = state.forms.find((f) => f.semester === semester);
      if (!form?.open || state.applications.some((a) => a.semester === semester && a.id === clean.studentId)) {
        throw new Error(APPLY_BLOCKED_MESSAGE);
      }
      commit({ ...state, applications: [...state.applications, { ...clean, id: clean.studentId, semester, paid: false, createdAt: new Date().toISOString() }] });
    },
    async saveForm(form) {
      commit({ ...state, forms: [...state.forms.filter((f) => f.semester !== form.semester), form] });
    },
    async listApplications(semester) {
      return sortByOldest(state.applications.filter((a) => a.semester === semester));
    },
    async countApplications(semester) {
      return state.applications.filter((a) => a.semester === semester).length;
    },
    async setPaid(application, paid) {
      commit({ ...state, applications: state.applications.map((a) => (a.semester === application.semester && a.id === application.id ? { ...a, paid } : a)) });
    },
    async accept(application) {
      const roster = await members.list(application.semester);
      if (roster.some((m) => m.studentId === application.studentId)) throw new Error(ALREADY_MEMBER_MESSAGE);
      await members.save({
        semester: application.semester, name: application.name, studentId: application.studentId,
        college: application.college, department: application.department, grade: application.grade, gender: application.gender, phone: application.phone, note: '',
      });
      commit({ ...state, applications: without(application) });
    },
    async reject(application) {
      commit({ ...state, applications: without(application) });
    },
    async reset() {
      commit(seed());
    },
  };
}
