// Firestore 구현.
//   users/{uid}    로그인한 계정이 스스로 남기는 기록 (이메일, 마지막 로그인)
//   admins/{uid}   권한. 문서가 있으면 앱을 쓸 수 있다. title이 직책이고, level이 'admin'이면 관리자 계정이다.
// 누가 무엇을 할 수 있는지는 firestore.rules가 강제한다.
import { collection, deleteDoc, doc, getDocs, updateDoc, writeBatch } from 'firebase/firestore';
import { getDb } from './firebase';
import { SINGLE_TITLES, sortAccounts, toTitle, type Account, type StaffStore } from './staffModel';

const adminRef = (uid: string) => doc(getDb(), 'admins', uid);

export function createFirestoreStaffStore(): StaffStore {
  return {
    async list() {
      const [users, admins] = await Promise.all([getDocs(collection(getDb(), 'users')), getDocs(collection(getDb(), 'admins'))]);
      const accounts = new Map<string, Account>();
      const adminIds = new Set(admins.docs.map((snap) => snap.id));
      for (const snap of users.docs) {
        const data = snap.data();
        // 이메일이 없는 기록은 운영진 계정이 아니다. 부원 로그인이 생기기 전의 화면이 부원(익명 로그인)을
        // 운영진 로그인으로 잘못 기록한 것이라 승인 대기에 보여주지 않는다. (지금은 규칙이 이런 기록을 막는다.)
        if (!data.email) {
          // 남아 있는 잘못된 기록은 관리자가 이 화면을 열 때 지운다. 권한이 있는 계정의 기록은 건드리지 않는다.
          // 지우지 못해도(관리자가 아니거나 연결 문제) 목록을 보여주는 데는 지장이 없다.
          if (!adminIds.has(snap.id)) void deleteDoc(snap.ref).catch(() => {});
          continue;
        }
        accounts.set(snap.id, { uid: snap.id, email: data.email, name: '', lastLoginAt: data.lastLoginAt ?? '', level: 'none', title: '' });
      }
      for (const snap of admins.docs) {
        const data = snap.data();
        const known = accounts.get(snap.id);
        accounts.set(snap.id, {
          uid: snap.id,
          email: known?.email || data.email || '',
          name: typeof data.name === 'string' ? data.name : '',
          lastLoginAt: known?.lastLoginAt ?? '',
          level: data.level === 'admin' ? 'admin' : 'staff',
          title: toTitle(data.level, data.title),
        });
      }
      return sortAccounts([...accounts.values()]);
    },

    async save(account, title, name, accounts) {
      const now = new Date().toISOString();
      const cleanName = name.trim();
      // 관리자 계정은 이름만 바꿀 수 있다.
      if (account.level === 'admin') {
        await updateDoc(adminRef(account.uid), { name: cleanName, updatedAt: now });
        return;
      }
      const batch = writeBatch(getDb());
      if (!title) {
        batch.delete(adminRef(account.uid));
      } else {
        batch.set(adminRef(account.uid), { level: 'staff', title, name: cleanName, email: account.email, updatedAt: now });
        // 회장·부회장은 한 사람만 맡는다. 맡고 있던 다른 계정은 운영진이 된다.
        if (SINGLE_TITLES.includes(title)) {
          for (const other of accounts) {
            if (other.uid !== account.uid && other.level === 'staff' && other.title === title) {
              batch.set(adminRef(other.uid), { level: 'staff', title: '운영진', name: other.name, email: other.email, updatedAt: now });
            }
          }
        }
      }
      await batch.commit();
    },

    async dismiss(account) {
      if (account.level !== 'none') throw new Error('승인 대기 계정만 지울 수 있습니다.');
      await deleteDoc(doc(getDb(), 'users', account.uid));
    },
  };
}
