// 입금 계좌의 자료형과 저장소 공통 규칙.
// 계좌는 학기와 무관하게 동아리 전체에서 쓴다. 더보기의 계좌 설정에서 여러 개를 등록하고,
// 가입 신청·행사 같은 화면에서는 등록된 계좌 중에서 골라 쓴다.

export interface Account {
  id: string;
  bank: string; // 은행 이름
  number: string; // 계좌번호 (숫자와 하이픈)
  holder: string; // 예금주
  memo: string; // 용도 메모 (예: "회비용")
  isDefault: boolean; // 새 가입 신청·행사에서 먼저 선택되는 계좌. 하나만 둔다.
  createdAt: string;
  updatedAt: string;
}

export type AccountInput = Pick<Account, 'bank' | 'number' | 'holder' | 'memo' | 'isDefault'> & { id?: string };

export interface AccountStore {
  list(): Promise<Account[]>;
  save(input: AccountInput): Promise<Account>;
  remove(account: Account): Promise<void>;
}

// 신청 화면 등에 보여줄 한 줄 표기. 예: "국민 123-45-678901 (예금주 홍길동)"
// 다른 기능에는 이 글자가 그대로 저장되므로, 계좌를 고친 뒤에는 쓰는 곳에서 다시 골라야 반영된다.
export function accountText(account: Pick<Account, 'bank' | 'number' | 'holder'>): string {
  return `${account.bank} ${account.number} (예금주 ${account.holder})`;
}

// 복사 버튼이 클립보드에 넣는 글자. 은행 앱에 바로 붙여 넣을 수 있게 계좌번호의 숫자만 꺼낸다(하이픈 제외).
// 저장된 한 줄 표기("국민 123-45-678901 (예금주 홍길동)")에서 번호를 찾고, 못 찾으면 글자를 그대로 돌려준다.
export function accountNumber(text: string): string {
  const found = text.match(/\d[\d-]{4,}\d/)?.[0];
  return found ? found.replace(/-/g, '') : text.trim();
}

// 저장된 한 줄 표기("국민 123-45-678901 (예금주 홍길동)")를 은행·번호·예금주로 나눈다.
// 좁은 화면에서 한 줄이 중간에 끊기지 않게 나눠 보여주는 데 쓴다. 형식이 다르면 번호 자리에 통째로 넣는다.
export function accountParts(text: string): { bank: string; number: string; holder: string } {
  const number = text.match(/\d[\d-]{4,}\d/)?.[0];
  if (!number) return { bank: '', number: text.trim(), holder: '' };
  return {
    bank: text.slice(0, text.indexOf(number)).trim(),
    number,
    holder: text.match(/예금주\s*([^)]+)/)?.[1].trim() ?? '',
  };
}

// 기본 계좌를 맨 위에, 나머지는 등록한 순서대로.
export function sortAccounts(rows: Account[]): Account[] {
  return rows.sort((a, b) => Number(b.isDefault) - Number(a.isDefault) || a.createdAt.localeCompare(b.createdAt));
}

// 입력을 다듬고 검증한다. firestore.rules에도 같은 조건이 있으니 함께 고친다.
export function cleanAccountInput(input: AccountInput): Omit<AccountInput, 'id'> {
  const clean = {
    bank: input.bank.trim(),
    number: input.number.trim().replace(/\s+/g, ''),
    holder: input.holder.trim(),
    memo: input.memo.trim(),
    isDefault: input.isDefault,
  };
  if (!clean.bank) throw new Error('은행을 입력해 주세요.');
  if (clean.bank.length > 20) throw new Error('은행 이름은 20자까지 입력할 수 있습니다.');
  if (!/^[0-9-]{6,30}$/.test(clean.number)) throw new Error('계좌번호는 숫자와 하이픈으로 6~30자 입력해 주세요.');
  if (!clean.holder) throw new Error('예금주를 입력해 주세요.');
  if (clean.holder.length > 20) throw new Error('예금주는 20자까지 입력할 수 있습니다.');
  if (clean.memo.length > 30) throw new Error('메모는 30자까지 입력할 수 있습니다.');
  return clean;
}
