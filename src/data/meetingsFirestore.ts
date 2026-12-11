// Firestore 구현.
//   semesters/{학기}/meetings/{회의}   회의록 (운영진만 읽기·쓰기)
//   admins/{uid}                       출석 칸의 운영진 명단은 여기서 읽는다 (직책을 받은 계정만, 관리자 계정 제외)
import { collection, deleteDoc, doc, getDoc, getDocs, setDoc, updateDoc, type DocumentData } from 'firebase/firestore';
import { getDb } from './firebase';
import { cleanMeetingFields, newMeetingFields, sortMeetings, toMeetingStaff, type Meeting, type MeetingStore } from './meetingModel';

const meetingsRef = (semester: string) => collection(getDb(), 'semesters', semester, 'meetings');
const meetingRef = (semester: string, id: string) => doc(getDb(), 'semesters', semester, 'meetings', id);

function toMeeting(semester: string, id: string, data: DocumentData): Meeting {
  return {
    id,
    semester,
    title: data.title ?? '',
    heldAt: data.heldAt ?? 0,
    body: data.body ?? '',
    attendees: Array.isArray(data.attendees) ? data.attendees : [],
    lockedAt: typeof data.lockedAt === 'string' ? data.lockedAt : '',
    createdAt: data.createdAt ?? '',
    updatedAt: data.updatedAt ?? '',
  };
}

export function createFirestoreMeetingStore(): MeetingStore {
  return {
    async list(semester) {
      const snap = await getDocs(meetingsRef(semester));
      return sortMeetings(snap.docs.map((d) => toMeeting(semester, d.id, d.data())));
    },

    async get(semester, id) {
      const snap = await getDoc(meetingRef(semester, id));
      return snap.exists() ? toMeeting(semester, snap.id, snap.data()) : null;
    },

    async create(semester) {
      const now = new Date().toISOString();
      const target = doc(meetingsRef(semester));
      const data = { ...newMeetingFields(), lockedAt: '', createdAt: now, updatedAt: now };
      await setDoc(target, data);
      return toMeeting(semester, target.id, data);
    },

    async save(meeting, fields) {
      // 지워진 회의록이면 실패한다. 다시 만들어지지 않게 고치기만 한다.
      await updateDoc(meetingRef(meeting.semester, meeting.id), { ...cleanMeetingFields(fields), updatedAt: new Date().toISOString() });
    },

    async finalize(meeting, fields) {
      // 이미 완료한 회의록이면 규칙이 막는다.
      const now = new Date().toISOString();
      await updateDoc(meetingRef(meeting.semester, meeting.id), { ...cleanMeetingFields(fields), lockedAt: now, updatedAt: now });
      return now;
    },

    async reopen(meeting) {
      await updateDoc(meetingRef(meeting.semester, meeting.id), { lockedAt: '', updatedAt: new Date().toISOString() });
    },

    async remove(meeting) {
      await deleteDoc(meetingRef(meeting.semester, meeting.id));
    },

    async staff() {
      const snap = await getDocs(collection(getDb(), 'admins'));
      return toMeetingStaff(snap.docs.map((d) => {
        const data = d.data();
        return {
          uid: d.id,
          level: data.level === 'admin' ? 'admin' : 'staff',
          title: typeof data.title === 'string' ? data.title : '',
          name: typeof data.name === 'string' ? data.name : '',
          email: typeof data.email === 'string' ? data.email : '',
        };
      }));
    },
  };
}
