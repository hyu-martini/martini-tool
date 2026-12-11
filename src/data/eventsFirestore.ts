// Firestore 구현.
//   semesters/{학기}/events/{행사}                       행사 (초안이 아니면 누구나 읽기, 목록은 운영진과 로그인한 부원, 운영진만 쓰기)
//   semesters/{학기}/events/{행사}/applications/{학번}   신청 (명부에 있는 부원이 만들기, 운영진이 읽기·처리, 로그인한 부원은 자기 것만 읽기)
//   semesters/{학기}/events/{행사}/cancellations/{학번}  본인이 직접 취소한 기록 (운영진 읽기, 로그인한 부원은 자기 것만 읽기)
//       refund: 입금이 확인된 신청을 취소했으면 'requested'(환불 대기), 운영진이 환불하면 'done'. 무엇을 적을지는 규칙이 신청의 입금 여부로 정한다.
//   semesters/{학기}/events/{행사}/counters/applied      신청 인원수 { count, last } (누구나 읽기). 신청 화면에 "3 / 20명"을 보여주는 데 쓴다.
//       신청 목록은 이름과 학번이 들어 있어 공개할 수 없으므로 숫자만 따로 둔다. 신청·취소와 같은 묶음에서 1씩 바뀌고,
//       규칙이 last에 적힌 학번의 신청이 실제로 생기거나 지워졌는지 확인한다. 운영진 화면이 열릴 때 실제 수와 다르면 맞춘다.
// 문서 ID가 학번이라 같은 행사에 같은 학번으로 두 번 신청할 수 없다.
import {
  collection, collectionGroup, deleteDoc, doc, getCountFromServer, getDoc, getDocs, query, runTransaction, serverTimestamp, setDoc, updateDoc, where, writeBatch,
  type DocumentData,
} from 'firebase/firestore';
import { getDb } from './firebase';
import {
  ALREADY_APPLIED_MESSAGE, APPLY_BLOCKED_MESSAGE, CANCEL_BLOCKED_MESSAGE, cleanApplicantInput, cleanEventInput, NOT_MEMBER_MESSAGE, sortByOldest,
  type ClubEvent, type EventApplication, type EventCancellation, type EventStore, type Refund,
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

const counterRef = (event: { semester: string; id: string }) => doc(getDb(), 'semesters', event.semester, 'events', event.id, 'counters', 'applied');

// 운영진: 신청 인원수를 실제 신청 수에 맞춘다. 실패해도 하던 일은 막지 않는다.
async function syncCount(event: { semester: string; id: string }, known?: number): Promise<void> {
  try {
    const count = known ?? (await getCountFromServer(applicationsRef(event))).data().count;
    const saved = (await getDoc(counterRef(event))).data()?.count;
    if (saved !== count) await setDoc(counterRef(event), { count, last: '' });
  } catch { /* 숫자는 다음에 화면이 열릴 때 다시 맞춘다 */ }
}

const cancellationsRef = (event: { semester: string; id: string }) => collection(getDb(), 'semesters', event.semester, 'events', event.id, 'cancellations');

function toCancellation(id: string, data: DocumentData): EventCancellation {
  const refund: Refund = data.refund === 'requested' || data.refund === 'done' ? data.refund : 'none';
  return { id, name: data.name ?? '', studentId: data.studentId ?? id, cancelledAt: data.cancelledAt?.toDate?.().toISOString() ?? '', refund, refundedAt: data.refundedAt ?? '' };
}

// 환불을 기다리는 취소를 행사별로 센다. 모든 학기의 취소 기록을 한 번에 묻는다.
async function pendingRefundsByEvent(): Promise<Map<string, number>> {
  const snap = await getDocs(query(collectionGroup(getDb(), 'cancellations'), where('refund', '==', 'requested')));
  const counts = new Map<string, number>();
  for (const d of snap.docs) {
    const eventId = d.ref.parent.parent?.id ?? '';
    counts.set(eventId, (counts.get(eventId) ?? 0) + 1);
  }
  return counts;
}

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
        // 신청 인원수를 같은 묶음에서 1 올린다. 숫자 문서가 아직 없는 행사는 신청만 한다.
        await runTransaction(getDb(), async (tx) => {
          const counter = await tx.get(counterRef(event));
          tx.set(applicationRef(event.semester, event.id, clean.studentId), newApplication(clean));
          if (counter.exists()) tx.set(counterRef(event), { count: (counter.data().count ?? 0) + 1, last: clean.studentId });
        });
      } catch (error) {
        if ((error as { code?: string }).code === 'permission-denied') throw new Error(APPLY_BLOCKED_MESSAGE);
        throw error;
      }
    },

    async cancel(event, input, paid) {
      const clean = cleanApplicantInput(input);
      // 로그인이 없어서 신청 문서를 읽을 수 없다. 취소 기록과 신청 삭제를 한 묶음으로 보내면
      // 규칙이 기록의 이름을 신청의 이름과 대조하고, 취소 마감 전인지 확인한다. 신청 인원수도 같은 묶음에서 1 내린다.
      // 환불 여부(refund)는 규칙이 신청의 입금 확인 여부로 정한다. 화면이 아는 쪽부터 보내 보고, 거절되면 다른 쪽으로 한 번 더 보낸다.
      const attempt = (refund: boolean) => runTransaction(getDb(), async (tx) => {
        const counter = await tx.get(counterRef(event));
        tx.set(doc(cancellationsRef(event), clean.studentId), { name: clean.name, studentId: clean.studentId, cancelledAt: serverTimestamp(), refund: refund ? 'requested' : 'none' });
        tx.delete(applicationRef(event.semester, event.id, clean.studentId));
        if (counter.exists() && counter.data().count > 0) tx.set(counterRef(event), { count: counter.data().count - 1, last: clean.studentId });
      });
      const denied = (error: unknown) => (error as { code?: string }).code === 'permission-denied';
      const first = paid === true;
      try {
        await attempt(first);
        return { refund: first };
      } catch (error) {
        if (!denied(error)) throw error;
      }
      try {
        await attempt(!first);
        return { refund: !first };
      } catch (error) {
        if (denied(error)) throw new Error(CANCEL_BLOCKED_MESSAGE);
        throw error;
      }
    },

    async myCancellation(event, studentId) {
      const snap = await getDoc(doc(cancellationsRef(event), studentId));
      return snap.exists() ? toCancellation(snap.id, snap.data()) : null;
    },

    async setRefunded(event, cancellation, done) {
      await updateDoc(doc(cancellationsRef(event), cancellation.id), { refund: done ? 'done' : 'requested', refundedAt: done ? new Date().toISOString() : '' });
    },

    async pendingRefunds() {
      return (await getCountFromServer(query(collectionGroup(getDb(), 'cancellations'), where('refund', '==', 'requested')))).data().count;
    },

    async appliedCount(event) {
      try {
        const count = (await getDoc(counterRef(event))).data()?.count;
        return typeof count === 'number' ? count : null;
      } catch {
        return null;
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
      // 환불 대기는 못 세어도 목록은 보여준다.
      const refunds = await pendingRefundsByEvent().catch(() => new Map<string, number>());
      return Promise.all(snap.docs.map(async (d) => {
        const event = toEvent(semester, d.id, d.data());
        const count = await getCountFromServer(applicationsRef(event));
        return { ...event, applied: count.data().count, refunds: refunds.get(event.id) ?? 0 };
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
      await syncCount({ semester, id: target.id });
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
      await deleteDoc(counterRef(event)).catch(() => {});
      await deleteDoc(eventRef(event.semester, event.id));
    },

    async listApplications(event) {
      const snap = await getDocs(applicationsRef(event));
      void syncCount(event, snap.size);
      return sortByOldest(snap.docs.map((d) => toApplication(event, d.id, d.data())));
    },

    async listCancellations(event) {
      const snap = await getDocs(cancellationsRef(event));
      return snap.docs
        .map((d) => toCancellation(d.id, d.data()))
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
      await syncCount(event);
    },

    async setPaid(application, paid) {
      await updateDoc(applicationRef(application.semester, application.eventId, application.id), { paid });
    },

    async setAttendance(application, attendance) {
      await updateDoc(applicationRef(application.semester, application.eventId, application.id), { attendance });
    },

    async removeApplication(application) {
      await deleteDoc(applicationRef(application.semester, application.eventId, application.id));
      await syncCount({ semester: application.semester, id: application.eventId });
    },
  };
}
