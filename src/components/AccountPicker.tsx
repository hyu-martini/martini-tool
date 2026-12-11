import { useEffect, useState } from 'react';
import SelectField from './SelectField';
import { accountStore, accountText, type Account } from '../data/accounts';

interface Props {
  // 신청 화면에 보여줄 계좌 한 줄. 비어 있으면 계좌를 안내하지 않는다.
  value: string;
  onChange: (value: string) => void;
  // 값이 비어 있을 때 기본 계좌를 먼저 골라 둘지. 새로 만드는 화면에서 켠다.
  preselectDefault?: boolean;
  // "안내하지 않음"을 고를 수 있게 할지. 계좌가 늘 있어야 하는 화면에서는 끈다.
  allowNone?: boolean;
  label?: string;
}

const NONE = '';

// 더보기의 계좌 설정에 등록한 계좌 중에서 고르는 입력.
// 가입 신청, 행사 등 입금 계좌를 안내하는 모든 화면에서 이 컴포넌트를 쓴다.
// 계좌는 직접 적어 넣을 수 없고 등록된 것 중에서만 고른다. 새 계좌가 필요하면 계좌 설정에 먼저 등록한다.
// 고른 계좌는 글자로 저장되므로, 계좌 설정에서 계좌를 고쳐도 이미 저장된 곳은 다시 골라야 바뀐다.
export default function AccountPicker({ value, onChange, preselectDefault = false, allowNone = true, label = '입금 계좌' }: Props) {
  const [accounts, setAccounts] = useState<Account[] | null>(null);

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
  // 이미 저장된 값이 지금 등록된 계좌와 다를 수 있다 (예전에 직접 적었거나, 그 뒤 계좌를 고치거나 지운 경우).
  // 그 값을 말없이 지우지 않도록 선택지에 그대로 보여주고, 다른 계좌를 고르면 그때 바뀐다.
  const unlisted = value !== NONE && !registered.some((o) => o.value === value) ? [{ value, label: `${value} · 등록되지 않은 계좌` }] : [];
  // 불러오는 동안에는 선택지를 비워 "불러오는 중"만 보여준다.
  const options = accounts === null ? [] : [...(allowNone ? [{ value: NONE, label: '안내하지 않음' }] : []), ...registered, ...unlisted];
  // 고를 계좌가 하나도 없으면 어디서 등록하는지 알려 준다.
  const empty = accounts !== null && options.length === 0;

  return <SelectField label={label} value={value} options={options} onChange={onChange} placeholder={empty ? '더보기의 계좌 설정에 계좌를 먼저 등록해 주세요' : accounts === null ? '불러오는 중' : '계좌를 골라 주세요'} disabled={accounts === null || empty} />;
}
