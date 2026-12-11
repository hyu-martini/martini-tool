// Firestore 구현.
//   semesters/{학기}/meetings/{회의}   회의록 (운영진만 읽기·쓰기)
//   semesters/{학기}/meetingStaff/list  출석을 기록할 운영진 명단 (운영진만 읽기·쓰기)
import { collection, deleteDoc, doc, getDoc, getDocs, setDoc, updateDoc, type DocumentData } from 'firebase/firestore';
import { getDb } from './firebase';
import { cleanMeetingFields, cleanStudentIds, newMeetingFields, sortMeetings, type Meeting, type MeetingStore } from './meetingModel';

const meetingsRef = (semester: string) => collection(getDb(), 'semesters', semester, 'meetings');
const meetingRef = (semester: string, id: string) => doc(getDb(), 'semesters', semester, 'meetings', id);
const staffRef = (semester: string) => doc(getDb(), 'semesters', semester, 'meetingStaff', 'list');

function toMeeting(semester: string, id: string, data: DocumentData): Meeting {
  return {
    id,
    semester,
    title: data.title ?? '',
    heldAt: data.heldAt ?? 0,
    body: data.body ?? '',
    attendees: Array.isArray(data.attendees) ? data.attendees : [],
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
      const data = { ...newMeetingFields(), createdAt: now, updatedAt: now };
      await setDoc(target, data);
      return toMeeting(semester, target.id, data);
    },

    async save(meeting, fields) {
      // 지워진 회의록이면 실패한다. 다시 만들어지지 않게 고치기만 한다.
      await updateDoc(meetingRef(meeting.semester, meeting.id), { ...cleanMeetingFields(fields), updatedAt: new Date().toISOString() });
    },

    async remove(meeting) {
      await deleteDoc(meetingRef(meeting.semester, meeting.id));
    },

    async staff(semester) {
      const data = (await getDoc(staffRef(semester))).data();
      return Array.isArray(data?.studentIds) ? data.studentIds : [];
    },

    async saveStaff(semester, studentIds) {
      await setDoc(staffRef(semester), { studentIds: cleanStudentIds(studentIds), updatedAt: new Date().toISOString() });
    },
  };
}
