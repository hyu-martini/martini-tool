interface Props {
  // 저장되는 값. "5,000원"처럼 쉼표와 "원"이 붙은 글자이고, 금액이 없으면 빈 값이다.
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}

const MAX_DIGITS = 9; // 999,999,999원까지

// 글자에서 숫자만 뽑아 금액으로 읽는다. 숫자가 없거나 0이면 금액이 없는 것으로 본다.
function amountOf(text: string): number {
  const digits = text.replace(/\D/g, '').slice(0, MAX_DIGITS);
  return digits ? Number(digits) : 0;
}

// 금액을 저장하고 보여주는 글자로 만든다. 예: 5000 → "5,000원"
export function formatFee(amount: number): string {
  return amount > 0 ? `${amount.toLocaleString('ko-KR')}원` : '';
}

// 금액 입력칸. 숫자만 받고, 치는 대로 세 자리마다 쉼표를 찍으며, 오른쪽에 "원"을 붙여 보여준다.
// 회비·참가비처럼 금액을 넣는 모든 곳에서 쓴다.
export default function FeeInput({ value, onChange, placeholder = '0' }: Props) {
  const amount = amountOf(value);

  return (
    <span className="fee-input">
      <input
        value={amount > 0 ? amount.toLocaleString('ko-KR') : ''}
        onChange={(e) => onChange(formatFee(amountOf(e.target.value)))}
        inputMode="numeric"
        autoComplete="off"
        placeholder={placeholder}
        maxLength={11}
      />
      <span aria-hidden="true">원</span>
    </span>
  );
}
