import LoadError from '../components/LoadError';
import { useCallback, useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import PageHeader from '../components/PageHeader';
import Sheet from '../components/Sheet';
import { useToast } from '../components/Toast';
import { ChevronIcon } from '../components/icons';
import { useSession } from '../auth/AuthGate';
import { describeError } from '../data/firebase';
import { displayName, MAX_NAME, SINGLE_TITLES, staffStore, TITLES, type Account, type Title } from '../data/staff';
import Skeleton from '../components/Skeleton';
import { useCached } from '../data/screenCache';

// 계정의 직책과 이름을 정하는 화면. 직책이 곧 권한이다. 회장·부회장과 관리자 계정만 연다.
export default function StaffPage() {
  const session = useSession();
  const [accounts, setAccounts] = useCached<Account[]>('staff');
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

  // 관리자 계정은 직책을 받은 운영진이 아니므로 맨 아래 구역에 따로 보여준다.
  const staff = accounts?.filter((a) => a.level === 'staff') ?? [];
  const admins = accounts?.filter((a) => a.level === 'admin') ?? [];
  const waiting = accounts?.filter((a) => a.level === 'none') ?? [];

  return (
    <>
      <PageHeader title="운영진 권한" back={{ to: '/more', label: '더보기' }} count={accounts ? staff.length : null} countUnit="명" />

      <main className="content">
        {loadError ? (
          <LoadError title="계정 목록을 불러오지 못했습니다" message={loadError} onRetry={() => void reload()} />
        ) : !accounts ? (
          <Skeleton />
        ) : (
          <>
            {waiting.length > 0 && (
              <section aria-label="승인 대기">
                <h2 className="section-label">승인 대기 {waiting.length}</h2>
                <AccountList accounts={waiting} me={session.uid} onSelect={setSelected} />
              </section>
            )}
            <section aria-label="운영진">
              <h2 className="section-label">운영진 {staff.length}</h2>
              {staff.length > 0 ? <AccountList accounts={staff} me={session.uid} onSelect={setSelected} /> : <p className="hint flush">직책을 받은 운영진이 없습니다</p>}
            </section>
            {admins.length > 0 && (
              <section aria-label="관리자">
                <h2 className="section-label">관리자 {admins.length}</h2>
                <AccountList accounts={admins} me={session.uid} onSelect={setSelected} />
              </section>
            )}
          </>
        )}
      </main>
      {toast}

      {selected && accounts && (
        <AccountSheet
          account={selected}
          accounts={accounts}
          isMe={selected.uid === session.uid}
          canRemove={session.isManager && session.title !== '부회장'}
          onClose={() => setSelected(null)}
          onSaved={() => { setSelected(null); show('저장했습니다'); void reload(); }}
          onDismissed={() => { setSelected(null); show('승인 대기에서 삭제했습니다'); void reload(); }}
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
            <span className="avatar" aria-hidden="true">{displayName(a).slice(0, 1).toUpperCase()}</span>
            <span className="row-text">
              <strong className="ellipsis">{displayName(a)}</strong>
              <small className="ellipsis">{a.uid === me && '나 · '}{a.name ? a.email : a.lastLoginAt ? `마지막 로그인 ${formatDate(a.lastLoginAt)}` : '로그인 기록 없음'}</small>
            </span>
            {a.level !== 'admin' && a.title && <span className={`badge ${SINGLE_TITLES.includes(a.title) ? 'accent' : ''}`}>{a.title}</span>}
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
  // 권한을 없애거나 회장을 정할 수 있는지. 관리자 계정과 회장만 할 수 있다 (firestore.rules의 isPresident와 같다).
  canRemove: boolean;
  onClose: () => void;
  onSaved: () => void;
  onDismissed: () => void;
}

const DESCRIPTION: Record<Title, string> = {
  '': '앱을 사용할 수 없습니다.',
  회장: '모든 기능을 사용합니다. 한 사람만 맡습니다.',
  부회장: '모든 기능을 사용합니다. 한 사람만 맡습니다.',
  운영진: '명부, 행사, 비품과 더보기의 회의록, 대여 기록을 사용합니다.',
};

function AccountSheet({ account, accounts, isMe, canRemove, onClose, onSaved, onDismissed }: SheetProps) {
  const [title, setTitle] = useState<Title>(account.title);
  const [name, setName] = useState(account.name);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [dismissing, setDismissing] = useState(false);
  // 관리자 계정은 직책 없이 모든 권한을 가지며 바꿀 수 없다.
  const isRoot = account.level === 'admin';

  const holder = SINGLE_TITLES.includes(title) ? accounts.find((a) => a.uid !== account.uid && a.level === 'staff' && a.title === title) : undefined;
  const changed = title !== account.title || name.trim() !== account.name;
  // 부회장은 이미 직책이 있는 계정을 없음으로 되돌리지 못한다.
  const removeLocked = !canRemove && account.title !== '';
  // 부회장은 회장을 정하지 못하고, 지금 회장인 계정의 직책도 바꾸지 못한다.
  const presidentLocked = !canRemove && account.title === '회장';
  // 이름은 권한이 있는 계정에만 붙는다. 직책을 없음으로 두면 이름도 함께 지워진다.
  const nameField = (
    <label className="field">
      <span>이름</span>
      <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" maxLength={MAX_NAME} placeholder="목록과 프로필에 보여줄 이름" disabled={!isRoot && !title} />
    </label>
  );

  async function save() {
    setSaving(true);
    setError('');
    try {
      await staffStore.save(account, title, name, accounts);
      onSaved();
    } catch (err) {
      setError(describeError(err));
      setSaving(false);
    }
  }

  // 승인 대기 계정을 목록에서 지운다.
  async function dismiss() {
    setSaving(true);
    setError('');
    try {
      await staffStore.dismiss(account);
      onDismissed();
    } catch (err) {
      setError(describeError(err));
      setSaving(false);
    }
  }

  return (
    <Sheet title={isRoot ? '관리자 계정' : '직책 설정'} onClose={onClose}>
      <div className="profile">
        <span className="avatar large" aria-hidden="true">{displayName(account).slice(0, 1).toUpperCase()}</span>
        <div>
          <strong className="email">{account.email || '이메일 없음'}</strong>
          <small>{isMe ? '지금 로그인한 계정' : account.lastLoginAt ? `마지막 로그인 ${formatDate(account.lastLoginAt)}` : '로그인 기록 없음'}</small>
        </div>
      </div>

      {isRoot ? (
        <>
          <p className="note-box">관리자 계정입니다. 직책 없이 모든 기능을 사용하며, 직책을 지정하거나 권한을 바꿀 수 없습니다. 이름만 바꿀 수 있습니다.</p>
          {nameField}
          {error && <p className="error" role="alert">{error}</p>}
          <div className="actions">
            <button type="button" className="button primary" onClick={save} disabled={saving || !changed}>{saving ? '저장 중' : '저장'}</button>
          </div>
        </>
      ) : (
        <>
          <fieldset className="choice" disabled={isMe || presidentLocked}>
            <legend>직책</legend>
            <div className="segmented">
              {(['', ...TITLES] as Title[]).map((value) => (
                <label key={value || 'none'}>
                  <input type="radio" name="title" checked={title === value} onChange={() => setTitle(value)} disabled={!canRemove && (value === '회장' || (value === '' && account.title !== ''))} />
                  <span>{value || '없음'}</span>
                </label>
              ))}
            </div>
            <small>{isMe ? '본인의 직책은 바꿀 수 없습니다.' : DESCRIPTION[title]}</small>
            {removeLocked && !isMe && <small>{presidentLocked ? '회장의 직책은 회장만 바꿀 수 있습니다.' : '회장을 정하거나 직책을 없음으로 되돌리는 것은 회장만 할 수 있습니다.'}</small>}
            {!canRemove && !removeLocked && !isMe && <small>회장은 회장만 정할 수 있습니다.</small>}
            {holder && !isMe && <small>지금 {title}은 {holder.email}입니다. 저장하면 이 계정이 {title}이 되고, 그 계정은 운영진이 됩니다.</small>}
          </fieldset>
          {nameField}

          {error && <p className="error" role="alert">{error}</p>}
          <div className="actions">
            <button type="button" className="button primary" onClick={save} disabled={saving || !changed}>{saving ? '저장 중' : '저장'}</button>
          </div>
          {account.level === 'none' && !isMe && (dismissing ? (
            <div className="confirm">
              <p>승인 대기에서 삭제할까요?<br /><small>이 계정이 다시 로그인하면 승인 대기에 다시 나타납니다.</small></p>
              <div className="actions">
                <button type="button" className="button" onClick={() => setDismissing(false)} disabled={saving}>취소</button>
                <button type="button" className="button danger" onClick={() => void dismiss()} disabled={saving}>삭제</button>
              </div>
            </div>
          ) : (
            <button type="button" className="button danger-text" onClick={() => setDismissing(true)}>승인 대기에서 삭제</button>
          ))}
        </>
      )}
    </Sheet>
  );
}