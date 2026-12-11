import { useCallback, useEffect, useState, type FormEvent } from 'react';
import PageHeader from '../components/PageHeader';
import Sheet from '../components/Sheet';
import { useToast } from '../components/Toast';
import { CheckIcon, ChevronIcon, CopyIcon, PlusIcon } from '../components/icons';
import { useSession } from '../auth/AuthGate';
import { accountStore, accountText, type Account } from '../data/accounts';
import { describeError } from '../data/firebase';

// 입금 계좌 설정. 여기 등록한 계좌를 가입 신청, 행사 등에서 골라 쓴다.
// 운영진은 누구나 볼 수 있고, 등록·수정·삭제는 관리자만 한다 (보안 규칙이 강제한다).
export default function AccountsPage() {
  const { isManager } = useSession();
  const [accounts, setAccounts] = useState<Account[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const [editing, setEditing] = useState<Account | 'new' | null>(null);
  const { show, toast } = useToast();

  const reload = useCallback(async () => {
    setLoadError('');
    try {
      setAccounts(await accountStore.list());
    } catch (error) {
      setLoadError(describeError(error));
    }
  }, []);

  useEffect(() => { void reload(); }, [reload]);

  async function copy(account: Account) {
    try {
      await navigator.clipboard.writeText(accountText(account));
      show('계좌를 복사했습니다');
    } catch {
      show('복사하지 못했습니다');
    }
  }

  return (
    <>
      <PageHeader title="계좌 설정" back={{ to: '/more', label: '더보기' }} count={accounts?.length ?? null} countUnit="개" />

      <main className="content">
        {loadError ? (
          <div className="empty" role="alert">
            <strong>계좌를 불러오지 못했습니다</strong>
            <p>{loadError}</p>
            <button type="button" className="button small" onClick={() => void reload()}>다시 시도</button>
          </div>
        ) : !accounts ? (
          <div className="empty" role="status"><p>불러오는 중</p></div>
        ) : accounts.length === 0 ? (
          <div className="empty">
            <strong>등록된 계좌가 없습니다</strong>
            <p>회비와 참가비를 받을 계좌를 등록하면 가입 신청과 행사에서 골라 쓸 수 있습니다.</p>
            {isManager && <button type="button" className="button small" onClick={() => setEditing('new')}>계좌 추가</button>}
          </div>
        ) : (
          <>
            <ul className="list">
              {accounts.map((account) => (
                <li key={account.id}>
                  <button type="button" className="row" onClick={() => (isManager ? setEditing(account) : void copy(account))}>
                    <span className="row-text">
                      <strong>{account.bank} {account.number}</strong>
                      <small>예금주 {account.holder}{account.memo && ` · ${account.memo}`}</small>
                    </span>
                    {account.isDefault && <span className="badge accent">기본</span>}
                    {isManager ? <ChevronIcon /> : <CopyIcon />}
                  </button>
                </li>
              ))}
            </ul>
            {isManager && (
              <button type="button" className="button add-row" onClick={() => setEditing('new')}><PlusIcon />계좌 추가</button>
            )}
            <p className="hint">
              가입 신청과 행사에서 입금 계좌를 정할 때 이 목록에서 고릅니다. 기본 계좌는 새로 만들 때 먼저 선택됩니다.
              {' '}계좌를 고치거나 지워도 이미 안내 중인 가입 신청·행사의 계좌는 바뀌지 않으니, 그 화면에서 다시 골라 주세요.
              {!isManager && ' 계좌 등록과 수정은 관리자만 할 수 있습니다.'}
            </p>
          </>
        )}
      </main>
      {toast}

      {editing && (
        <AccountSheet
          account={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onCopy={copy}
          onDone={(message) => { setEditing(null); show(message); void reload(); }}
        />
      )}
    </>
  );
}

interface SheetProps {
  account: Account | null;
  onClose: () => void;
  onCopy: (account: Account) => void;
  onDone: (message: string) => void;
}

function AccountSheet({ account, onClose, onCopy, onDone }: SheetProps) {
  const [form, setForm] = useState({
    bank: account?.bank ?? '',
    number: account?.number ?? '',
    holder: account?.holder ?? '',
    memo: account?.memo ?? '',
    isDefault: account?.isDefault ?? false,
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState(false);
  const set = (key: 'bank' | 'number' | 'holder' | 'memo') => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await accountStore.save({ id: account?.id, ...form });
      onDone(account ? '계좌를 저장했습니다' : '계좌를 추가했습니다');
    } catch (err) {
      setError(describeError(err));
      setBusy(false);
    }
  }

  async function remove() {
    if (!account) return;
    setBusy(true);
    setError('');
    try {
      await accountStore.remove(account);
      onDone('계좌를 삭제했습니다');
    } catch (err) {
      setError(describeError(err));
      setBusy(false);
    }
  }

  return (
    <Sheet title={account ? '계좌 수정' : '계좌 추가'} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <label className="field">
          <span>은행 <em aria-hidden="true">*</em></span>
          <input value={form.bank} onChange={set('bank')} autoComplete="off" enterKeyHint="next" required maxLength={20} placeholder="국민" />
        </label>
        <label className="field">
          <span>계좌번호 <em aria-hidden="true">*</em></span>
          <input value={form.number} onChange={set('number')} inputMode="numeric" autoComplete="off" enterKeyHint="next" required maxLength={30} placeholder="123-45-678901" />
        </label>
        <label className="field">
          <span>예금주 <em aria-hidden="true">*</em></span>
          <input value={form.holder} onChange={set('holder')} autoComplete="off" enterKeyHint="next" required maxLength={20} />
        </label>
        <label className="field">
          <span>메모</span>
          <input value={form.memo} onChange={set('memo')} autoComplete="off" maxLength={30} placeholder="회비용, 행사 참가비 등" />
        </label>

        <button type="button" className={`check-row ${form.isDefault ? 'on' : ''}`} role="checkbox" aria-checked={form.isDefault} onClick={() => setForm((f) => ({ ...f, isDefault: !f.isDefault }))}>
          <span className="check-box" aria-hidden="true">{form.isDefault && <CheckIcon />}</span>
          <span className="row-text">
            <strong>기본 계좌로 사용</strong>
            <small>가입 신청과 행사를 새로 만들 때 먼저 선택됩니다</small>
          </span>
        </button>

        {error && <p className="error" role="alert">{error}</p>}

        {removing ? (
          <div className="confirm">
            <p>이 계좌를 삭제할까요?<br /><small>이미 안내 중인 가입 신청·행사의 계좌 표시는 그대로 남습니다.</small></p>
            <div className="actions">
              <button type="button" className="button" onClick={() => setRemoving(false)}>취소</button>
              <button type="button" className="button danger" onClick={remove} disabled={busy}>삭제</button>
            </div>
          </div>
        ) : (
          <div className="actions">
            {account && <button type="button" className="button danger-text narrow" onClick={() => setRemoving(true)} disabled={busy}>삭제</button>}
            {account && <button type="button" className="button narrow" onClick={() => onCopy(account)} aria-label="계좌 복사"><CopyIcon /></button>}
            <button type="submit" className="button primary" disabled={busy}>{busy ? '저장 중' : '저장'}</button>
          </div>
        )}
      </form>
    </Sheet>
  );
}
