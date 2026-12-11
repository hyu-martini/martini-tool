import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { describeError, getAuthInstance, getDb } from '../data/firebase';
import { isFirebaseConfigured } from '../data/firebaseConfig';
import { startSemesterSync, stopSemesterSync } from '../data/semester';
import { LOCAL_UID, toTitle, type Title } from '../data/staff';
import LoginPage from './LoginPage';

interface Session {
  uid: string;
  email: string;
  // 관리자는 운영진 권한을 설정할 수 있다.
  isManager: boolean;
  title: Title;
  logout: (() => Promise<void>) | null;
}

// Firebase 설정이 없을 때(브라우저 저장소 모드)의 가상 세션.
const LOCAL_SESSION: Session = { uid: LOCAL_UID, email: 'me@example.com', isManager: true, title: '회장', logout: null };

const SessionContext = createContext<Session>(LOCAL_SESSION);
export const useSession = () => useContext(SessionContext);

type Access = 'checking' | 'denied' | { error: string } | { isManager: boolean; title: Title };

// 로그인한 운영진만 앱을 쓸 수 있게 막는다.
// 운영진 여부는 Firestore의 admins/{uid} 문서로 판단하고, 실제 차단은 보안 규칙이 한다.
export default function AuthGate({ children }: { children: ReactNode }) {
  if (!isFirebaseConfigured) return <>{children}</>;
  return <FirebaseGate>{children}</FirebaseGate>;
}

function FirebaseGate({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [access, setAccess] = useState<Access>('checking');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => onAuthStateChanged(getAuthInstance(), setUser), []);

  useEffect(() => {
    if (!user) {
      // 로그아웃하면 학기 지켜보기도 멈춘다.
      stopSemesterSync();
      return;
    }
    let stale = false;
    setAccess('checking');

    // 관리자가 운영진 권한 화면에서 이 계정을 볼 수 있게 로그인 기록을 남긴다. 실패해도 진행한다.
    setDoc(doc(getDb(), 'users', user.uid), { email: user.email ?? '', lastLoginAt: new Date().toISOString() }).catch(() => {});

    getDoc(doc(getDb(), 'admins', user.uid))
      .then(async (snap) => {
        if (stale) return;
        const data = snap.data();
        if (!data) return setAccess('denied');
        // 모든 운영진이 함께 쓰는 학기를 받은 뒤에 화면을 연다.
        await startSemesterSync();
        if (!stale) setAccess({ isManager: data.level === 'admin', title: toTitle(data.title) });
      })
      .catch((error) => {
        if (stale) return;
        // 규칙이 본인 문서 읽기를 막으면 등록되지 않은 계정과 같은 화면을 보여준다.
        setAccess(error?.code === 'permission-denied' ? 'denied' : { error: describeError(error) });
      });
    return () => { stale = true; };
  }, [user, attempt]);

  const logout = () => signOut(getAuthInstance());
  const retry = () => setAttempt((n) => n + 1);

  if (user === undefined) return <Notice>불러오는 중</Notice>;
  if (user === null) return <LoginPage />;
  if (access === 'checking') return <Notice>권한을 확인하는 중</Notice>;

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
      <Notice title="권한을 확인하지 못했습니다">
        <p>{access.error}</p>
        <div className="actions">
          <button type="button" className="button" onClick={logout}>로그아웃</button>
          <button type="button" className="button primary" onClick={retry}>다시 시도</button>
        </div>
      </Notice>
    );
  }

  const session: Session = { uid: user.uid, email: user.email ?? '', isManager: access.isManager, title: access.title, logout };
  return <SessionContext.Provider value={session}>{children}</SessionContext.Provider>;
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
