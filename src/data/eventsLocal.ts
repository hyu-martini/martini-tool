// 브라우저 저장소 구현. Firebase 설정값이 없을 때만 쓰는 개발용이다.
import { currentSemester, type MemberStore } from './memberModel';
import {
  ALREADY_APPLIED_MESSAGE, APPLY_BLOCKED_MESSAGE, canCancel, CANCEL_BLOCKED_MESSAGE, cleanApplicantInput, cleanEventInput, eventStatus, NOT_MEMBER_MESSAGE, sortByOldest,
  type ApplicantInput, type ClubEvent, type EventApplication, type EventCancellation, type EventStore,
} from './eventModel';

const KEY = 'martini-tool:events';
const HOUR = 3600000;
const DAY = 24 * HOUR;

interface State {
  events: ClubEvent[];
  applications: EventApplication[];
  cancellations?: (EventCancellation & { semester: string; eventId: string })[];
}

// 화면 확인용 가상 행사. 신청자는 membersLocal.ts의 가상 부원이다.
function seed(): State {
  const semester = currentSemester();
  const now = Date.now();
  const at = new Date(now).toISOString();
  // 오늘 기준 며칠 뒤(앞)의 저녁 7시
  const evening = (days: number) => new Date(now + days * DAY).setHours(19, 0, 0, 0);
  const base = { semester, description: '', fee: '', account: '', status: 'open' as const, hidden: false, createdAt: at, updatedAt: at };
  const events: ClubEvent[] = [
    {
      ...base, id: 'seed-class', title: '칵테일 교육: 사워 계열', type: 'class', location: '학생회관 304호',
      description: '위스키 사워와 다이키리를 직접 만들어 봅니다.\n준비물은 없습니다.',
      startsAt: evening(6), endsAt: evening(6) + 2 * HOUR, opensAt: now - 2 * DAY, closesAt: evening(5), cancelUntil: evening(4),
      capacity: 4, fee: '5,000원', account: '예시은행 000-0000-0000 (예금주 마티니)',
    },
    {
      ...base, id: 'seed-meeting', title: '종강총회', type: 'meeting', location: '학생회관 대강당',
      startsAt: evening(20), endsAt: evening(20) + 3 * HOUR, opensAt: now + 5 * DAY, closesAt: evening(18), cancelUntil: evening(18), capacity: 60,
    },
    {
      ...base, id: 'seed-past', title: '칵테일 교육: 기본 도구', type: 'class', location: '학생회관 304호',
      startsAt: evening(-14), endsAt: evening(-14) + 2 * HOUR, opensAt: now - 30 * DAY, closesAt: evening(-15), cancelUntil: evening(-15), capacity: 20,
    },
  ];
  const applicant = (eventId: string, minutesAgo: number, name: string, studentId: string, extra: Partial<EventApplication> = {}): EventApplication => ({
    id: studentId, semester, eventId, name, studentId, paid: false, attendance: 'unchecked',
    createdAt: new Date(now - minutesAgo * 60000).toISOString(), ...extra,
  });
  return {
    events,
    applications: [
      applicant('seed-class', 900, '박서연', '2024000003', { paid: true }),
      applicant('seed-class', 700, '최민준', '2024000004', { paid: true }),
      applicant('seed-class', 400, '정유나', '2025000005'),
      applicant('seed-class', 300, '강지호', '2025000006'),
      applicant('seed-class', 120, '윤소희', '2026000007'),
      applicant('seed-past', 30000, '김하늘', '2023000001', { attendance: 'present' }),
      applicant('seed-past', 29000, '이도윤', '2023000002', { attendance: 'present' }),
      applicant('seed-past', 28000, '임태윤', '2026000008', { attendance: 'absent' }),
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
      // 취소 마감이 생기기 전에 저장된 행사는 신청 마감과 같은 것으로, 숨김 설정이 없으면 보이는 것으로 본다.
      const saved = JSON.parse(raw) as State;
      return { ...saved, events: saved.events.map((e) => ({ ...e, cancelUntil: e.cancelUntil ?? e.closesAt, hidden: e.hidden === true })) };
    }
  } catch {
    // 저장소를 읽을 수 없으면 가상 데이터로 시작한다.
  }
  const state = seed();
  persist(state);
  return state;
}

export function createLocalEventStore(members: MemberStore): EventStore & { reset(): Promise<void> } {
  let state = load();
  const commit = (next: State) => { state = next; persist(state); };
  const same = (a: EventApplication, b: EventApplication) => a.semester === b.semester && a.eventId === b.eventId && a.id === b.id;
  const of = (event: ClubEvent) => state.applications.filter((a) => a.semester === event.semester && a.eventId === event.id);
  // 환불 칸이 생기기 전에 저장된 취소 기록은 환불할 것이 없는 것으로 본다.
  const cancellationsOf = (event: { semester: string; id: string }) => (state.cancellations ?? [])
    .filter((c) => c.semester === event.semester && c.eventId === event.id)
    .map((c) => ({ ...c, refund: c.refund ?? 'none', refundedAt: c.refundedAt ?? '' }));
  const patch = (application: EventApplication, change: Partial<EventApplication>) =>
    commit({ ...state, applications: state.applications.map((a) => (same(a, application) ? { ...a, ...change } : a)) });

  // Firestore 규칙과 같은 확인: 명부에 이름과 학번이 같은 부원이 있고, 아직 신청하지 않았어야 한다.
  async function add(event: ClubEvent, input: ApplicantInput, errors: { notMember: string; duplicate: string }) {
    const clean = cleanApplicantInput(input);
    const roster = await members.list(event.semester);
    if (!roster.some((m) => m.studentId === clean.studentId && m.name === clean.name)) throw new Error(errors.notMember);
    if (of(event).some((a) => a.id === clean.studentId)) throw new Error(errors.duplicate);
    commit({
      ...state,
      applications: [...state.applications, {
        ...clean, id: clean.studentId, semester: event.semester, eventId: event.id, paid: false, attendance: 'unchecked', createdAt: new Date().toISOString(),
      }],
    });
  }

  return {
    async get(semester, id) {
      return state.events.find((e) => e.semester === semester && e.id === id) ?? null;
    },
    async apply(event, input) {
      const current = state.events.find((e) => e.semester === event.semester && e.id === event.id);
      if (!current || eventStatus(current) !== 'open') throw new Error(APPLY_BLOCKED_MESSAGE);
      // 서버 규칙과 같다: 환불을 기다리는 동안에는 다시 신청할 수 없다.
      const clean = cleanApplicantInput(input);
      if (cancellationsOf(current).some((c) => c.id === clean.studentId && c.refund === 'requested')) throw new Error(APPLY_BLOCKED_MESSAGE);
      await add(current, input, { notMember: APPLY_BLOCKED_MESSAGE, duplicate: APPLY_BLOCKED_MESSAGE });
    },
    async cancel(event, input, _paid) {
      const clean = cleanApplicantInput(input);
      const current = state.events.find((e) => e.semester === event.semester && e.id === event.id);
      const mine = current && of(current).find((a) => a.id === clean.studentId && a.name === clean.name);
      if (!current || !mine || !canCancel(current)) throw new Error(CANCEL_BLOCKED_MESSAGE);
      // 서버 규칙과 같다: 입금이 확인된 신청이거나, 전에 남긴 환불 신청이 아직 처리 전이면 환불 신청으로 남는다.
      const refund = mine.paid || cancellationsOf(current).some((c) => c.id === clean.studentId && c.refund === 'requested');
      commit({
        ...state,
        applications: state.applications.filter((a) => !same(a, mine)),
        cancellations: [
          ...(state.cancellations ?? []).filter((c) => !(c.semester === current.semester && c.eventId === current.id && c.id === clean.studentId)),
          { ...clean, id: clean.studentId, semester: current.semester, eventId: current.id, cancelledAt: new Date().toISOString(), refund: refund ? 'requested' : 'none', refundedAt: '' },
        ],
      });
      return { refund };
    },
    async myCancellation(event, studentId) {
      return cancellationsOf(event).find((c) => c.id === studentId) ?? null;
    },
    async setRefunded(event, cancellation, done) {
      commit({
        ...state,
        cancellations: (state.cancellations ?? []).map((c) => (c.semester === event.semester && c.eventId === event.id && c.id === cancellation.id
          ? { ...c, refund: done ? 'done' : 'requested', refundedAt: done ? new Date().toISOString() : '' } : c)),
      });
    },
    async pendingRefunds() {
      return (state.cancellations ?? []).filter((c) => c.refund === 'requested').length;
    },
    async appliedCount(event) {
      return of(event).length;
    },
    async listCancellations(event) {
      return cancellationsOf(event)
        .sort((a, b) => b.cancelledAt.localeCompare(a.cancelledAt));
    },
    async listForMember(semester) {
      return state.events.filter((e) => e.semester === semester && e.status !== 'draft');
    },
    async myApplication(event, studentId) {
      return of(event).find((a) => a.id === studentId) ?? null;
    },
    async list(semester) {
      return state.events.filter((e) => e.semester === semester).map((e) => ({ ...e, applied: of(e).length, refunds: cancellationsOf(e).filter((c) => c.refund === 'requested').length }));
    },
    async save(input) {
      const clean = cleanEventInput(input);
      const now = new Date().toISOString();
      const old = state.events.find((e) => e.id === input.id);
      if (input.id && !old) throw new Error('행사를 찾을 수 없습니다. 목록을 새로 불러와 주세요.');
      const next: ClubEvent = old ? { ...old, ...clean, updatedAt: now } : { id: crypto.randomUUID(), ...clean, createdAt: now, updatedAt: now };
      commit({ ...state, events: old ? state.events.map((e) => (e.id === old.id ? next : e)) : [...state.events, next] });
      return next;
    },
    async remove(event) {
      // 지우는 행사의 신청과 취소 기록만 함께 지운다. 다른 행사의 것은 그대로 둔다.
      commit({
        ...state,
        events: state.events.filter((e) => e.id !== event.id),
        applications: state.applications.filter((a) => a.eventId !== event.id),
        cancellations: (state.cancellations ?? []).filter((c) => c.eventId !== event.id),
      });
    },
    async listApplications(event) {
      return sortByOldest(of(event));
    },
    async addApplicant(event, input) {
      await add(event, input, { notMember: NOT_MEMBER_MESSAGE, duplicate: ALREADY_APPLIED_MESSAGE });
    },
    async setPaid(application, paid) {
      patch(application, { paid });
    },
    async setAttendance(application, attendance) {
      patch(application, { attendance });
    },
    async removeApplication(application) {
      commit({ ...state, applications: state.applications.filter((a) => !same(a, application)) });
    },
    async reset() {
      commit(seed());
    },
  };
}
