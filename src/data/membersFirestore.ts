// Firestore 구현.
//   semesters/{학기}                  학기 목록용 문서
//   semesters/{학기}/members/{학번}   부원. 문서 ID가 학번이라 같은 학기 안에서 학번이 겹칠 수 없다.
import { collection, deleteDoc, doc, getDocs, runTransaction, type DocumentData } from 'firebase/firestore';
import { getDb } from './firebase';
import { cleanMemberInput, currentSemester, DUPLICATE_MESSAGE, sortByName, type Member, type MemberStore } from './memberModel';

const semesterRef = (semester: string) => doc(getDb(), 'semesters', semester);
const membersRef = (semester: string) => collection(getDb(), 'semesters', semester, 'members');
const memberRef = (semester: string, studentId: string) => doc(getDb(), 'semesters', semester, 'members', studentId);

function toMember(semester: string, id: string, data: DocumentData): Member {
  return {
    id,
    semester,
    name: data.name ?? '',
    studentId: data.studentId ?? id,
    college: data.college ?? '',
    department: data.department ?? '',
    grade: data.grade ?? '',
    gender: data.gender ?? '',
    phone: data.phone ?? '',
    note: data.note ?? '',
    createdAt: data.createdAt ?? '',
    updatedAt: data.updatedAt ?? '',
  };
}

export function createFirestoreStore(): MemberStore {
  return {
    async list(semester) {
      const snap = await getDocs(membersRef(semester));
      return sortByName(snap.docs.map((d) => toMember(semester, d.id, d.data())));
    },

    async semesters() {
      const snap = await getDocs(collection(getDb(), 'semesters'));
      return [...new Set([currentSemester(), ...snap.docs.map((d) => d.id)])].sort().reverse();
    },

    async save(input) {
      const { semester, ...fields } = cleanMemberInput(input);
      const now = new Date().toISOString();
      const target = memberRef(semester, fields.studentId);

      return runTransaction(getDb(), async (tx) => {
        // 새 부원: 같은 학번 문서가 없을 때만 만든다.
        if (!input.id) {
          if ((await tx.get(target)).exists()) throw new Error(DUPLICATE_MESSAGE);
          const data = { ...fields, createdAt: now, updatedAt: now };
          tx.set(semesterRef(semester), { updatedAt: now }, { merge: true });
          tx.set(target, data);
          return toMember(semester, target.id, data);
        }

        const source = memberRef(semester, input.id);
        const old = await tx.get(source);
        if (!old.exists()) throw new Error('부원을 찾을 수 없습니다. 목록을 새로 불러와 주세요.');
        const data = { ...fields, createdAt: old.data().createdAt ?? now, updatedAt: now };

        // 학번이 바뀌면 문서 ID도 바뀌므로 새 문서로 옮긴다.
        if (source.id !== target.id) {
          if ((await tx.get(target)).exists()) throw new Error(DUPLICATE_MESSAGE);
          tx.delete(source);
        }
        tx.set(target, data);
        return toMember(semester, target.id, data);
      });
    },

    async remove(member) {
      await deleteDoc(memberRef(member.semester, member.id));
    },
  };
}
