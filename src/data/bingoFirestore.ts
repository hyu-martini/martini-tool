// Firestore 구현.
//   bingos/{이벤트}                      판 설정 (운영진 읽기, 부원은 준비 중이 아닌 것만 읽기, 회장·부회장만 쓰기)
//   bingos/{이벤트}/records/{기록}        수행 기록 (운영진 읽기·쓰기, 부원 읽기)
//   bingos/{이벤트}/assignments/{학번}    조원 배정 (운영진 읽기, 부원은 자기 것만 읽기, 회장·부회장만 쓰기)
// 조원 배정을 판 설정에 넣지 않고 따로 둔 것은, 부원이 다른 조의 학번을 읽지 못하게 하기 위해서다.
import {
  collection, deleteDoc, doc, getDoc, getDocs, query, runTransaction, setDoc, where, writeBatch,
  type DocumentData,
} from 'firebase/firestore';
import { getDb, isPermissionDenied } from './firebase';
import {
  ALREADY_DONE_MESSAGE, cleanBingoInput, cleanRecordInput, sortRecords,
  type Bingo, type BingoAssignment, type BingoRecord, type BingoStore,
} from './bingoModel';

const bingosRef = () => collection(getDb(), 'bingos');
const bingoRef = (id: string) => doc(getDb(), 'bingos', id);
const recordsRef = (id: string) => collection(getDb(), 'bingos', id, 'records');
const assignmentsRef = (id: string) => collection(getDb(), 'bingos', id, 'assignments');

function toBingo(id: string, data: DocumentData): Bingo {
  return {
    id,
    semester: data.semester ?? '',
    title: data.title ?? '',
    description: data.description ?? '',
    status: data.status ?? 'draft',
    size: data.size ?? 4,
    cells: data.cells ?? [],
    allBonus: data.allBonus ?? 0,
    lineBonus: data.lineBonus ?? 0,
    extras: data.extras ?? [],
    teams: data.teams ?? [],
    createdAt: data.createdAt ?? '',
    updatedAt: data.updatedAt ?? '',
  };
}

function toRecord(id: string, data: DocumentData): BingoRecord {
  return {
    id,
    teamId: data.teamId ?? '',
    kind: data.kind ?? 'cell',
    itemId: data.itemId ?? '',
    all: data.all === true,
    doneAt: data.doneAt ?? '',
    note: data.note ?? '',
    by: data.by ?? '',
    createdAt: data.createdAt ?? '',
  };
}

// 한 번에 쓸 수 있는 양만큼 나눠 지운다.
async function deleteAll(refs: { ref: ReturnType<typeof doc> }[]) {
  for (let i = 0; i < refs.length; i += 400) {
    const batch = writeBatch(getDb());
    refs.slice(i, i + 400).forEach((d) => batch.delete(d.ref));
    await batch.commit();
  }
}

export function createFirestoreBingoStore(): BingoStore {
  return {
    async list() {
      const snap = await getDocs(bingosRef());
      return snap.docs.map((d) => toBingo(d.id, d.data())).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },

    async listForMember(semester) {
      // 규칙이 부원에게는 준비 중이 아닌 이벤트만 보여주므로, 같은 조건으로 물어야 거절되지 않는다.
      const snap = await getDocs(query(bingosRef(), where('status', 'in', ['open', 'closed'])));
      return snap.docs.map((d) => toBingo(d.id, d.data())).filter((b) => b.semester === semester).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },

    async get(id) {
      try {
        const snap = await getDoc(bingoRef(id));
        return snap.exists() ? toBingo(snap.id, snap.data()) : null;
      } catch (error) {
        // 부원에게는 없는 이벤트와 준비 중인 이벤트가 모두 권한 오류로 보인다.
        if (isPermissionDenied(error)) return null;
        throw error;
      }
    },

    async save(input) {
      const fields = cleanBingoInput(input);
      const now = new Date().toISOString();
      const target = input.id ? bingoRef(input.id) : doc(bingosRef());
      const old = input.id ? (await getDoc(target)).data() : undefined;
      if (input.id && !old) throw new Error('이벤트를 찾을 수 없습니다. 목록을 새로 불러와 주세요.');
      const data = { ...fields, createdAt: old?.createdAt ?? now, updatedAt: now };
      await setDoc(target, data);
      return toBingo(target.id, data);
    },

    async remove(bingo) {
      // 하위 기록과 조원 배정은 판 문서를 지워도 남으므로 먼저 지운다.
      await deleteAll([...(await getDocs(recordsRef(bingo.id))).docs, ...(await getDocs(assignmentsRef(bingo.id))).docs]);
      await deleteDoc(bingoRef(bingo.id));
    },

    async records(bingoId) {
      const snap = await getDocs(recordsRef(bingoId));
      return sortRecords(snap.docs.map((d) => toRecord(d.id, d.data())));
    },

    async saveRecord(bingo, input, by) {
      const { id, ...fields } = cleanRecordInput(bingo, input);
      const target = doc(recordsRef(bingo.id), id);
      await runTransaction(getDb(), async (tx) => {
        const old = await tx.get(target);
        // 새로 기록하는데 이미 있으면(다른 운영진이 먼저 기록함) 덮어쓰지 않고 알린다.
        if (!input.id && old.exists()) throw new Error(ALREADY_DONE_MESSAGE);
        if (input.id && !old.exists()) throw new Error('기록을 찾을 수 없습니다. 새로 불러와 주세요.');
        tx.set(target, { ...fields, by: old.data()?.by ?? by, createdAt: old.data()?.createdAt ?? new Date().toISOString() });
      });
    },

    async removeRecord(bingo, record) {
      await deleteDoc(doc(recordsRef(bingo.id), record.id));
    },

    async assignments(bingoId) {
      const snap = await getDocs(assignmentsRef(bingoId));
      return snap.docs.map((d): BingoAssignment => ({ studentId: d.id, name: d.data().name ?? '', teamId: d.data().teamId ?? '' }));
    },

    async saveAssignments(bingo, next) {
      const old = await getDocs(assignmentsRef(bingo.id));
      const keep = new Set(next.map((a) => a.studentId));
      await deleteAll(old.docs.filter((d) => !keep.has(d.id)));
      for (let i = 0; i < next.length; i += 400) {
        const batch = writeBatch(getDb());
        next.slice(i, i + 400).forEach((a) => batch.set(doc(assignmentsRef(bingo.id), a.studentId), { name: a.name, teamId: a.teamId }));
        await batch.commit();
      }
    },

    async myTeam(bingoId, studentId) {
      try {
        const snap = await getDoc(doc(assignmentsRef(bingoId), studentId));
        return snap.exists() ? snap.data().teamId ?? null : null;
      } catch (error) {
        if (isPermissionDenied(error)) return null;
        throw error;
      }
    },
  };
}
