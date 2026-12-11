// Firestore 구현.
//   stock/{id}       재고 (운영진만 읽고 쓰기)
//   gear/{id}        대여 비품 (운영진과 부원이 읽기, 운영진만 고치기. 대여 중 수량은 대여·반납할 때만 바뀐다)
//   gearLoans/{id}   대여 기록 (운영진은 전체, 부원은 자기 것만)
import {
  collection, deleteDoc, doc, getDoc, getDocs, limit, onSnapshot, orderBy, query, runTransaction, serverTimestamp, setDoc, updateDoc, where,
  type DocumentData, type QueryDocumentSnapshot,
} from 'firebase/firestore';
import { getDb } from './firebase';
import {
  availableOf, cleanBorrowInput, cleanGearInput, cleanStockInput, IN_USE_MESSAGE, LOAN_BLOCKED_MESSAGE, NOT_AVAILABLE_MESSAGE, NOT_LENDABLE_MESSAGE,
  sortGear, sortLoans, sortStock,
  type EquipmentStore, type GearItem, type GearLoan, type StockItem,
} from './equipmentModel';

const stockRef = () => collection(getDb(), 'stock');
const gearRef = () => collection(getDb(), 'gear');
const loansRef = () => collection(getDb(), 'gearLoans');

function toStock(id: string, data: DocumentData): StockItem {
  return {
    id,
    name: data.name ?? '',
    category: data.category ?? '기타 재료',
    unit: data.unit ?? '개',
    quantity: data.quantity ?? 0,
    size: data.size ?? 0,
    minimum: data.minimum ?? 0,
    note: data.note ?? '',
    createdAt: data.createdAt ?? '',
    updatedAt: data.updatedAt ?? '',
  };
}

function toGear(id: string, data: DocumentData): GearItem {
  return {
    id,
    name: data.name ?? '',
    quantity: data.quantity ?? 1,
    location: data.location ?? '',
    description: data.description ?? '',
    precautions: data.precautions ?? '',
    photo: data.photo ?? '',
    lendable: data.lendable !== false,
    borrowed: data.borrowed ?? 0,
    createdAt: data.createdAt ?? '',
    updatedAt: data.updatedAt ?? '',
  };
}

// 방금 쓴 기록은 서버 시각이 아직 없으므로 기기 시각으로 어림한 값을 쓴다.
function toLoan(d: QueryDocumentSnapshot): GearLoan {
  const data = d.data({ serverTimestamps: 'estimate' });
  return {
    id: d.id,
    gearId: data.gearId ?? '',
    gearName: data.gearName ?? '',
    quantity: data.quantity ?? 1,
    studentId: data.studentId ?? '',
    name: data.name ?? '',
    semester: data.semester ?? '',
    note: data.note ?? '',
    dueDate: data.dueDate ?? '',
    status: data.status === 'returned' ? 'returned' : 'borrowed',
    lentBy: data.lentBy === 'staff' ? 'staff' : 'member',
    returnedBy: data.returnedBy ?? '',
    borrowedAt: data.borrowedAt?.toDate?.().toISOString() ?? '',
    returnedAt: data.returnedAt?.toDate?.().toISOString() ?? '',
  };
}

// 규칙이 거절한 대여·반납은 화면에 보여줄 문장으로 바꾼다.
async function guarded(action: () => Promise<void>) {
  try {
    await action();
  } catch (error) {
    if ((error as { code?: string }).code === 'permission-denied') throw new Error(LOAN_BLOCKED_MESSAGE);
    throw error;
  }
}

export function createFirestoreEquipmentStore(): EquipmentStore {
  return {
    async listStock() {
      const snap = await getDocs(stockRef());
      return sortStock(snap.docs.map((d) => toStock(d.id, d.data())));
    },
    async saveStock(input) {
      const fields = cleanStockInput(input);
      const now = new Date().toISOString();
      const target = input.id ? doc(stockRef(), input.id) : doc(stockRef());
      const old = input.id ? (await getDoc(target)).data() : undefined;
      if (input.id && !old) throw new Error('이미 삭제된 품목입니다. 목록을 새로 불러와 주세요.');
      const data = { ...fields, createdAt: old?.createdAt ?? now, updatedAt: now };
      await setDoc(target, data);
      return toStock(target.id, data);
    },
    async removeStock(item) {
      await deleteDoc(doc(stockRef(), item.id));
    },

    async listGear() {
      const snap = await getDocs(gearRef());
      return sortGear(snap.docs.map((d) => toGear(d.id, d.data())));
    },
    async saveGear(input) {
      const fields = cleanGearInput(input);
      const now = new Date().toISOString();
      if (!input.id) {
        const target = doc(gearRef());
        const data = { ...fields, borrowed: 0, createdAt: now, updatedAt: now };
        await setDoc(target, data);
        return toGear(target.id, data);
      }
      // 고칠 때는 대여 중 수량을 건드리지 않도록 바뀐 칸만 보낸다.
      const target = doc(gearRef(), input.id);
      const old = (await getDoc(target)).data();
      if (!old) throw new Error('이미 삭제된 비품입니다. 목록을 새로 불러와 주세요.');
      if (fields.quantity < (old.borrowed ?? 0)) throw new Error(`지금 ${old.borrowed}개가 대여 중이라 보유 수량을 그보다 적게 할 수 없습니다.`);
      await updateDoc(target, { ...fields, updatedAt: now });
      return toGear(target.id, { ...old, ...fields, updatedAt: now });
    },
    async removeGear(item) {
      const target = doc(gearRef(), item.id);
      if (((await getDoc(target)).data()?.borrowed ?? 0) > 0) throw new Error(IN_USE_MESSAGE);
      await deleteDoc(target);
    },

    watchGear(onData, onError) {
      return onSnapshot(gearRef(), (snap) => onData(sortGear(snap.docs.map((d) => toGear(d.id, d.data())))), onError);
    },
    watchLoans(onData, onError) {
      return onSnapshot(query(loansRef(), orderBy('borrowedAt', 'desc'), limit(300)), (snap) => onData(sortLoans(snap.docs.map(toLoan))), onError);
    },
    watchMyLoans(studentId, onData, onError) {
      return onSnapshot(query(loansRef(), where('studentId', '==', studentId)), (snap) => onData(sortLoans(snap.docs.map(toLoan))), onError);
    },

    // 대여 기록을 만들면서 비품의 대여 중 수량을 함께 올린다. 둘은 한 묶음으로만 바뀌고,
    // 규칙이 비품의 lastChange에 적힌 기록 번호로 둘이 짝이 맞는지 확인한다.
    borrow(input) {
      const clean = cleanBorrowInput(input);
      const gearDoc = doc(gearRef(), input.gear.id);
      const loanDoc = doc(loansRef());
      return guarded(() => runTransaction(getDb(), async (tx) => {
        const snap = await tx.get(gearDoc);
        if (!snap.exists()) throw new Error(NOT_LENDABLE_MESSAGE);
        const gear = toGear(snap.id, snap.data());
        if (!gear.lendable && input.by === 'member') throw new Error(NOT_LENDABLE_MESSAGE);
        if (availableOf(gear) < clean.quantity) throw new Error(NOT_AVAILABLE_MESSAGE);
        tx.set(loanDoc, {
          gearId: gear.id, gearName: gear.name, ...clean,
          studentId: input.borrower.studentId, name: input.borrower.name, semester: input.borrower.semester,
          status: 'borrowed', lentBy: input.by, returnedBy: '', borrowedAt: serverTimestamp(), returnedAt: null,
        });
        tx.update(gearDoc, { borrowed: gear.borrowed + clean.quantity, lastChange: `${loanDoc.id}:borrow` });
      }));
    },

    returnLoan(loan, by) {
      const gearDoc = doc(gearRef(), loan.gearId);
      const loanDoc = doc(loansRef(), loan.id);
      return guarded(() => runTransaction(getDb(), async (tx) => {
        const current = (await tx.get(loanDoc)).data();
        if (!current || current.status !== 'borrowed') return; // 이미 반납 처리된 기록
        const gear = (await tx.get(gearDoc)).data();
        tx.update(loanDoc, { status: 'returned', returnedAt: serverTimestamp(), returnedBy: by });
        tx.update(gearDoc, { borrowed: Math.max(0, (gear?.borrowed ?? 0) - current.quantity), lastChange: `${loanDoc.id}:return` });
      }));
    },

    async removeLoan(loan) {
      await deleteDoc(doc(loansRef(), loan.id));
    },
  };
}
