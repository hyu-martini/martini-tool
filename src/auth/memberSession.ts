// 부원 로그인. 부원은 계정이나 비밀번호 없이 이름과 학번으로 들어온다.
//
// 방식: 기기에서 Firebase 익명 로그인을 하고, 그 익명 계정에 memberSessions/{uid} 문서를 만든다.
// 보안 규칙이 "그 학기 명부에 같은 학번이 있고 이름이 같을 때만" 만들게 하므로,
// 문서를 만드는 데 성공했다는 것이 명부에 있는 부원이라는 확인이다.
// 이름과 학번은 주변 사람이 알 수 있는 정보라, 부원 화면에는 가벼운 기능만 두고 민감한 정보는 보여주지 않는다.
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

// 모든 운영진이 함께 쓰는 학기. 아직 정한 적이 없으면 달력상 지금 학기.
async function sharedSemester(): Promise<string> {
  try {
    const saved = (await getDoc(doc(getDb(), 'settings', 'club'))).data()?.semester;
    if (typeof saved === 'string' && /^\d{4}-[12]$/.test(saved)) return saved;
  } catch {
    // 읽지 못하면 달력상 학기로 시도한다.
  }
  return currentSemester();
}

// 익명 계정과 그 기록을 지운다. 지우지 못하면 로그아웃만 한다.
async function discard(user: User) {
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
    const session = { semester: await sharedSemester(), ...clean };
    await setDoc(sessionRef(user.uid), { ...session, createdAt: new Date().toISOString() });
    return session;
  } catch (error) {
    await discard(user);
    // 명부에 없거나 이름이 다르면 규칙이 거절한다.
    if ((error as { code?: string }).code === 'permission-denied') throw new Error(MEMBER_NOT_FOUND);
    throw error;
  }
}

// 이 기기에 남아 있는 부원 로그인을 읽는다. 더 쓸 수 없으면 null.
// - 명부에서 삭제됐거나 이름·학번이 바뀌면 보안 규칙이 읽기를 거절한다. 그러면 로그인이 끊긴 것으로 본다.
// - 학기가 바뀌었으면 지난 학기의 로그인은 쓰지 않는다. 새 학기 명부로 다시 들어와야 한다.
export async function readMemberSession(uid: string): Promise<MemberSession | null> {
  const [snap, semester] = await Promise.all([
    getDoc(sessionRef(uid)).catch((error) => {
      if ((error as { code?: string }).code === 'permission-denied') return null;
      throw error;
    }),
    sharedSemester(),
  ]);
  const data = snap?.data();
  if (!data || data.semester !== semester) return null;
  return { semester: data.semester, studentId: data.studentId ?? '', name: data.name ?? '' };
}

export async function logoutMember(): Promise<void> {
  const user = getAuthInstance().currentUser;
  if (user?.isAnonymous) await discard(user);
  else await signOut(getAuthInstance());
}
