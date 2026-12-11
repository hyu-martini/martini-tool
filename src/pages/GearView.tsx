import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import Sheet from '../components/Sheet';
import { useToast } from '../components/Toast';
import { CheckIcon, ChevronIcon, PlusIcon } from '../components/icons';
import {
  availableOf, equipmentStore, formatDay, formatMoment, isOverdue, MAX_PHOTO_LENGTH, shrinkPhoto,
  type GearItem, type GearLoan,
} from '../data/equipment';
import { describeError } from '../data/firebase';
import Skeleton from '../components/Skeleton';
import { useCached } from '../data/screenCache';

const digits = (value: string) => value.replace(/\D/g, '');

// 운영진의 대여 비품 화면. 지금 빌려 간 사람과 비품 목록을 실시간으로 지켜본다.
// 반납이 끝난 기록까지 모아 보는 화면은 더보기의 대여 기록(LoansPage.tsx)이다.
export default function GearView() {
  const [gear, setGear] = useCached<GearItem[]>('gear');
  const [loans, setLoans] = useCached<GearLoan[]>('loans');
  const [loadError, setLoadError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [openGear, setOpenGear] = useState<string | 'new' | null>(null);
  const [openLoan, setOpenLoan] = useState<string | null>(null);
  const { show, toast } = useToast();

  useEffect(() => {
    setLoadError('');
    const fail = (error: unknown) => setLoadError(describeError(error));
    const stopGear = equipmentStore.watchGear(setGear, fail);
    const stopLoans = equipmentStore.watchLoans(setLoans, fail);
    return () => { stopGear(); stopLoans(); };
  }, [attempt]);

  if (loadError) {
    return (
      <div className="empty" role="alert">
        <strong>대여 비품을 불러오지 못했습니다</strong>
        <p>{loadError}</p>
        <button type="button" className="button small" onClick={() => setAttempt((n) => n + 1)}>다시 시도</button>
      </div>
    );
  }
  if (gear === null || loans === null) return <Skeleton />;

  const active = loans.filter((l) => l.status === 'borrowed');
  const selectedGear = openGear && openGear !== 'new' ? gear.find((g) => g.id === openGear) ?? null : null;
  const selectedLoan = openLoan ? loans.find((l) => l.id === openLoan) ?? null : null;

  return (
    <>
      <section aria-label="지금 대여 중">
            <h2 className="section-label">지금 대여 중 {active.length}</h2>
            {active.length === 0 ? <p className="hint flush">빌려 간 비품이 없습니다.</p> : <LoanList loans={active} onSelect={setOpenLoan} showItem />}
          </section>

          <section aria-label="비품 목록">
            <h2 className="section-label">비품 {gear.length}</h2>
            {gear.length === 0 ? (
              <div className="empty">
                <strong>등록된 대여 비품이 없습니다</strong>
                <p>빌려 쓰는 물건의 위치와 주의 사항을 적어 두세요.</p>
                <button type="button" className="button small" onClick={() => setOpenGear('new')}>비품 추가</button>
              </div>
            ) : (
              <ul className="list">
                {gear.map((item) => (
                  <li key={item.id}>
                    <button type="button" className="row" onClick={() => setOpenGear(item.id)}>
                      {item.photo ? <img className="thumb" src={item.photo} alt="" /> : <span className="thumb" aria-hidden="true">{item.name.slice(0, 1)}</span>}
                      <span className="row-text">
                        <strong>{item.name}</strong>
                        <small>보유 {item.quantity}개{item.location && ` · ${item.location}`}</small>
                      </span>
                      {!item.lendable ? <span className="badge">대여 중지</span>
                        : item.borrowed > 0 ? <span className="badge accent">{availableOf(item) === 0 ? '모두 대여 중' : `${item.borrowed}개 대여 중`}</span>
                          : null}
                      <ChevronIcon />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

      <div className="fab-stack">
        <button type="button" className="fab" onClick={() => setOpenGear('new')} aria-label="대여 비품 추가"><PlusIcon /></button>
      </div>
      {toast}

      {(openGear === 'new' || selectedGear) && (
        <GearSheet
          item={selectedGear}
          loans={selectedGear ? loans.filter((l) => l.gearId === selectedGear.id) : []}
          onClose={() => setOpenGear(null)}
          onDone={(message) => { setOpenGear(null); show(message); }}
          onLoan={(loan) => { setOpenGear(null); setOpenLoan(loan.id); }}
        />
      )}
      {selectedLoan && (
        <LoanSheet loan={selectedLoan} onClose={() => setOpenLoan(null)} onDone={(message) => { setOpenLoan(null); show(message); }} />
      )}
    </>
  );
}

// 대여 기록 목록. 반납 예정일이 지난 것은 빨갛게 표시한다.
export function LoanList({ loans, onSelect, showItem }: { loans: GearLoan[]; onSelect: (id: string) => void; showItem?: boolean }) {
  return (
    <ul className="list">
      {loans.map((loan) => (
        <li key={loan.id}>
          <button type="button" className="row" onClick={() => onSelect(loan.id)}>
            <span className="avatar" aria-hidden="true">{loan.name.slice(0, 1)}</span>
            <span className="row-text">
              <strong>{loan.name}{showItem && ` · ${loan.gearName}`}{loan.quantity > 1 && ` ${loan.quantity}개`}</strong>
              <small>
                {formatMoment(loan.borrowedAt)} 대여
                {loan.status === 'returned' ? ` · ${formatMoment(loan.returnedAt)} 반납` : loan.dueDate ? ` · ${formatDay(loan.dueDate)}까지` : ''}
              </small>
            </span>
            {isOverdue(loan) ? <span className="badge alert-soft">반납 지남</span>
              : loan.status === 'borrowed' ? <span className="badge accent">대여 중</span>
                : <span className="badge">반납</span>}
            <ChevronIcon />
          </button>
        </li>
      ))}
    </ul>
  );
}

// 대여 기록 한 건. 대여 중이면 운영진이 대신 반납 처리할 수 있고, 반납된 기록은 지울 수 있다.
export function LoanSheet({ loan, onClose, onDone }: { loan: GearLoan; onClose: () => void; onDone: (message: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [confirming, setConfirming] = useState(false);
  const borrowed = loan.status === 'borrowed';

  async function run(action: () => Promise<void>, message: string) {
    setBusy(true);
    setError('');
    try {
      await action();
      onDone(message);
    } catch (err) {
      setError(describeError(err));
      setBusy(false);
    }
  }

  return (
    <Sheet title="대여 기록" onClose={onClose}>
      <div className="profile">
        <span className="avatar large" aria-hidden="true">{loan.name.slice(0, 1)}</span>
        <div>
          <strong>{loan.name}</strong>
          <small>{loan.studentId}</small>
        </div>
      </div>
      <dl className="detail">
        <div><dt>비품</dt><dd>{loan.gearName} {loan.quantity}개</dd></div>
        <div><dt>대여</dt><dd>{formatMoment(loan.borrowedAt)}{loan.lentBy === 'staff' && <><br /><small>운영진이 대신 적음</small></>}</dd></div>
        {loan.dueDate && <div><dt>반납 예정</dt><dd>{formatDay(loan.dueDate)}{isOverdue(loan) && ' · 지남'}</dd></div>}
        <div><dt>반납</dt><dd>{borrowed ? '아직 반납하지 않음' : <>{formatMoment(loan.returnedAt)}{loan.returnedBy === 'staff' && <><br /><small>운영진이 반납 처리함</small></>}</>}</dd></div>
        {loan.note && <div><dt>용도</dt><dd className="note">{loan.note}</dd></div>}
      </dl>

      {error && <p className="error" role="alert">{error}</p>}

      {confirming ? (
        <div className="confirm">
          <p>
            {borrowed ? `${loan.name} 님의 ${loan.gearName} 대여를 반납 처리할까요?` : '이 대여 기록을 삭제할까요?'}
            <br /><small>{borrowed ? '비품이 제자리에 돌아온 것을 확인한 뒤 눌러 주세요.' : '되돌릴 수 없습니다.'}</small>
          </p>
          <div className="actions">
            <button type="button" className="button" onClick={() => setConfirming(false)}>취소</button>
            {borrowed
              ? <button type="button" className="button primary" disabled={busy} onClick={() => void run(() => equipmentStore.returnLoan(loan, 'staff'), '반납 처리했습니다')}>반납 처리</button>
              : <button type="button" className="button danger" disabled={busy} onClick={() => void run(() => equipmentStore.removeLoan(loan), '기록을 삭제했습니다')}>삭제</button>}
          </div>
        </div>
      ) : (
        <div className="actions">
          {borrowed
            ? <button type="button" className="button" onClick={() => setConfirming(true)}>반납 처리</button>
            : <button type="button" className="button danger-text narrow" onClick={() => setConfirming(true)}>기록 삭제</button>}
          <button type="button" className="button primary" onClick={onClose}>닫기</button>
        </div>
      )}
    </Sheet>
  );
}

interface GearSheetProps {
  item: GearItem | null; // null이면 새 비품
  loans: GearLoan[]; // 이 비품의 대여 기록
  onClose: () => void;
  onDone: (message: string) => void;
  onLoan: (loan: GearLoan) => void;
}

// 대여 비품. 있는 것은 먼저 안내와 대여 현황을 보여주고, 수정을 누르면 입력 칸으로 바뀐다.
function GearSheet({ item, loans, onClose, onDone, onLoan }: GearSheetProps) {
  const [editing, setEditing] = useState(!item);
  const [form, setForm] = useState({
    name: item?.name ?? '',
    quantity: String(item?.quantity ?? 1),
    location: item?.location ?? '',
    description: item?.description ?? '',
    precautions: item?.precautions ?? '',
    photo: item?.photo ?? '',
    lendable: item?.lendable ?? true,
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const set = (key: 'name' | 'location' | 'description' | 'precautions') => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }));

  async function run(action: () => Promise<string>) {
    setBusy(true);
    setError('');
    try {
      onDone(await action());
    } catch (err) {
      setError(describeError(err));
      setBusy(false);
    }
  }

  async function pickPhoto(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    try {
      const photo = await shrinkPhoto(file, MAX_PHOTO_LENGTH);
      setForm((f) => ({ ...f, photo }));
    } catch (err) {
      setError(err instanceof Error && err.message.startsWith('사진') ? err.message : '사진을 읽지 못했습니다. 다른 사진을 골라 주세요.');
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    void run(async () => {
      await equipmentStore.saveGear({ id: item?.id, ...form, quantity: Number(form.quantity || 0) });
      return item ? '저장했습니다' : '비품을 추가했습니다';
    });
  }

  if (item && !editing) {
    const active = loans.filter((l) => l.status === 'borrowed');
    return (
      <Sheet title={item.name} onClose={onClose}>
        {item.photo && <img className="photo" src={item.photo} alt={`${item.name} 사진`} />}
        <dl className="detail">
          <div><dt>수량</dt><dd>보유 {item.quantity}개 · 남음 {availableOf(item)}개{!item.lendable && ' · 대여 중지'}</dd></div>
          {item.location && <div><dt>위치</dt><dd>{item.location}</dd></div>}
          {item.description && <div><dt>설명</dt><dd className="note">{item.description}</dd></div>}
          {item.precautions && <div><dt>주의</dt><dd className="note">{item.precautions}</dd></div>}
        </dl>

        <section aria-label="빌려 간 사람">
          <h2 className="section-label">빌려 간 사람 {active.length}</h2>
          {active.length === 0 ? <p className="hint flush">지금 빌려 간 사람이 없습니다.</p> : <LoanList loans={active} onSelect={(id) => onLoan(active.find((l) => l.id === id)!)} />}
        </section>
        <div className="actions">
          <button type="button" className="button" onClick={() => setEditing(true)}>수정</button>
          <button type="button" className="button primary" onClick={onClose}>닫기</button>
        </div>
      </Sheet>
    );
  }

  return (
    <Sheet title={item ? '비품 수정' : '대여 비품 추가'} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <div className="photo-field">
          {form.photo ? <img className="photo" src={form.photo} alt="고른 사진" /> : <div className="photo empty-photo">사진 없음</div>}
          <div className="actions">
            <button type="button" className="button small" onClick={() => fileInput.current?.click()}>{form.photo ? '사진 바꾸기' : '사진 고르기'}</button>
            {form.photo && <button type="button" className="button small" onClick={() => setForm((f) => ({ ...f, photo: '' }))}>사진 빼기</button>}
          </div>
          <input ref={fileInput} type="file" accept="image/*" hidden onChange={(e) => void pickPhoto(e)} />
        </div>
        <label className="field">
          <span>이름 <em aria-hidden="true">*</em></span>
          <input value={form.name} onChange={set('name')} autoComplete="off" required maxLength={60} />
        </label>
        <label className="field">
          <span>보유 수량 <em aria-hidden="true">*</em></span>
          <input value={form.quantity} onChange={(e) => setForm((f) => ({ ...f, quantity: digits(e.target.value).slice(0, 4) }))} inputMode="numeric" autoComplete="off" required maxLength={4} />
          {item && item.borrowed > 0 && <small>지금 {item.borrowed}개가 대여 중이라 그보다 적게 할 수 없습니다.</small>}
        </label>
        <label className="field">
          <span>보관 위치</span>
          <input value={form.location} onChange={set('location')} autoComplete="off" maxLength={100} placeholder="동아리방 책장 아래 칸" />
        </label>
        <label className="field">
          <span>설명</span>
          <textarea value={form.description} onChange={set('description')} rows={3} maxLength={1000} />
        </label>
        <label className="field">
          <span>주의 사항</span>
          <textarea value={form.precautions} onChange={set('precautions')} rows={3} maxLength={1000} placeholder="사용 후 씻어서 말려 주세요 등" />
        </label>
        <button type="button" className={`check-row ${form.lendable ? 'on' : ''}`} role="checkbox" aria-checked={form.lendable} onClick={() => setForm((f) => ({ ...f, lendable: !f.lendable }))}>
          <span className="check-box" aria-hidden="true">{form.lendable && <CheckIcon />}</span>
          <span className="row-text">
            <strong>대여 가능</strong>
            <small>끄면 부원 화면에서 빌릴 수 없습니다</small>
          </span>
        </button>

        {error && <p className="error" role="alert">{error}</p>}

        {removing && item ? (
          <div className="confirm">
            <p>{item.name} 비품을 삭제할까요?<br /><small>사진과 안내가 지워지며 되돌릴 수 없습니다. 대여 기록은 남습니다.</small></p>
            <div className="actions">
              <button type="button" className="button" onClick={() => setRemoving(false)}>취소</button>
              <button type="button" className="button danger" disabled={busy} onClick={() => void run(async () => { await equipmentStore.removeGear(item); return '비품을 삭제했습니다'; })}>삭제</button>
            </div>
          </div>
        ) : (
          <div className="actions">
            {item && <button type="button" className="button danger-text narrow" onClick={() => setRemoving(true)} disabled={busy}>삭제</button>}
            <button type="submit" className="button primary" disabled={busy}>{busy ? '저장 중' : '저장'}</button>
          </div>
        )}
      </form>
    </Sheet>
  );
}
