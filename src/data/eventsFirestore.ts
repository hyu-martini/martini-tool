// Firestore 구현.
//   semesters/{학기}/events/{행사}                       행사 (초안이 아니면 누구나 읽기, 목록은 운영진과 로그인한 부원, 운영진만 쓰기)
//   semesters/{학기}/events/{행사}/applications/{학번}   신청 (명부에 있는 부원이 만들기, 운영진이 읽기·처리, 로그인한 부원은 자기 것만 읽기)
//   semesters/{학기}/events/{행사}/cancellations/{학번}  본인이 직접 취소한 기록 (운영진만 읽기)
// 문서 ID가 학번이라 같은 행사에 같은 학번으로 두 번 신청할 수 없다.
import {
  collection, deleteDoc, doc, getCountFromServer, getDoc, getDocs, query, runTransaction, serverTimestamp, setDoc, updateDoc, where, writeBatch,
  type DocumentData,
} from 'firebase/firestore';
import { getDb } from './firebase';
import {
  ALREADY_APPLIED_MESSAGE, APPLY_BLOCKED_MESSAGE, CANCEL_BLOCKED_MESSAGE, cleanApplicantInput, cleanEventInput, NOT_MEMBER_MESSAGE, sortByOldest,
  type ClubEvent, type EventApplication, type EventCancellation, type EventStore,
} from './eventModel';

const eventsRef = (semester: string) => collection(getDb(), 'semesters', semester, 'events');
const eventRef = (semester: string, id: string) => doc(getDb(), 'semesters', semester, 'events', id);
const applicationsRef = (event: { semester: string; id: string }) => collection(getDb(), 'semesters', event.semester, 'events', event.id, 'applications');
const applicationRef = (semester: string, eventId: string, studentId: string) => doc(getDb(), 'semesters', semester, 'events', eventId, 'applications', studentId);

function toEvent(semester: string, id: string, data: DocumentData): ClubEvent {
  return {
    id,
    semester,
    title: data.title ?? '',
    type: data.type ?? 'other',
    description: data.description ?? '',
    location: data.location ?? '',
    startsAt: data.startsAt ?? 0,
    endsAt: data.endsAt ?? 0,
    opensAt: data.opensAt ?? 0,
    closesAt: data.closesAt ?? 0,
    cancelUntil: data.cancelUntil ?? data.closesAt ?? 0,
    capacity: data.capacity ?? 1,
    fee: data.fee ?? '',
    account: data.account ?? '',
    status: data.status ?? 'draft',
    hidden: data.hidden === true,
    createdAt: data.createdAt ?? '',
    updatedAt: data.updatedAt ?? '',
  };
}

const cancellationsRef = (event: { semester: string; id: string }) => collection(getDb(), 'semesters', event.semester, 'events', event.id, 'cancellations');

function toApplication(event: { semester: string; id: string }, id: string, data: DocumentData): EventApplication {
  return {
    id,
    semester: event.semester,
    eventId: event.id,
    name: data.name ?? '',
    studentId: data.studentId ?? id,
    paid: data.paid === true,
    attendance: data.attendance ?? 'unchecked',
    createdAt: data.createdAt?.toDate?.().toISOString() ?? '',
  };
}

const newApplication = (input: { name: string; studentId: string }) => ({
  name: input.name, studentId: input.studentId, paid: false, attendance: 'unchecked', createdAt: serverTimestamp(),
});

export function createFirestoreEventStore(): EventStore {
  return {
    async get(semester, id) {
      try {
        const snap = await getDoc(eventRef(semester, id));
        return snap.exists() ? toEvent(semester, snap.id, snap.data()) : null;
      } catch (error) {
        // 로그인하지 않은 사람에게는 없는 행사와 초안이 모두 권한 오류로 보인다.
        if ((error as { code?: string }).code === 'permission-denied') return null;
        throw error;
      }
    },

    async apply(event, input) {
      const clean = cleanApplicantInput(input);
      try {
        // 이미 신청했으면 수정 요청이 되어 규칙에서 거절된다. 모집 기간과 명부 확인도 규칙이 한다.
        await setDoc(applicationRef(event.semester, event.id, clean.studentId), newApplication(clean));
      } catch (error) {
        if ((error as { code?: string }).code === 'permission-denied') throw new Error(APPLY_BLOCKED_MESSAGE);
        throw error;
      }
    },

    async cancel(event, input) {
      const clean = cleanApplicantInput(input);
      // 로그인이 없어서 신청 문서를 읽을 수 없다. 취소 기록과 신청 삭제를 한 묶음으로 보내면
      // 규칙이 기록의 이름을 신청의 이름과 대조하고, 취소 마감 전인지 확인한다.
      const batch = writeBatch(getDb());
      batch.set(doc(cancellationsRef(event), clean.studentId), { name: clean.name, studentId: clean.studentId, cancelledAt: serverTimestamp() });
      batch.delete(applicationRef(event.semester, event.id, clean.studentId));
      try {
        await batch.commit();
      } catch (error) {
        if ((error as { code?: string }).code === 'permission-denied') throw new Error(CANCEL_BLOCKED_MESSAGE);
        throw error;
      }
    },

    async listForMember(semester) {
      // 규칙이 부원에게는 초안이 아닌 행사만 보여주므로, 같은 조건으로 물어야 거절되지 않는다.
      const snap = await getDocs(query(eventsRef(semester), where('status', 'in', ['open', 'cancelled'])));
      return snap.docs.map((d) => toEvent(semester, d.id, d.data()));
    },

    async myApplication(event, studentId) {
      const snap = await getDoc(applicationRef(event.semester, event.id, studentId));
      return snap.exists() ? toApplication(event, snap.id, snap.data()) : null;
    },

    async list(semester) {
      const snap = await getDocs(eventsRef(semester));
      return Promise.all(snap.docs.map(async (d) => {
        const event = toEvent(semester, d.id, d.data());
        const count = await getCountFromServer(applicationsRef(event));
        return { ...event, applied: count.data().count };
      }));
    },

    async save(input) {
      const { semester, ...fields } = cleanEventInput(input);
      const now = new Date().toISOString();
      const target = input.id ? eventRef(semester, input.id) : doc(eventsRef(semester));
      const old = input.id ? (await getDoc(target)).data() : undefined;
      if (input.id && !old) throw new Error('행사를 찾을 수 없습니다. 목록을 새로 불러와 주세요.');
      const data = { ...fields, createdAt: old?.createdAt ?? now, updatedAt: now };
      await setDoc(target, data);
      return toEvent(semester, target.id, data);
    },

    async remove(event) {
      // 하위 신청과 취소 기록은 행사 문서를 지워도 남으므로 먼저 지운다. 한 번에 쓸 수 있는 양만큼 나눈다.
      const docs = [...(await getDocs(applicationsRef(event))).docs, ...(await getDocs(cancellationsRef(event))).docs];
      for (let i = 0; i < docs.length; i += 400) {
        const batch = writeBatch(getDb());
        docs.slice(i, i + 400).forEach((d) => batch.delete(d.ref));
        await batch.commit();
      }
      await deleteDoc(eventRef(event.semester, event.id));
    },

    async listApplications(event) {
      const snap = await getDocs(applicationsRef(event));
      return sortByOldest(snap.docs.map((d) => toApplication(event, d.id, d.data())));
    },

    async listCancellations(event) {
      const snap = await getDocs(cancellationsRef(event));
      return snap.docs
        .map((d): EventCancellation => ({ id: d.id, name: d.data().name ?? '', studentId: d.data().studentId ?? d.id, cancelledAt: d.data().cancelledAt?.toDate?.().toISOString() ?? '' }))
        .sort((a, b) => b.cancelledAt.localeCompare(a.cancelledAt));
    },

    async addApplicant(event, input) {
      const clean = cleanApplicantInput(input);
      const target = applicationRef(event.semester, event.id, clean.studentId);
      try {
        await runTransaction(getDb(), async (tx) => {
          if ((await tx.get(target)).exists()) throw new Error(ALREADY_APPLIED_MESSAGE);
          tx.set(target, newApplication(clean));
        });
      } catch (error) {
        // 운영진이 추가할 때도 규칙이 명부의 이름·학번과 같은지 확인한다.
        if ((error as { code?: string }).code === 'permission-denied') throw new Error(NOT_MEMBER_MESSAGE);
        throw error;
      }
    },

    async setPaid(application, paid) {
      await updateDoc(applicationRef(application.semester, application.eventId, application.id), { paid });
    },

    async setAttendance(application, attendance) {
      await updateDoc(applicationRef(application.semester, application.eventId, application.id), { attendance });
    },

    async removeApplication(application) {
      await deleteDoc(applicationRef(application.semester, application.eventId, application.id));
    },
  };
}
