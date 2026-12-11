// 부원 로그인. 부원은 계정이나 비밀번호 없이 이름과 학번으로 들어온다.
//
// 방식: 기기에서 Firebase 익명 로그인을 하고, 그 익명 계정에 memberSessions/{uid} 문서를 만든다.
// 보안 규칙이 "그 학기 명부에 같은 학번이 있고 이름이 같을 때만" 만들게 하므로,
// 문서를 만드는 데 성공했다는 것이 명부에 있는 부원이라는 확인이다.
// 이름과 학번은 주변 사람이 알 수 있는 정보라, 부원 화면에는 가벼운 기능만 두고 민감한 정보는 보여주지 않는다.
//
// 한 번 들어오면 그 기기에서는 계속 유지된다. 끊기는 경우는 두 가지뿐이다.
//   - 명부에서 삭제되거나 이름·학번이 바뀐 경우 (보안 규칙이 읽기를 거절한다)
//   - 학기가 바뀌었는데 새 학기 명부에 없는 경우
// 연결이 안 되는 것만으로는 끊지 않는다.
import { deleteUser, signInAnonymously, signOut, type User } from 'firebase/auth';
import { deleteDoc, doc, getDoc, setDoc } from 'firebase/firestore';
import { getAuthInstance, getDb } from '../data/firebase';
import { currentSemester } from '../data/memberModel';

export interface MemberSession {
  semester: string;
  studentId: string;
  name: string;
}

const sessionRef = (uid: string) => doc(getDb(), 'memberSessions', uid);
const denied = (error: unknown) => (error as { code?: string }).code === 'permission-denied';

// 마지막으로 확인된 로그인을 기기에 적어 둔다. 연결이 안 될 때 이 값으로 화면을 연다.
const CACHE = 'martini-tool:member';
function remember(uid: string, session: MemberSession) {
  try { localStorage.setItem(CACHE, JSON.stringify({ uid, ...session })); } catch { /* 저장소를 못 쓰면 연결될 때만 열린다 */ }
}
// 이 기기에서 마지막으로 확인된 부원 로그인. 앱을 다시 열 때 서버 확인을 기다리지 않고 화면부터 여는 데 쓴다.
export function recallMemberSession(uid: string): MemberSession | null {
  try {
    const saved = JSON.parse(localStorage.getItem(CACHE) ?? 'null') as (MemberSession & { uid: string }) | null;
    return saved?.uid === uid ? { semester: saved.semester, studentId: saved.studentId, name: saved.name } : null;
  } catch {
    return null;
  }
}
function forget() {
  try { localStorage.removeItem(CACHE); } catch { /* 지울 것이 없다 */ }
}

// 모든 운영진이 함께 쓰는 학기. 아직 정한 적이 없으면 달력상 지금 학기. 읽지 못하면 오류를 던진다.
async function sharedSemester(): Promise<string> {
  const saved = (await getDoc(doc(getDb(), 'settings', 'club'))).data()?.semester;
  return typeof saved === 'string' && /^\d{4}-[12]$/.test(saved) ? saved : currentSemester();
}

// 익명 계정과 그 기록을 지운다. 지우지 못하면 로그아웃만 한다.
async function discard(user: User) {
  forget();
  await deleteDoc(sessionRef(user.uid)).catch(() => {});
  await deleteUser(user).catch(() => signOut(getAuthInstance()));
}

export const MEMBER_NOT_FOUND = '이름과 학번을 확인해 주세요.';

// 이름과 학번으로 들어온다. 명부에 없으면 MEMBER_NOT_FOUND 오류를 던지고 흔적을 남기지 않는다.
export async function loginMember(name: string, studentId: string): Promise<MemberSession> {
  const clean = { name: name.trim(), studentId: studentId.trim() };
  if (!clean.name || !/^\d{8,10}$/.test(clean.studentId)) throw new Error(MEMBER_NOT_FOUND);

  const { user } = await signInAnonymously(getAuthInstance());
  try {
    // 학기 확인과 로그인 기록을 차례로 보내면 서버를 두 번 기다려야 한다.
    // 달력상 지금 학기로 먼저 기록하면서 동시에 운영진이 정한 학기를 읽어, 한 번만 기다린다.
    // 두 학기가 다를 때(학기를 미리 넘겨 둔 경우 등)만 정한 학기로 한 번 더 기록한다.
    const guess = currentSemester();
    const write = (semester: string) => setDoc(sessionRef(user.uid), { semester, ...clean, createdAt: new Date().toISOString() });
    const [semester, firstError] = await Promise.all([
      sharedSemester().catch(() => guess),
      write(guess).then(() => null, (error: unknown) => error),
    ]);
    if (semester !== guess) await write(semester);
    else if (firstError) throw firstError;
    const session = { semester, ...clean };
    remember(user.uid, session);
    return session;
  } catch (error) {
    await discard(user);
    // 명부에 없거나 이름이 다르면 규칙이 거절한다.
    if (denied(error)) throw new Error(MEMBER_NOT_FOUND);
    throw error;
  }
}

// 이 기기에 남아 있는 부원 로그인을 확인한다. 더 쓸 수 없으면 null.
export async function readMemberSession(uid: string): Promise<MemberSession | null> {
  // 로그인 기록과 지금 학기를 동시에 읽는다.
  const [read, semester] = await Promise.all([
    getDoc(sessionRef(uid)).then((snap) => ({ data: snap.data(), error: null as unknown }), (error: unknown) => ({ data: undefined, error })),
    sharedSemester().catch(() => null),
  ]);
  const data = read.data;
  if (read.error) {
    const error = read.error;
    // 명부에서 삭제됐거나 이름·학번이 바뀌면 규칙이 읽기를 거절한다. 로그인이 끊긴 것이다.
    if (denied(error)) return null;
    // 그 밖의 실패(연결 끊김 등)로는 끊지 않는다. 마지막으로 확인된 로그인으로 연다.
    const cached = recallMemberSession(uid);
    if (cached) return cached;
    throw error;
  }
  if (!data) return null;
  let session: MemberSession = { semester: data.semester ?? '', studentId: data.studentId ?? '', name: data.name ?? '' };

  // 학기가 바뀌었으면 새 학기 명부로 이어 준다. 새 명부에도 있으면 다시 로그인할 필요가 없다.
  if (semester && semester !== session.semester) {
    const next = { ...session, semester };
    try {
      // 한 번의 쓰기로 바꾼다. 중간에 끊겨도 기존 로그인이 사라지지 않는다.
      await setDoc(sessionRef(uid), { ...next, createdAt: new Date().toISOString() });
      session = next;
    } catch (error) {
      // 새 학기 명부에 없으면 규칙이 거절한다.
      if (denied(error)) return null;
      // 연결 문제면 다음에 다시 시도한다. 지금은 열어 둔다.
    }
  }

  remember(uid, session);
  return session;
}

export async function logoutMember(): Promise<void> {
  const user = getAuthInstance().currentUser;
  if (user?.isAnonymous) await discard(user);
  else await signOut(getAuthInstance());
}
