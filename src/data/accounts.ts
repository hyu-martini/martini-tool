// 입금 계좌 데이터 계층의 입구. 화면은 여기서만 가져다 쓴다.
import { logged } from './activity';
import { isFirebaseConfigured } from './firebaseConfig';
import { createFirestoreAccountStore } from './accountsFirestore';
import { createLocalAccountStore } from './accountsLocal';
import type { AccountStore } from './accountModel';

export * from './accountModel';

const localStore = isFirebaseConfigured ? null : createLocalAccountStore();

export const accountStore: AccountStore = logged(localStore ?? createFirestoreAccountStore(), {
  save: ([input], account) => ({ area: '계좌', text: `${account.bank} ${account.holder} 계좌 ${input.id ? '수정' : '추가'}` }),
  remove: ([account]) => ({ area: '계좌', text: `${account.bank} ${account.holder} 계좌 삭제` }),
});

// 브라우저 저장소 모드에서만 있는 개발용 기능.
export const resetLocalAccounts = localStore ? () => localStore.reset() : null;
