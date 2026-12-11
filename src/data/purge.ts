// 지난 학기의 개인정보 파기.
// 가입 신청 동의문이 "해당 학기 종료 후 지체 없이 파기"를 약속하므로, 운영 설정에서 지난 학기를 골라 한 번에 지운다.
// 지우는 것: 그 학기의 부원 명부, 가입 신청, 행사 신청과 취소 기록 (이름·학번·학과·학년·성별·연락처가 들어 있는 자료).
// 남기는 것: 행사 자체, 회의록, 대여 기록, 빙고 기록 (대여 기록과 빙고 조원 배정에는 이름과 학번이 남는다).
// 지금 쓰는 학기와 달력상 이번 학기는 지울 수 없다. 회장·부회장과 관리자 계정만 할 수 있다 (보안 규칙).
import { collection, doc, getDocs, writeBatch, type DocumentReference } from 'firebase/firestore';
import { recordActivity } from './activity';
import { eventStore } from './events';
import { getDb } from './firebase';
import { isFirebaseConfigured } from './firebaseConfig';
import { joinStore } from './join';
import { currentSemester, memberStoreBase, semesterLabel } from './members';

export interface PurgeCounts {
  members: number; // 부원
  applications: number; // 가입 신청
  eventApplications: number; // 행사 신청과 취소 기록
}

export const purgeTotal = (counts: PurgeCounts) => counts.members + counts.applications + counts.eventApplications;

// 지울 수 있는 학기인지: 지금 쓰는 학기(active)와 달력상 이번 학기보다 앞선 학기만.
export function purgeable(semester: string, active: string): boolean {
  return /^\d{4}-[12]$/.test(semester) && semester < active && semester < currentSemester();
}

interface Found { counts: PurgeCounts; refs: DocumentReference[]; counters: DocumentReference[] }

// Firestore: 그 학기에서 지울 문서를 모두 찾는다.
async function findFirestore(semester: string): Promise<Found> {
  const db = getDb();
  const [members, applications, events] = await Promise.all([
    getDocs(collection(db, 'semesters', semester, 'members')),
    getDocs(collection(db, 'joinForms', semester, 'applications')),
    getDocs(collection(db, 'semesters', semester, 'events')),
  ]);
  const refs = [...members.docs, ...applications.docs].map((d) => d.ref);
  const counters: DocumentReference[] = [];
  let eventApplications = 0;
  for (const event of events.docs) {
    const [applied, cancelled] = await Promise.all([
      getDocs(collection(db, 'semesters', semester, 'events', event.id, 'applications')),
      getDocs(collection(db, 'semesters', semester, 'events', event.id, 'cancellations')),
    ]);
    eventApplications += applied.size + cancelled.size;
    refs.push(...applied.docs.map((d) => d.ref), ...cancelled.docs.map((d) => d.ref));
    // 신청을 지운 행사는 공개된 신청 인원수도 0으로 맞춘다.
    if (applied.size > 0) counters.push(doc(db, 'semesters', semester, 'events', event.id, 'counters', 'applied'));
  }
  return { counts: { members: members.size, applications: applications.size, eventApplications }, refs, counters };
}

// 브라우저 저장소(개발용): 화면 확인을 위해 같은 일을 저장소 기능으로 한다. 취소 기록은 지우는 기능이 없어 세지 않는다.
async function countLocal(semester: string): Promise<PurgeCounts> {
  const [members, applications, events] = await Promise.all([memberStoreBase.list(semester), joinStore.listApplications(semester), eventStore.list(semester)]);
  const applied = await Promise.all(events.map((event) => eventStore.listApplications(event)));
  return { members: members.length, applications: applications.length, eventApplications: applied.reduce((sum, rows) => sum + rows.length, 0) };
}

async function purgeLocal(semester: string): Promise<PurgeCounts> {
  const counts = await countLocal(semester);
  for (const event of await eventStore.list(semester)) {
    for (const application of await eventStore.listApplications(event)) await eventStore.removeApplication(application);
  }
  for (const application of await joinStore.listApplications(semester)) await joinStore.reject(application);
  for (const member of await memberStoreBase.list(semester)) await memberStoreBase.remove(member);
  return counts;
}

// 그 학기에 지울 자료가 얼마나 있는지.
export async function countPersonalData(semester: string): Promise<PurgeCounts> {
  return isFirebaseConfigured ? (await findFirestore(semester)).counts : countLocal(semester);
}

// 그 학기의 개인정보를 지운다. 되돌릴 수 없다. 지운 건수를 돌려준다.
export async function purgePersonalData(semester: string, active: string): Promise<PurgeCounts> {
  if (!purgeable(semester, active)) throw new Error('지난 학기의 자료만 파기할 수 있습니다.');
  let counts: PurgeCounts;
  if (isFirebaseConfigured) {
    const found = await findFirestore(semester);
    counts = found.counts;
    // 한 묶음에 넣을 수 있는 수에 한도가 있어 나눠서 지운다.
    for (let at = 0; at < found.refs.length; at += 400) {
      const batch = writeBatch(getDb());
      for (const ref of found.refs.slice(at, at + 400)) batch.delete(ref);
      await batch.commit();
    }
    for (let at = 0; at < found.counters.length; at += 400) {
      const batch = writeBatch(getDb());
      for (const ref of found.counters.slice(at, at + 400)) batch.set(ref, { count: 0, last: '' });
      await batch.commit();
    }
  } else {
    counts = await purgeLocal(semester);
  }
  recordActivity({ area: '설정', text: `${semesterLabel(semester)} 개인정보 파기 (부원 ${counts.members}명, 가입 신청 ${counts.applications}건, 행사 신청 ${counts.eventApplications}건)` });
  return counts;
}
