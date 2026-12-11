import { useEffect, useState, type FormEvent } from 'react';
import { useLocation } from 'react-router-dom';
import type { MemberSession } from '../auth/memberSession';
import MemberHeader from '../components/MemberHeader';
import { consumeNoticeState } from '../components/NoticeBell';
import Sheet from '../components/Sheet';
import { useToast } from '../components/Toast';
import { BoxIcon, ChevronIcon } from '../components/icons';
import {
  availableOf, dayString, equipmentStore, formatDay, formatMoment, formatShortDay, isOverdue,
  type GearItem, type GearLoan,
} from '../data/equipment';
import { describeError } from '../data/firebase';
import Skeleton from '../components/Skeleton';
import { useCached } from '../data/screenCache';

const DAY = 86400000;

// 부원의 비품 화면. 빌릴 수 있는 비품을 보고 직접 대여·반납한다.
// 목록과 내 대여는 실시간이라, 다른 사람이 빌리거나 돌려놓으면 남은 수량이 바로 바뀐다.
export default function MemberEquipment({ member }: { member: MemberSession }) {
  const [gear, setGear] = useCached<GearItem[]>('gear');
  const [loans, setLoans] = useCached<GearLoan[]>(`my-loans:${member.studentId}`);
  const [loadError, setLoadError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [borrowing, setBorrowing] = useState<string | null>(null); // 비품 번호
  const [returning, setReturning] = useState<string | null>(null); // 대여 기록 번호
  const { show, toast } = useToast();

  useEffect(() => {
    setLoadError('');
    const fail = (error: unknown) => setLoadError(describeError(error));
    const stopGear = equipmentStore.watchGear(setGear, fail);
    const stopLoans = equipmentStore.watchMyLoans(member.studentId, setLoans, fail);
    return () => { stopGear(); stopLoans(); };
  }, [member.studentId, attempt]);

  // 알림에서 넘어왔으면 그 대여의 반납 창을 바로 연다.
  const openLoanId = (useLocation().state as { openLoan?: string } | null)?.openLoan;
  useEffect(() => {
    if (!openLoanId) return;
    setReturning(openLoanId);
    consumeNoticeState();
  }, [openLoanId]);

  const active = (loans ?? []).filter((l) => l.status === 'borrowed');
  const past = (loans ?? []).filter((l) => l.status === 'returned');
  // 대여를 멈춘 비품은 숨기되, 내가 들고 있는 것은 돌려놓을 곳을 알 수 있게 계속 보여준다.
  const holding = new Set(active.map((l) => l.gearId));
  const visible = (gear ?? []).filter((g) => g.lendable || holding.has(g.id));
  const gearOf = (id: string) => gear?.find((g) => g.id === id) ?? null;
  const openGear = borrowing ? gearOf(borrowing) : null;
  const openLoan = returning ? active.find((l) => l.id === returning) ?? null : null;

  return (
    <>
      <MemberHeader title="비품" />
      <main className="content">
        {loadError ? (
          <div className="empty" role="alert">
            <strong>비품을 불러오지 못했습니다</strong>
            <p>{loadError}</p>
            <button type="button" className="button small" onClick={() => setAttempt((n) => n + 1)}>다시 시도</button>
          </div>
        ) : gear === null || loans === null ? (
          <Skeleton />
        ) : (
          <>
            {active.length > 0 && (
              <section aria-label="내 대여">
                <h2 className="section-label">내가 빌린 것 {active.length}</h2>
                <ul className="list">
                  {active.map((loan) => (
                    <li key={loan.id}>
                      <div className="row static">
                        <span className="row-text">
                          <strong>{loan.gearName}{loan.quantity > 1 && ` ${loan.quantity}개`}</strong>
                          <small>{formatShortDay(loan.borrowedAt)} 대여{loan.dueDate && ` · ${formatShortDay(loan.dueDate)}까지`}</small>
                        </span>
                        {isOverdue(loan) && <span className="badge alert-soft">반납 지남</span>}
                        <button type="button" className="button small primary" onClick={() => setReturning(loan.id)}>반납</button>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <section aria-label="대여 비품">
              {active.length > 0 && <h2 className="section-label">빌릴 수 있는 비품</h2>}
              {visible.length === 0 ? (
                <div className="empty">
                  <BoxIcon />
                  <strong>빌릴 수 있는 비품이 없습니다</strong>
                </div>
              ) : (
                <ul className="list">
                  {visible.map((item) => {
                    const left = availableOf(item);
                    return (
                      <li key={item.id}>
                        <button type="button" className="row" onClick={() => setBorrowing(item.id)}>
                          {item.photo ? <img className="thumb" src={item.photo} alt="" /> : <span className="thumb" aria-hidden="true">{item.name.slice(0, 1)}</span>}
                          <span className="row-text">
                            <strong>{item.name}</strong>
                            {item.location && <small>{item.location}</small>}
                          </span>
                          <span className={`badge ${item.lendable && left > 0 ? 'accent' : ''}`}>
                            {!item.lendable ? '대여 중지' : left > 0 ? `${left}개 남음` : '모두 대여 중'}
                          </span>
                          <ChevronIcon />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            {past.length > 0 && (
              <details className="fold">
                <summary>지난 대여 <span>{past.length}</span><ChevronIcon /></summary>
                <ul className="list">
                  {past.map((loan) => (
                    <li key={loan.id}>
                      <div className="row static">
                        <span className="row-text">
                          <strong>{loan.gearName}{loan.quantity > 1 && ` ${loan.quantity}개`}</strong>
                          <small>{formatShortDay(loan.borrowedAt)} 대여 · {formatShortDay(loan.returnedAt)} 반납</small>
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </>
        )}
      </main>
      {toast}

      {openGear && (
        <BorrowSheet
          gear={openGear}
          member={member}
          mine={active.filter((l) => l.gearId === openGear.id)}
          onClose={() => setBorrowing(null)}
          onDone={() => { setBorrowing(null); show(`${openGear.name}을(를) 대여했습니다`); }}
          onReturn={(loan) => { setBorrowing(null); setReturning(loan.id); }}
        />
      )}
      {openLoan && (
        <ReturnSheet
          loan={openLoan}
          gear={gearOf(openLoan.gearId)}
          onClose={() => setReturning(null)}
          onDone={() => { setReturning(null); show('반납했습니다'); }}
        />
      )}
    </>
  );
}

interface BorrowProps {
  gear: GearItem;
  member: MemberSession;
  mine: GearLoan[]; // 이 비품을 내가 지금 빌리고 있는 기록
  onClose: () => void;
  onDone: () => void;
  onReturn: (loan: GearLoan) => void;
}

// 비품 안내와 대여. 수량이 여러 개인 비품만 수량을 고르게 한다.
function BorrowSheet({ gear, member, mine, onClose, onDone, onReturn }: BorrowProps) {
  const left = availableOf(gear);
  const [quantity, setQuantity] = useState(1);
  const [dueDate, setDueDate] = useState(() => dayString(new Date(Date.now() + 7 * DAY)));
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const canBorrow = gear.lendable && left > 0;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await equipmentStore.borrow({ gear, borrower: { studentId: member.studentId, name: member.name, semester: member.semester }, quantity: Math.min(quantity, left), note, dueDate, by: 'member' });
      onDone();
    } catch (err) {
      setError(describeError(err));
      setBusy(false);
    }
  }

  return (
    <Sheet title={gear.name} onClose={onClose}>
      {gear.photo && <img className="photo" src={gear.photo} alt={`${gear.name} 사진`} />}
      <dl className="detail">
        <div><dt>남은 수량</dt><dd>{gear.lendable ? `${left}개 (전체 ${gear.quantity}개)` : '지금은 대여하지 않습니다'}</dd></div>
        {gear.location && <div><dt>위치</dt><dd>{gear.location}</dd></div>}
        {gear.description && <div><dt>설명</dt><dd className="note">{gear.description}</dd></div>}
        {gear.precautions && <div><dt>주의</dt><dd className="note">{gear.precautions}</dd></div>}
      </dl>

      {mine.map((loan) => (
        <div key={loan.id} className="notice-row">
          <span className="row-text">
            <strong>지금 빌리고 있습니다{loan.quantity > 1 && ` (${loan.quantity}개)`}</strong>
            <small>{formatMoment(loan.borrowedAt)}부터{loan.dueDate && ` · ${formatDay(loan.dueDate)}까지`}</small>
          </span>
          <button type="button" className="button small" onClick={() => onReturn(loan)}>반납</button>
        </div>
      ))}

      {canBorrow ? (
        <form className="form" onSubmit={submit}>
          {left > 1 && (
            <div className="field">
              <span>수량</span>
              <div className="stepper">
                <button type="button" onClick={() => setQuantity((n) => Math.max(1, n - 1))} disabled={quantity <= 1} aria-label="수량 줄이기">−</button>
                <output aria-live="polite">{Math.min(quantity, left)}개</output>
                <button type="button" onClick={() => setQuantity((n) => Math.min(left, n + 1))} disabled={quantity >= left} aria-label="수량 늘리기">+</button>
              </div>
            </div>
          )}
          <label className="field">
            <span>반납 예정일</span>
            <input type="date" value={dueDate} min={dayString()} onChange={(e) => setDueDate(e.target.value)} />
          </label>
          <label className="field">
            <span>용도</span>
            <input value={note} onChange={(e) => setNote(e.target.value)} autoComplete="off" maxLength={200} placeholder="조 모임, 개인 연습 등" />
          </label>
          {error && <p className="error" role="alert">{error}</p>}
          <div className="actions">
            <button type="submit" className="button primary" disabled={busy}>{busy ? '대여하는 중' : '대여하기'}</button>
          </div>
        </form>
      ) : (
        <div className="actions">
          <button type="button" className="button primary" onClick={onClose}>닫기</button>
        </div>
      )}
    </Sheet>
  );
}

// 반납 확인. 돌려놓을 곳과 주의 사항을 다시 보여준다.
function ReturnSheet({ loan, gear, onClose, onDone }: { loan: GearLoan; gear: GearItem | null; onClose: () => void; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function confirm() {
    setBusy(true);
    setError('');
    try {
      await equipmentStore.returnLoan(loan, 'member');
      onDone();
    } catch (err) {
      setError(describeError(err));
      setBusy(false);
    }
  }

  return (
    <Sheet title={`${loan.gearName} 반납`} onClose={onClose}>
      <dl className="detail">
        <div><dt>대여</dt><dd>{formatMoment(loan.borrowedAt)}{loan.quantity > 1 && ` · ${loan.quantity}개`}</dd></div>
        {gear?.location && <div><dt>돌려놓을 곳</dt><dd>{gear.location}</dd></div>}
        {gear?.precautions && <div><dt>주의</dt><dd className="note">{gear.precautions}</dd></div>}
      </dl>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="actions">
        <button type="button" className="button" onClick={onClose} disabled={busy}>취소</button>
        <button type="button" className="button primary" onClick={() => void confirm()} disabled={busy}>{busy ? '처리 중' : '반납했습니다'}</button>
      </div>
    </Sheet>
  );
}
