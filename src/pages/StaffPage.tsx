import { useCallback, useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import Sheet from '../components/Sheet';
import { useToast } from '../components/Toast';
import { BackIcon, ChevronIcon } from '../components/icons';
import { useSession } from '../auth/AuthGate';
import { describeError } from '../data/firebase';
import { LEVEL_LABEL, staffStore, TITLES, type Account, type Level, type Title } from '../data/staff';

// 관리자가 계정의 권한과 직책을 정하는 화면.
export default function StaffPage() {
  const session = useSession();
  const [accounts, setAccounts] = useState<Account[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const [selected, setSelected] = useState<Account | null>(null);
  const { show, toast } = useToast();

  const reload = useCallback(async () => {
    setLoadError('');
    try {
      setAccounts(await staffStore.list());
    } catch (error) {
      setLoadError(describeError(error));
    }
  }, []);

  useEffect(() => { void reload(); }, [reload]);

  if (!session.isManager) return <Navigate to="/more" replace />;

  const staff = accounts?.filter((a) => a.level !== 'none') ?? [];
  const waiting = accounts?.filter((a) => a.level === 'none') ?? [];

  return (
    <>
      <header className="page-header">
        <Link to="/more" className="back"><BackIcon />더보기</Link>
        <div className="page-title">
          <h1>
            임원 권한
            {accounts && <span className="title-count"><span className="sr-only">, 임원 </span>{staff.length}<span className="sr-only">명</span></span>}
          </h1>
        </div>
      </header>

      <main className="content">
        {loadError ? (
          <div className="empty" role="alert">
            <strong>계정 목록을 불러오지 못했습니다</strong>
            <p>{loadError}</p>
            <button type="button" className="button small" onClick={() => void reload()}>다시 시도</button>
          </div>
        ) : !accounts ? (
          <div className="empty" role="status"><p>불러오는 중</p></div>
        ) : (
          <>
            {waiting.length > 0 && (
              <section aria-label="승인 대기">
                <h2 className="section-label">승인 대기 {waiting.length}</h2>
                <AccountList accounts={waiting} me={session.uid} onSelect={setSelected} />
              </section>
            )}
            <section aria-label="임원">
              <h2 className="section-label">임원 {staff.length}</h2>
              <AccountList accounts={staff} me={session.uid} onSelect={setSelected} />
            </section>
            <p className="hint">앱에 한 번이라도 로그인한 계정이 여기에 나타납니다. 새 임원은 계정으로 로그인한 뒤 승인을 요청하면 됩니다.</p>
          </>
        )}
      </main>
      {toast}

      {selected && accounts && (
        <AccountSheet
          account={selected}
          accounts={accounts}
          isMe={selected.uid === session.uid}
          onClose={() => setSelected(null)}
          onSaved={() => { setSelected(null); show('권한을 저장했습니다'); void reload(); }}
        />
      )}
    </>
  );
}

function AccountList({ accounts, me, onSelect }: { accounts: Account[]; me: string; onSelect: (account: Account) => void }) {
  return (
    <ul className="list">
      {accounts.map((a) => (
        <li key={a.uid}>
          <button type="button" className="row" onClick={() => onSelect(a)}>
            <span className="avatar" aria-hidden="true">{(a.email[0] ?? '?').toUpperCase()}</span>
            <span className="row-text">
              <strong className="ellipsis">{a.email || '이메일 없음'}</strong>
              <small>{a.uid === me && '나 · '}{a.lastLoginAt ? `마지막 로그인 ${formatDate(a.lastLoginAt)}` : '로그인 기록 없음'}</small>
            </span>
            {a.title && <span className="badge accent">{a.title}</span>}
            {a.level === 'admin' && <span className="badge">관리자</span>}
            <ChevronIcon />
          </button>
        </li>
      ))}
    </ul>
  );
}

const formatDate = (iso: string) => new Date(iso).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric' });

interface SheetProps {
  account: Account;
  accounts: Account[];
  isMe: boolean;
  onClose: () => void;
  onSaved: () => void;
}

function AccountSheet({ account, accounts, isMe, onClose, onSaved }: SheetProps) {
  const [level, setLevel] = useState<Level>(account.level);
  const [title, setTitle] = useState<Title>(account.title);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const holder = title ? accounts.find((a) => a.uid !== account.uid && a.level !== 'none' && a.title === title) : undefined;
  const changed = level !== account.level || title !== account.title;

  async function save() {
    setSaving(true);
    setError('');
    try {
      await staffStore.save(account, level, level === 'none' ? '' : title, accounts);
      onSaved();
    } catch (err) {
      setError(describeError(err));
      setSaving(false);
    }
  }

  return (
    <Sheet title="권한 설정" onClose={onClose}>
      <div className="profile">
        <span className="avatar large" aria-hidden="true">{(account.email[0] ?? '?').toUpperCase()}</span>
        <div>
          <strong className="email">{account.email || '이메일 없음'}</strong>
          <small>{isMe ? '지금 로그인한 계정' : account.lastLoginAt ? `마지막 로그인 ${formatDate(account.lastLoginAt)}` : '로그인 기록 없음'}</small>
        </div>
      </div>

      <fieldset className="choice" disabled={isMe}>
        <legend>권한</legend>
        <div className="segmented">
          {(['none', 'staff', 'admin'] as Level[]).map((value) => (
            <label key={value}>
              <input type="radio" name="level" checked={level === value} onChange={() => setLevel(value)} />
              <span>{LEVEL_LABEL[value]}</span>
            </label>
          ))}
        </div>
        <small>
          {isMe ? '본인의 권한은 바꿀 수 없습니다. 다른 관리자에게 요청해 주세요.'
            : level === 'none' ? '앱을 사용할 수 없습니다.'
            : level === 'staff' ? '명부와 가입 신청 등 앱의 기능을 사용합니다.'
            : '임원의 기능에 더해 이 화면에서 권한을 설정할 수 있습니다.'}
        </small>
      </fieldset>

      <fieldset className="choice" disabled={level === 'none'}>
        <legend>직책</legend>
        <div className="segmented">
          {(['', ...TITLES] as Title[]).map((value) => (
            <label key={value || 'none'}>
              <input type="radio" name="title" checked={(level === 'none' ? '' : title) === value} onChange={() => setTitle(value)} />
              <span>{value || '없음'}</span>
            </label>
          ))}
        </div>
        {holder && level !== 'none' && <small>지금 {title}은 {holder.email}입니다. 저장하면 이 계정으로 바뀝니다.</small>}
      </fieldset>

      {error && <p className="error" role="alert">{error}</p>}
      <div className="actions">
        <button type="button" className="button primary" onClick={save} disabled={saving || !changed}>{saving ? '저장 중' : '저장'}</button>
      </div>
    </Sheet>
  );
}
