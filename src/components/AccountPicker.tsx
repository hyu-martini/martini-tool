import { useEffect, useState } from 'react';
import SelectField from './SelectField';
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

  const registered = (accounts ?? []).map((a) => ({
    value: accountText(a),
    label: `${a.memo ? `${a.memo} · ` : ''}${accountText(a)}${a.isDefault ? ' · 기본' : ''}`,
  }));
  const matched = registered.some((o) => o.value === value);
  // 등록된 계좌와 일치하지 않는 값이 이미 들어 있으면 직접 입력으로 본다.
  const choice = custom || (value !== '' && !matched) ? CUSTOM : value;
  // 불러오는 동안에는 선택지를 비워 "불러오는 중"만 보여준다.
  const options = accounts === null ? [] : [{ value: NONE, label: '안내하지 않음' }, ...registered, { value: CUSTOM, label: '직접 입력' }];

  function select(next: string) {
    setCustom(next === CUSTOM);
    onChange(next === CUSTOM ? (matched ? '' : value) : next);
  }

  return (
    <SelectField label={label} value={choice} options={options} onChange={select} placeholder="불러오는 중" disabled={accounts === null}>
      {choice === CUSTOM && accounts !== null && (
        <input value={value} onChange={(e) => onChange(e.target.value)} maxLength={80} placeholder="은행 계좌번호 (예금주)" aria-label={`${label} 직접 입력`} autoComplete="off" />
      )}
    </SelectField>
  );
}
