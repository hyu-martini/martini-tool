// Firestore 구현.
//   accounts/{id}   입금 계좌 (운영진은 읽기, 관리자만 쓰기)
import { collection, deleteDoc, doc, getDocs, writeBatch, type DocumentData } from 'firebase/firestore';
import { getDb } from './firebase';
import { cleanAccountInput, sortAccounts, type Account, type AccountStore } from './accountModel';

const accountsRef = () => collection(getDb(), 'accounts');

function toAccount(id: string, data: DocumentData): Account {
  return {
    id,
    bank: data.bank ?? '',
    number: data.number ?? '',
    holder: data.holder ?? '',
    memo: data.memo ?? '',
    isDefault: data.isDefault === true,
    createdAt: data.createdAt ?? '',
    updatedAt: data.updatedAt ?? '',
  };
}

export function createFirestoreAccountStore(): AccountStore {
  async function list() {
    const snap = await getDocs(accountsRef());
    return sortAccounts(snap.docs.map((d) => toAccount(d.id, d.data())));
  }

  return {
    list,

    async save(input) {
      const fields = cleanAccountInput(input);
      const now = new Date().toISOString();
      const existing = await list();
      const old = existing.find((a) => a.id === input.id);
      const target = input.id ? doc(accountsRef(), input.id) : doc(accountsRef());
      // 처음 등록하는 계좌는 자동으로 기본 계좌가 된다.
      const data = { ...fields, isDefault: fields.isDefault || existing.length === 0, createdAt: old?.createdAt || now, updatedAt: now };

      const batch = writeBatch(getDb());
      batch.set(target, data);
      // 기본 계좌는 하나만 둔다.
      if (data.isDefault) {
        for (const other of existing) {
          if (other.id !== target.id && other.isDefault) batch.update(doc(accountsRef(), other.id), { isDefault: false, updatedAt: now });
        }
      }
      await batch.commit();
      return toAccount(target.id, data);
    },

    async remove(account) {
      await deleteDoc(doc(accountsRef(), account.id));
    },
  };
}
