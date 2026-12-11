// 입금 계좌 데이터 계층의 입구. 화면은 여기서만 가져다 쓴다.
import { isFirebaseConfigured } from './firebaseConfig';
import { createFirestoreAccountStore } from './accountsFirestore';
import { createLocalAccountStore } from './accountsLocal';
import type { AccountStore } from './accountModel';

export * from './accountModel';

const localStore = isFirebaseConfigured ? null : createLocalAccountStore();

export const accountStore: AccountStore = localStore ?? createFirestoreAccountStore();

// 브라우저 저장소 모드에서만 있는 개발용 기능.
export const resetLocalAccounts = localStore ? () => localStore.reset() : null;
