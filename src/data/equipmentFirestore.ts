// Firestore 구현.
//   stock/{id}   재고 (운영진만 읽고 쓰기)
//   gear/{id}    대여 비품 (운영진만 읽고 쓰기)
import { collection, deleteDoc, doc, getDoc, getDocs, setDoc, type DocumentData } from 'firebase/firestore';
import { getDb } from './firebase';
import {
  cleanGearInput, cleanStockInput, sortGear, sortStock,
  type EquipmentStore, type GearItem, type StockItem,
} from './equipmentModel';

const stockRef = () => collection(getDb(), 'stock');
const gearRef = () => collection(getDb(), 'gear');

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
    createdAt: data.createdAt ?? '',
    updatedAt: data.updatedAt ?? '',
  };
}

export function createFirestoreEquipmentStore(): EquipmentStore {
  // 새로 만들 때는 새 문서 번호를, 고칠 때는 처음 만든 시각을 그대로 둔다.
  async function write<T>(target: ReturnType<typeof doc>, fields: object, isNew: boolean, convert: (id: string, data: DocumentData) => T): Promise<T> {
    const now = new Date().toISOString();
    const old = isNew ? undefined : (await getDoc(target)).data();
    if (!isNew && !old) throw new Error('이미 삭제된 품목입니다. 목록을 새로 불러와 주세요.');
    const data = { ...fields, createdAt: old?.createdAt ?? now, updatedAt: now };
    await setDoc(target, data);
    return convert(target.id, data);
  }

  return {
    async listStock() {
      const snap = await getDocs(stockRef());
      return sortStock(snap.docs.map((d) => toStock(d.id, d.data())));
    },
    saveStock(input) {
      return write(input.id ? doc(stockRef(), input.id) : doc(stockRef()), cleanStockInput(input), !input.id, toStock);
    },
    async removeStock(item) {
      await deleteDoc(doc(stockRef(), item.id));
    },
    async listGear() {
      const snap = await getDocs(gearRef());
      return sortGear(snap.docs.map((d) => toGear(d.id, d.data())));
    },
    saveGear(input) {
      return write(input.id ? doc(gearRef(), input.id) : doc(gearRef()), cleanGearInput(input), !input.id, toGear);
    },
    async removeGear(item) {
      await deleteDoc(doc(gearRef(), item.id));
    },
  };
}
