import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { accountStore, accountText, type Account } from '../data/accounts';

interface Props {
  // 신청 화면에 보여줄 계좌 한 줄. 비어 있으면 계좌를 안내하지 않는다.
  value: string;
  onChange: (value: string) => void;
  // 값이 비어 있을 때 기본 계좌를 먼저 골라 둘지. 새로 만드는 화면에서 켠다.
  preselectDefault?: boolean;
  label?: string;
}

const NONE = '';
const CUSTOM = '__custom__';

// 더보기의 계좌 설정에 등록한 계좌 중에서 고르는 입력.
// 가입 신청, 행사 등 입금 계좌를 안내하는 모든 화면에서 이 컴포넌트를 쓴다.
// 고른 계좌는 글자로 저장되므로, 계좌 설정에서 계좌를 고쳐도 이미 저장된 곳은 다시 골라야 바뀐다.
export default function AccountPicker({ value, onChange, preselectDefault = false, label = '입금 계좌' }: Props) {
  const [accounts, setAccounts] = useState<Account[] | null>(null);
  const [custom, setCustom] = useState(false);

  useEffect(() => {
    let stale = false;
    accountStore.list()
      .then((rows) => {
        if (stale) return;
        setAccounts(rows);
        const fallback = rows.find((a) => a.isDefault);
        if (preselectDefault && !value && fallback) onChange(accountText(fallback));
      })
      .catch(() => { if (!stale) setAccounts([]); });
    return () => { stale = true; };
    // 처음 한 번만 불러온다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const options = (accounts ?? []).map((a) => ({ account: a, text: accountText(a) }));
  const matched = options.some((o) => o.text === value);
  // 등록된 계좌와 일치하지 않는 값이 이미 들어 있으면 직접 입력으로 본다.
  const choice = custom || (value !== '' && !matched) ? CUSTOM : value;

  function select(next: string) {
    setCustom(next === CUSTOM);
    onChange(next === CUSTOM ? (matched ? '' : value) : next);
  }

  return (
    <div className="field">
      <label htmlFor="account-picker">{label}</label>
      <select id="account-picker" value={choice} onChange={(e) => select(e.target.value)} disabled={accounts === null}>
        <option value={NONE}>{accounts === null ? '불러오는 중' : '안내하지 않음'}</option>
        {options.map((o) => (
          <option key={o.account.id} value={o.text}>
            {o.account.memo ? `${o.account.memo} · ` : ''}{o.text}{o.account.isDefault ? ' · 기본' : ''}
          </option>
        ))}
        <option value={CUSTOM}>직접 입력</option>
      </select>
      {choice === CUSTOM && (
        <input value={value} onChange={(e) => onChange(e.target.value)} maxLength={80} placeholder="은행 계좌번호 (예금주)" aria-label={`${label} 직접 입력`} autoComplete="off" />
      )}
      <small>
        {accounts?.length === 0 ? '등록된 계좌가 없습니다. ' : '신청 링크를 가진 사람은 누구나 볼 수 있습니다. '}
        <Link to="/more/accounts">계좌 설정</Link>
      </small>
    </div>
  );
}
