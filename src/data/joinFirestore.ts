// Firestore 구현.
//   joinForms/{학기}                       신청 설정 (누구나 읽기, 운영진만 쓰기)
//   joinForms/{학기}/applications/{학번}   신청 (누구나 만들기, 운영진만 읽기·처리)
// 문서 ID가 학번이라 같은 학기에 같은 학번으로 두 번 신청할 수 없다.
import { collection, deleteDoc, doc, getCountFromServer, getDoc, getDocs, runTransaction, serverTimestamp, setDoc, updateDoc, type DocumentData } from 'firebase/firestore';
import { getDb, isPermissionDenied } from './firebase';
import {
  ALREADY_MEMBER_MESSAGE, APPLY_BLOCKED_MESSAGE, cleanApplicationInput, emptyForm, sortByOldest,
  type Application, type JoinStore,
} from './joinModel';

const formRef = (semester: string) => doc(getDb(), 'joinForms', semester);
const applicationsRef = (semester: string) => collection(getDb(), 'joinForms', semester, 'applications');
const applicationRef = (semester: string, studentId: string) => doc(getDb(), 'joinForms', semester, 'applications', studentId);

function toApplication(semester: string, id: string, data: DocumentData): Application {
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
    paid: data.paid === true,
    createdAt: data.createdAt?.toDate?.().toISOString() ?? '',
  };
}

export function createFirestoreJoinStore(): JoinStore {
  return {
    async getForm(semester) {
      const snap = await getDoc(formRef(semester));
      const data = snap.data();
      if (!data) return emptyForm(semester);
      return { semester, open: data.open === true, fee: data.fee ?? '', account: data.account ?? '', notice: data.notice ?? '' };
    },

    async apply(semester, input) {
      const clean = cleanApplicationInput(input);
      try {
        // 같은 학번 문서가 이미 있으면 수정 요청이 되어 규칙에서 거절된다.
        await setDoc(applicationRef(semester, clean.studentId), { ...clean, paid: false, createdAt: serverTimestamp() });
      } catch (error) {
        if (isPermissionDenied(error)) throw new Error(APPLY_BLOCKED_MESSAGE);
        throw error;
      }
    },

    async saveForm(form) {
      const { semester, ...fields } = form;
      await setDoc(formRef(semester), {
        open: fields.open,
        fee: fields.fee.trim(),
        account: fields.account.trim(),
        notice: fields.notice.trim(),
        updatedAt: new Date().toISOString(),
      });
    },

    async listApplications(semester) {
      const snap = await getDocs(applicationsRef(semester));
      return sortByOldest(snap.docs.map((d) => toApplication(semester, d.id, d.data())));
    },

    async countApplications(semester) {
      return (await getCountFromServer(applicationsRef(semester))).data().count;
    },

    async setPaid(application, paid) {
      await updateDoc(applicationRef(application.semester, application.id), { paid });
    },

    async accept(application) {
      const { semester, id } = application;
      const now = new Date().toISOString();
      const source = applicationRef(semester, id);
      const target = doc(getDb(), 'semesters', semester, 'members', id);

      await runTransaction(getDb(), async (tx) => {
        const current = await tx.get(source);
        if (!current.exists()) throw new Error('이미 처리된 신청입니다. 목록을 새로 불러와 주세요.');
        if ((await tx.get(target)).exists()) throw new Error(ALREADY_MEMBER_MESSAGE);
        const data = current.data();
        tx.set(doc(getDb(), 'semesters', semester), { updatedAt: now }, { merge: true });
        tx.set(target, {
          name: data.name, studentId: id, college: data.college ?? '', department: data.department, grade: data.grade ?? '', gender: data.gender ?? '', phone: data.phone, note: '',
          createdAt: now, updatedAt: now,
        });
        tx.delete(source);
      });
    },

    async reject(application) {
      await deleteDoc(applicationRef(application.semester, application.id));
    },
  };
}
