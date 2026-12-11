// 대여 기록의 목록과, 한 건을 눌렀을 때 여는 창. 비품 탭의 대여 비품(GearView)과 더보기의 대여 기록(LoansPage)이 함께 쓴다.
import { useState } from 'react';
import Sheet from './Sheet';
import { ChevronIcon } from './icons';
import {
  equipmentStore, formatDay, formatMoment, formatShortDay, isOverdue, type GearLoan,
} from '../data/equipment';
import { describeError } from '../data/firebase';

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
                {formatShortDay(loan.borrowedAt)} 대여
                {loan.status === 'returned' ? ` · ${formatShortDay(loan.returnedAt)} 반납` : loan.dueDate ? ` · ${formatShortDay(loan.dueDate)}까지` : ''}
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
            {!borrowed && <><br /><small>되돌릴 수 없습니다.</small></>}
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
