// 교육 준비 화면에서 여는 창: 교육에서 쓴 양을 재료마다 확인하고 재고에서 뺀다.
import { useState, type FormEvent } from 'react';
import Sheet from '../components/Sheet';
import { describeError } from '../data/firebase';
import { amountText, type Usage } from '../data/recipes';

interface UsageProps {
  initial: (Usage & { unit: string; have: number })[];
  onClose: () => void;
  onApply: (usage: Usage[]) => Promise<void>;
}

// 재고에서 뺄 양을 확인하고 고친다. 처음 값은 한 잔 분량 × 잔 수이고, 실제로 쓴 양이 다르면 고쳐서 뺀다.
export function UsageSheet({ initial, onClose, onApply }: UsageProps) {
  const [amounts, setAmounts] = useState(() => initial.map((u) => String(u.amount)));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await onApply(initial.map((u, i) => ({ stockId: u.stockId, name: u.name, amount: Number(amounts[i] || 0) })));
    } catch (err) {
      setError(describeError(err));
      setBusy(false);
    }
  }

  return (
    <Sheet title="쓴 만큼 재고에서 빼기" onClose={onClose}>
      <form className="form" onSubmit={submit}>
        {/* 입력칸 모양을 다른 입력 화면과 맞추려고 field로 감싼다. */}
        <div className="field">
        <ul className="ingredients">
          {initial.map((u, i) => (
            <li key={u.stockId}>
              <span className="row-text">
                <strong>{u.name}</strong>
                <small>남음 {amountText(u.have, u.unit)}</small>
              </span>
              <span className="fee-input amount-input">
                <input
                  value={amounts[i]}
                  onChange={(e) => setAmounts((rows) => rows.map((row, index) => (index === i ? String(Math.min(u.have, Number(e.target.value.replace(/\D/g, '').slice(0, 7) || 0)) || '') : row)))}
                  inputMode="numeric"
                  autoComplete="off"
                  placeholder="0"
                  aria-label={`${u.name}에서 뺄 양`}
                />
                <span aria-hidden="true">{u.unit}</span>
              </span>
            </li>
          ))}
        </ul>
        </div>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="actions">
          <button type="button" className="button" onClick={onClose} disabled={busy}>취소</button>
          <button type="submit" className="button primary" disabled={busy || amounts.every((a) => !Number(a))}>{busy ? '빼는 중' : '재고에서 빼기'}</button>
        </div>
      </form>
    </Sheet>
  );
}
