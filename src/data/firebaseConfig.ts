// Firebase 웹 앱 설정. 값은 .env.local에 넣는다 (.env.example 참고).
// 이 값들은 브라우저에 공개되는 식별자이며 비밀 값이 아니다. 접근 제어는 보안 규칙과 인증이 맡는다.

const env = import.meta.env;

export const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY ?? '',
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN ?? '',
  projectId: env.VITE_FIREBASE_PROJECT_ID ?? '',
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET ?? '',
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID ?? '',
  appId: env.VITE_FIREBASE_APP_ID ?? '',
};

export const firebaseRegion = env.VITE_FIREBASE_REGION || 'asia-northeast3';

// 필수 값이 채워졌는지. false인 동안 앱은 브라우저 저장소로 동작한다.
export const isFirebaseConfigured = Boolean(firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId);
