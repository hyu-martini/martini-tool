import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { onAuthStateChanged, signInWithEmailAndPassword, signOut, type User } from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { describeError, getAuthInstance, getDb, isPermissionDenied } from '../data/firebase';
import { isFirebaseConfigured } from '../data/firebaseConfig';
import { currentSemester } from '../data/memberModel';
import { clearScreenCache } from '../data/screenCache';
import { startSemesterSync, stopSemesterSync } from '../data/semester';
import { hasFullAccess, LOCAL_UID, toTitle, type Title } from '../data/staff';
import MemberHome from '../pages/MemberHome';
import LoginPage, { looksLikeEmail } from './LoginPage';
import { loginMember, logoutMember, MEMBER_NOT_FOUND, readMemberSession, recallMemberSession, type MemberSession } from './memberSession';

interface Session {
  uid: string;
  email: string;
  // 모든 기능을 쓸 수 있는지: 관리자 계정이거나 회장·부회장. 운영진은 더보기에서 회의록과 대여 기록만 쓴다.
  isManager: boolean;
  title: Title;
  // 운영진 권한 화면에서 정한 이름. 정하지 않았으면 빈 값
  name: string;
  logout: (() => Promise<void>) | null;
}

// Firebase 설정이 없을 때(브라우저 저장소 모드)의 가상 세션.
const LOCAL_SESSION: Session = { uid: LOCAL_UID, email: 'me@example.com', isManager: true, title: '', name: '', logout: null };

const SessionContext = createContext<Session>(LOCAL_SESSION);
export const useSession = () => useContext(SessionContext);

type Access =
  | 'checking'
  | 'denied'
  | { error: string }
  | { staff: StaffAccess }
  | { member: MemberSession };

// 첫 화면에서 들어온 사람을 부원과 운영진으로 가른다.
//   부원: 이름과 학번으로 들어온다 (익명 로그인 + memberSessions 문서). 부원 화면을 본다.
//   운영진: 이메일과 비밀번호로 들어온다. admins/{uid} 문서가 있어야 운영 화면(children)을 본다.
// 실제 차단은 보안 규칙이 한다.
export default function AuthGate({ children }: { children: ReactNode }) {
  if (!isFirebaseConfigured) return <LocalGate>{children}</LocalGate>;
  return <FirebaseGate>{children}</FirebaseGate>;
}

// 브라우저 저장소 모드(개발용)에는 로그인이 없다. 더보기의 개발용 버튼으로 부원 화면을 미리 볼 수 있다.
const PREVIEW_KEY = 'martini-tool:member-preview';
export const previewMemberScreen = isFirebaseConfigured ? null : () => { localStorage.setItem(PREVIEW_KEY, '1'); location.assign('/'); };

function LocalGate({ children }: { children: ReactNode }) {
  if (localStorage.getItem(PREVIEW_KEY) !== '1') return <>{children}</>;
  // 가상 부원. membersLocal.ts의 가상 명부에 있는 사람이다.
  const member = { semester: currentSemester(), studentId: '2024000003', name: '박서연' };
  return <MemberHome member={member} onLogout={async () => { localStorage.removeItem(PREVIEW_KEY); location.assign('/'); }} />;
}

function FirebaseGate({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [access, setAccess] = useState<Access>('checking');
  const [attempt, setAttempt] = useState(0);
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginError, setLoginError] = useState('');
  // 부원 로그인이 진행 중인 동안에는 익명 계정이 생겨도 아직 화면을 바꾸지 않는다.
  const memberLogin = useRef(false);

  useEffect(() => onAuthStateChanged(getAuthInstance(), setUser), []);

  // 부원이 앱으로 돌아올 때마다 아직 명부에 있는지 다시 확인한다.
  // 그 사이 명부에서 삭제됐다면 로그인을 끊고 첫 화면으로 보낸다.
  useEffect(() => {
    const recheck = () => {
      const current = getAuthInstance().currentUser;
      if (document.visibilityState !== 'visible' || !current?.isAnonymous || memberLogin.current) return;
      readMemberSession(current.uid)
        .then((session) => { if (!session) void logoutMember(); })
        .catch(() => {});
    };
    document.addEventListener('visibilitychange', recheck);
    return () => document.removeEventListener('visibilitychange', recheck);
  }, []);

  useEffect(() => {
    if (!user) {
      // 로그아웃하면 학기 지켜보기도 멈추고, 화면이 기억해 둔 목록도 비운다.
      stopSemesterSync();
      clearScreenCache();
      return;
    }
    if (memberLogin.current) return;
    let stale = false;

    if (user.isAnonymous) {
      // 부원: 이 기기에서 마지막으로 확인된 로그인이 있으면 화면부터 열고, 서버 확인은 뒤에서 한다.
      // 확인해 보니 더 쓸 수 없으면(명부에서 삭제 등) 그때 로그인 화면으로 돌려보낸다.
      const cached = recallMemberSession(user.uid);
      setAccess(cached ? { member: cached } : 'checking');
      readMemberSession(user.uid)
        .then((session) => {
          if (stale) return;
          if (session) setAccess({ member: session });
          else void logoutMember();
        })
        .catch((error) => { if (!stale && !cached) setAccess({ error: describeError(error) }); });
      return () => { stale = true; };
    }

    // 운영진: 지난번에 확인된 권한이 이 기기에 있으면 화면부터 연다. 실제 차단은 보안 규칙이 하므로,
    // 그 사이 권한이 없어졌다면 아래 확인에서 바로 막힌다.
    const known = recallStaff(user.uid);
    setAccess(known ? { staff: known } : 'checking');
    // 학기 받기와 권한 확인을 차례로 하지 않고 동시에 시작한다.
    const semesterReady = startSemesterSync();

    // 운영진. 관리자가 운영진 권한 화면에서 이 계정을 볼 수 있게 로그인 기록을 남긴다. 실패해도 진행한다.
    setDoc(doc(getDb(), 'users', user.uid), { email: user.email ?? '', lastLoginAt: new Date().toISOString() }).catch(() => {});

    getDoc(doc(getDb(), 'admins', user.uid))
      .then(async (snap) => {
        if (stale) return;
        const data = snap.data();
        if (!data) { forgetStaff(); return setAccess('denied'); }
        const title = toTitle(data.level, data.title);
        const staff = { isManager: hasFullAccess(data.level, title), title, name: typeof data.name === 'string' ? data.name : '' };
        rememberStaff(user.uid, staff);
        // 처음 여는 기기에서는 모든 운영진이 함께 쓰는 학기를 받은 뒤에 화면을 연다.
        if (!known) await semesterReady;
        if (!stale) setAccess({ staff });
      })
      .catch((error) => {
        if (stale) return;
        // 규칙이 본인 문서 읽기를 막으면 등록되지 않은 계정과 같은 화면을 보여준다.
        if (isPermissionDenied(error)) { forgetStaff(); return setAccess('denied'); }
        // 연결 문제일 때, 이미 화면을 열어 둔 운영진은 그대로 둔다.
        if (!known) setAccess({ error: describeError(error) });
      });
    return () => { stale = true; };
  }, [user, attempt]);

  // 첫 칸에 이메일을 넣으면 운영진, 아니면 부원으로 들어간다.
  async function login(first: string, second: string) {
    setLoginBusy(true);
    setLoginError('');
    try {
      if (looksLikeEmail(first)) {
        await signInWithEmailAndPassword(getAuthInstance(), first.trim(), second);
      } else {
        memberLogin.current = true;
        const session = await loginMember(first, second);
        setAccess({ member: session });
      }
    } catch (error) {
      setLoginError(loginFailureMessage(error));
    } finally {
      memberLogin.current = false;
      setLoginBusy(false);
    }
  }

  const logout = () => { forgetStaff(); return signOut(getAuthInstance()); };
  const retry = () => setAttempt((n) => n + 1);

  if (user === undefined) return <Splash />;
  // 부원 로그인 확인이 끝나기 전에는 로그인 화면을 그대로 둔다. 실패하면 같은 화면에서 오류를 보여준다.
  if (user === null || loginBusy) return <LoginPage onLogin={login} busy={loginBusy} error={loginError} />;
  if (access === 'checking') return <Splash />;

  if (access === 'denied') {
    return (
      <Notice title="아직 사용 권한이 없습니다">
        <p>관리자가 더보기의 운영진 권한에서 이 계정을 승인하면 사용할 수 있습니다. 승인을 요청한 뒤 다시 확인해 주세요.</p>
        <code className="uid">{user.email}</code>
        <div className="actions">
          <button type="button" className="button" onClick={logout}>로그아웃</button>
          <button type="button" className="button primary" onClick={retry}>다시 확인</button>
        </div>
      </Notice>
    );
  }

  if ('error' in access) {
    return (
      <Notice title="확인하지 못했습니다">
        <p>{access.error}</p>
        <div className="actions">
          <button type="button" className="button" onClick={() => void logoutMember()}>로그아웃</button>
          <button type="button" className="button primary" onClick={retry}>다시 시도</button>
        </div>
      </Notice>
    );
  }

  if ('member' in access) return <MemberHome member={access.member} onLogout={logoutMember} />;

  const session: Session = { uid: user.uid, email: user.email ?? '', isManager: access.staff.isManager, title: access.staff.title, name: access.staff.name, logout };
  return <SessionContext.Provider value={session}>{children}</SessionContext.Provider>;
}

// 지난번에 확인된 운영진 권한을 기기에 적어 둔다. 앱을 다시 열 때 확인을 기다리지 않고 화면을 여는 데만 쓴다.
const STAFF_CACHE = 'martini-tool:staff';
type StaffAccess = { isManager: boolean; title: Title; name: string };
function rememberStaff(uid: string, staff: StaffAccess) {
  try { localStorage.setItem(STAFF_CACHE, JSON.stringify({ uid, ...staff })); } catch { /* 저장소를 못 쓰면 매번 확인을 기다린다 */ }
}
function recallStaff(uid: string): StaffAccess | null {
  try {
    const saved = JSON.parse(localStorage.getItem(STAFF_CACHE) ?? 'null') as (StaffAccess & { uid: string }) | null;
    return saved?.uid === uid ? { isManager: saved.isManager === true, title: saved.isManager === true && !saved.title ? '' : toTitle('staff', saved.title), name: typeof saved.name === 'string' ? saved.name : '' } : null;
  } catch {
    return null;
  }
}
function forgetStaff() {
  try { localStorage.removeItem(STAFF_CACHE); } catch { /* 지울 것이 없다 */ }
}

// 로그인 실패 문구. 부원으로 틀렸든 운영진으로 틀렸든 같은 문구를 보여준다.
// 이 화면에 운영진 로그인이 함께 있다는 것을 실패 문구로 알 수 없게 하기 위해서다.
// 틀린 입력과 상관없는 문제(연결, 잠시 막힘, 설정 꺼짐)만 따로 알린다.
function loginFailureMessage(error: unknown): string {
  const code = (error as { code?: string }).code ?? '';
  if (code === 'unavailable' || code === 'auth/network-request-failed') return '서버에 연결하지 못했습니다. 네트워크를 확인하고 다시 시도해 주세요.';
  if (code === 'auth/too-many-requests') return '시도가 많아 잠시 막혔습니다. 조금 뒤에 다시 시도해 주세요.';
  if (code === 'auth/operation-not-allowed' || code === 'auth/admin-restricted-operation') return '부원 로그인이 아직 켜져 있지 않습니다. 운영진에게 알려 주세요.';
  return MEMBER_NOT_FOUND;
}

// 로그인 상태나 권한 확인을 기다리는 동안의 화면. index.html의 시작 화면과 똑같은 모양이라,
// 앱이 뜨는 순간에도 화면이 바뀌어 보이지 않는다. 모양은 index.html의 .boot 스타일이 정한다.
function Splash() {
  return (
    <div className="boot steady" role="status" aria-label="마티니를 여는 중">
      <img className="boot-mark" src="/wordmark.png" alt="Martini" width="197" height="44" />
      <div className="boot-bar" />
      <p className="boot-foot">한양대학교 ERICA 칵테일 동아리</p>
    </div>
  );
}

function Notice({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <div className="app">
      <main className="gate" role={title ? undefined : 'status'}>
        {title ? <h1>{title}</h1> : null}
        {title ? children : <div className="empty"><p>{children}</p></div>}
      </main>
    </div>
  );
}
