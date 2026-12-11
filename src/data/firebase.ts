import { initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';
import { getFirestore, type Firestore } from 'firebase/firestore';
import { firebaseConfig } from './firebaseConfig';

// 설정값이 없을 때(브라우저 저장소 모드)는 초기화하지 않도록 처음 쓸 때 만든다.
let app: FirebaseApp | undefined;
let auth: Auth | undefined;
let db: Firestore | undefined;

function getApp(): FirebaseApp {
  return (app ??= initializeApp(firebaseConfig));
}

export function getAuthInstance(): Auth {
  if (!auth) {
    auth = getAuth(getApp());
    auth.languageCode = 'ko';
  }
  return auth;
}

export function getDb(): Firestore {
  return (db ??= getFirestore(getApp()));
}

// Firebase 오류를 화면에 보여줄 문장으로 바꾼다.
export function describeError(error: unknown): string {
  const code = typeof error === 'object' && error && 'code' in error ? String(error.code) : '';
  switch (code) {
    case 'permission-denied':
      return '권한이 없습니다. 운영진 계정으로 등록되어 있는지 확인해 주세요.';
    case 'unavailable':
    case 'auth/network-request-failed':
      return '서버에 연결하지 못했습니다. 네트워크를 확인하고 다시 시도해 주세요.';
    case 'auth/invalid-credential':
    case 'auth/invalid-email':
    case 'auth/user-not-found':
    case 'auth/wrong-password':
      return '이메일과 비밀번호를 확인해 주세요.';
    case 'auth/too-many-requests':
      return '시도가 많아 잠시 막혔습니다. 조금 뒤에 다시 시도해 주세요.';
    case 'auth/user-disabled':
      return '사용이 중지된 계정입니다.';
    case 'auth/operation-not-allowed':
      return 'Firebase 콘솔에서 이메일/비밀번호 로그인이 켜져 있지 않습니다.';
    case 'auth/missing-email':
      return '이메일을 입력해 주세요.';
    default:
      return error instanceof Error && !code ? error.message : `요청을 처리하지 못했습니다.${code ? ` (${code})` : ''}`;
  }
}
