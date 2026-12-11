// firestore.rules가 직책별로 되는 일과 안 되는 일을 제대로 가르는지 검사한다.
// Firestore 에뮬레이터에서 돈다 (Java 필요). 실행: npm run test:rules
// 계정: 관리자 계정(root), 회장(pres), 부회장(vice), 운영진(staff), 승인 대기(waiting), 부원(member, 익명 로그인), 로그인 안 함(anon)
import { readFileSync } from 'node:fs';
import { after, before, beforeEach, describe, test } from 'node:test';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, serverTimestamp, setDoc, setLogLevel, updateDoc, writeBatch } from 'firebase/firestore';

// 거절되는지 보는 검사가 많아서, 거절될 때마다 찍히는 경고는 끈다.
setLogLevel('silent');

const SEMESTER = '2026-2';
const PAST = '2026-1';
const NOW = '2026-12-12T00:00:00.000Z';

let env;
before(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-martini', firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
});
after(async () => { await env.cleanup(); });

const staffDoc = (title, name = '') => ({ level: 'staff', title, name, email: `${title}@example.com`, updatedAt: NOW });
const meeting = (lockedAt = '') => ({ title: '정기 회의', heldAt: 1796947200000, body: '안건', attendees: [], lockedAt, createdAt: NOW, updatedAt: NOW });
const memberDoc = (studentId, name) => ({ name, studentId, college: '', department: '', grade: '', gender: '', phone: '', note: '', createdAt: NOW, updatedAt: NOW });

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'admins/root'), { level: 'admin', name: '', email: 'root@example.com' });
    await setDoc(doc(db, 'admins/pres'), staffDoc('회장'));
    await setDoc(doc(db, 'admins/vice'), staffDoc('부회장'));
    await setDoc(doc(db, 'admins/staff'), staffDoc('운영진'));
    await setDoc(doc(db, 'admins/staff2'), staffDoc('운영진'));
    await setDoc(doc(db, 'users/waiting'), { email: 'waiting@example.com', lastLoginAt: NOW });
    await setDoc(doc(db, `semesters/${SEMESTER}/members/2024000001`), memberDoc('2024000001', '박서연'));
    await setDoc(doc(db, 'memberSessions/member'), { semester: SEMESTER, studentId: '2024000001', name: '박서연', createdAt: NOW });
    await setDoc(doc(db, `semesters/${SEMESTER}/meetings/open`), meeting());
    await setDoc(doc(db, `semesters/${SEMESTER}/meetings/locked`), meeting(NOW));
    await setDoc(doc(db, `joinForms/${SEMESTER}`), { open: true, fee: '20,000원', account: '', notice: '', updatedAt: NOW });
    await setDoc(doc(db, `joinForms/${SEMESTER}/applications/2025000009`), { name: '신청자', studentId: '2025000009', college: '공학대학', department: '기계공학과', grade: '1학년', gender: '남성', phone: '01000000009', paid: false, createdAt: NOW });
    await setDoc(doc(db, 'settings/club'), { semester: SEMESTER, updatedAt: NOW });
  });
});

// 계정별 데이터베이스 연결
const as = (uid) => env.authenticatedContext(uid, { email: `${uid}@example.com` }).firestore();
const asMember = () => env.authenticatedContext('member', { firebase: { sign_in_provider: 'anonymous' } }).firestore();
const asAnon = () => env.unauthenticatedContext().firestore();

describe('운영진 권한 (admins)', () => {
  test('운영진은 명단을 읽고, 부원과 로그인하지 않은 사람은 못 읽는다', async () => {
    await assertSucceeds(getDocs(collection(as('staff'), 'admins')));
    await assertFails(getDocs(collection(asMember(), 'admins')));
    await assertFails(getDocs(collection(asAnon(), 'admins')));
  });

  test('직책이 운영진인 계정은 직책을 주지 못한다', async () => {
    await assertFails(setDoc(doc(as('staff'), 'admins/waiting'), staffDoc('운영진')));
  });

  test('부회장은 운영진·부회장 직책을 줄 수 있다', async () => {
    await assertSucceeds(setDoc(doc(as('vice'), 'admins/waiting'), staffDoc('운영진')));
    await assertSucceeds(setDoc(doc(as('vice'), 'admins/staff'), staffDoc('부회장')));
  });

  test('부회장은 회장을 정하지 못하고, 회장의 직책도 바꾸지 못한다', async () => {
    await assertFails(setDoc(doc(as('vice'), 'admins/staff'), staffDoc('회장')));
    await assertFails(setDoc(doc(as('vice'), 'admins/waiting'), staffDoc('회장')));
    await assertFails(setDoc(doc(as('vice'), 'admins/pres'), staffDoc('운영진')));
  });

  test('회장과 관리자 계정은 회장을 정할 수 있다', async () => {
    await assertSucceeds(setDoc(doc(as('pres'), 'admins/staff'), staffDoc('회장')));
    await assertSucceeds(setDoc(doc(as('root'), 'admins/staff2'), staffDoc('회장')));
    await assertSucceeds(setDoc(doc(as('root'), 'admins/pres'), staffDoc('운영진')));
  });

  test('계정 삭제: 부회장과 운영진은 못 하고, 회장과 관리자 계정은 한다', async () => {
    await assertFails(deleteDoc(doc(as('vice'), 'admins/staff')));
    await assertFails(deleteDoc(doc(as('staff'), 'admins/staff2')));
    await assertSucceeds(deleteDoc(doc(as('pres'), 'admins/staff')));
    await assertSucceeds(deleteDoc(doc(as('root'), 'admins/pres')));
  });

  test('자기 자신과 관리자 계정은 누구도 지우지 못한다', async () => {
    await assertFails(deleteDoc(doc(as('pres'), 'admins/pres')));
    await assertFails(deleteDoc(doc(as('pres'), 'admins/root')));
    await assertFails(deleteDoc(doc(as('root'), 'admins/root')));
  });

  test('관리자 계정은 이름만 바뀐다', async () => {
    await assertSucceeds(updateDoc(doc(as('pres'), 'admins/root'), { name: '개발자', updatedAt: NOW }));
    await assertFails(updateDoc(doc(as('pres'), 'admins/root'), { level: 'staff', title: '운영진' }));
    await assertFails(setDoc(doc(as('root'), 'admins/waiting'), { level: 'admin', name: '', email: 'x@example.com' }));
  });
});

describe('승인 대기 (users)', () => {
  test('로그인한 계정은 자기 기록을 남기고, 익명으로 들어온 부원은 못 남긴다', async () => {
    await assertSucceeds(setDoc(doc(as('newcomer'), 'users/newcomer'), { email: 'newcomer@example.com', lastLoginAt: NOW }));
    await assertFails(setDoc(doc(asMember(), 'users/member'), { email: '', lastLoginAt: NOW }));
  });

  test('승인 대기 삭제는 회장·부회장·관리자 계정만 한다', async () => {
    await assertFails(deleteDoc(doc(as('staff'), 'users/waiting')));
    await assertSucceeds(deleteDoc(doc(as('vice'), 'users/waiting')));
  });
});

describe('회의록 (meetings)', () => {
  const path = (id) => `semesters/${SEMESTER}/meetings/${id}`;

  test('운영진은 쓰고 고치고 작성 완료한다', async () => {
    await assertSucceeds(setDoc(doc(as('staff'), path('new')), meeting()));
    await assertSucceeds(updateDoc(doc(as('staff'), path('open')), { body: '고침', updatedAt: NOW }));
    await assertSucceeds(updateDoc(doc(as('staff'), path('open')), { lockedAt: NOW, updatedAt: NOW }));
  });

  test('작성 완료한 회의록은 누구도 고치지 못한다', async () => {
    await assertFails(updateDoc(doc(as('staff'), path('locked')), { body: '고침', updatedAt: NOW }));
    await assertFails(updateDoc(doc(as('pres'), path('locked')), { body: '고침', updatedAt: NOW }));
    await assertFails(updateDoc(doc(as('root'), path('locked')), { title: '바꿈', updatedAt: NOW }));
  });

  test('다시 열기는 회장과 관리자 계정만 하고, 잠금만 풀 수 있다', async () => {
    await assertFails(updateDoc(doc(as('staff'), path('locked')), { lockedAt: '', updatedAt: NOW }));
    await assertFails(updateDoc(doc(as('vice'), path('locked')), { lockedAt: '', updatedAt: NOW }));
    await assertFails(updateDoc(doc(as('pres'), path('locked')), { lockedAt: '', body: '몰래 고침', updatedAt: NOW }));
    await assertSucceeds(updateDoc(doc(as('pres'), path('locked')), { lockedAt: '', updatedAt: NOW }));
  });

  test('삭제는 회장·부회장·관리자 계정만 한다', async () => {
    await assertFails(deleteDoc(doc(as('staff'), path('open'))));
    await assertSucceeds(deleteDoc(doc(as('vice'), path('open'))));
    await assertSucceeds(deleteDoc(doc(as('pres'), path('locked'))));
  });

  test('부원과 로그인하지 않은 사람은 읽지 못한다', async () => {
    await assertFails(getDoc(doc(asMember(), path('open'))));
    await assertFails(getDoc(doc(asAnon(), path('open'))));
  });
});

describe('명부와 가입 신청', () => {
  test('명부는 운영진만 읽는다', async () => {
    await assertSucceeds(getDocs(collection(as('staff'), `semesters/${SEMESTER}/members`)));
    await assertFails(getDocs(collection(asMember(), `semesters/${SEMESTER}/members`)));
    await assertFails(getDoc(doc(asAnon(), `semesters/${SEMESTER}/members/2024000001`)));
  });

  test('가입 신청은 누구나 정해진 형식으로 한 번 낼 수 있다', async () => {
    const application = { name: '새내기', studentId: '2026000010', college: '공학대학', department: '기계공학과', grade: '1학년', gender: '여성', phone: '01000000010', paid: false, createdAt: serverTimestamp() };
    await assertSucceeds(setDoc(doc(asAnon(), `joinForms/${SEMESTER}/applications/2026000010`), application));
    await assertFails(setDoc(doc(asAnon(), `joinForms/${SEMESTER}/applications/2026000011`), { ...application, studentId: '2026000011', paid: true }));
    await assertFails(setDoc(doc(asAnon(), `joinForms/${SEMESTER}/applications/2025000009`), { ...application, studentId: '2025000009' }));
  });

  test('가입 신청 목록은 회장·부회장·관리자 계정만 본다', async () => {
    await assertFails(getDocs(collection(as('staff'), `joinForms/${SEMESTER}/applications`)));
    await assertSucceeds(getDocs(collection(as('vice'), `joinForms/${SEMESTER}/applications`)));
    await assertFails(getDocs(collection(asAnon(), `joinForms/${SEMESTER}/applications`)));
  });
});

describe('지난 학기 개인정보 파기', () => {
  // src/data/purge.ts가 하는 것과 같은 방식: 한 묶음에 400개씩 지운다.
  test('부회장이 명부·가입 신청·행사 신청을 400개 묶음으로 지울 수 있다', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      const batch = writeBatch(db);
      for (let i = 0; i < 200; i += 1) {
        const id = String(2020000000 + i);
        batch.set(doc(db, `semesters/${PAST}/members/${id}`), memberDoc(id, `부원${i}`));
      }
      for (let i = 0; i < 100; i += 1) {
        const id = String(2021000000 + i);
        batch.set(doc(db, `joinForms/${PAST}/applications/${id}`), { name: `신청${i}`, studentId: id, paid: false, createdAt: NOW });
        batch.set(doc(db, `semesters/${PAST}/events/class/applications/${id}`), { name: `신청${i}`, studentId: id, paid: false, attendance: 'unchecked', createdAt: NOW });
      }
      batch.set(doc(db, `semesters/${PAST}/events/class/counters/applied`), { count: 100, last: '2021000099' });
      await batch.commit();
    });

    const db = as('vice');
    const [members, applications, eventApplications] = await Promise.all([
      getDocs(collection(db, `semesters/${PAST}/members`)),
      getDocs(collection(db, `joinForms/${PAST}/applications`)),
      getDocs(collection(db, `semesters/${PAST}/events/class/applications`)),
    ]);
    const batch = writeBatch(db);
    for (const snap of [...members.docs, ...applications.docs, ...eventApplications.docs]) batch.delete(snap.ref);
    await assertSucceeds(batch.commit());
    await assertSucceeds(setDoc(doc(db, `semesters/${PAST}/events/class/counters/applied`), { count: 0, last: '' }));
    const left = await getDocs(collection(db, `semesters/${PAST}/members`));
    if (left.size !== 0) throw new Error(`부원 ${left.size}명이 남았다`);
  });

  test('직책이 운영진인 계정은 가입 신청을 지우지 못한다', async () => {
    await assertFails(deleteDoc(doc(as('staff'), `joinForms/${SEMESTER}/applications/2025000009`)));
  });
});

describe('설정, 변경 이력, 그 밖의 경로', () => {
  test('학기는 회장·부회장·관리자 계정만 바꾸고, 로그인한 누구나 읽는다', async () => {
    await assertFails(setDoc(doc(as('staff'), 'settings/club'), { semester: '2027-1', updatedAt: NOW }));
    await assertSucceeds(setDoc(doc(as('vice'), 'settings/club'), { semester: '2027-1', updatedAt: NOW }));
    await assertSucceeds(getDoc(doc(asMember(), 'settings/club')));
    await assertFails(getDoc(doc(asAnon(), 'settings/club')));
  });

  test('변경 이력은 운영진이 자기 이름으로만 남기고, 고치거나 지울 수 없다', async () => {
    const entry = { at: serverTimestamp(), uid: 'staff', actor: '운영진', area: '명부', text: '부원 추가' };
    await assertSucceeds(setDoc(doc(as('staff'), 'activity/one'), entry));
    await assertFails(setDoc(doc(as('staff'), 'activity/two'), { ...entry, uid: 'pres' }));
    await assertFails(updateDoc(doc(as('root'), 'activity/one'), { text: '고침' }));
    await assertFails(deleteDoc(doc(as('root'), 'activity/one')));
    await assertFails(getDocs(collection(as('staff'), 'activity')));
    await assertSucceeds(getDocs(collection(as('vice'), 'activity')));
  });

  test('정해 두지 않은 경로는 관리자 계정도 쓰지 못한다', async () => {
    await assertFails(setDoc(doc(as('root'), 'anything/else'), { a: 1 }));
    await assertFails(getDoc(doc(as('root'), 'anything/else')));
  });
});
