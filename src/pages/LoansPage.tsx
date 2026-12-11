import { useEffect, useState } from 'react';
import PageHeader from '../components/PageHeader';
import { useToast } from '../components/Toast';
import { equipmentStore, isOverdue, type GearLoan } from '../data/equipment';
import { describeError } from '../data/firebase';
import { LoanList, LoanSheet } from './GearView';
import Skeleton from '../components/Skeleton';
import { useCached } from '../data/screenCache';

// 비품 대여 기록. 지금 빌려 간 것과 반납이 끝난 것을 모두 보여주고, 실시간으로 바뀐다.
// 대여 중인 것은 위에, 그 아래로 최근 순이다.
export default function LoansPage() {
  const [loans, setLoans] = useCached<GearLoan[]>('loans');
  const [loadError, setLoadError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [open, setOpen] = useState<string | null>(null);
  const { show, toast } = useToast();

  useEffect(() => {
    setLoadError('');
    return equipmentStore.watchLoans(setLoans, (error) => setLoadError(describeError(error)));
  }, [attempt]);

  const active = (loans ?? []).filter((l) => l.status === 'borrowed');
  const returned = (loans ?? []).filter((l) => l.status === 'returned');
  const overdue = active.filter((l) => isOverdue(l)).length;
  const selected = open ? loans?.find((l) => l.id === open) ?? null : null;

  return (
    <>
      <PageHeader title="대여 기록" back={{ to: '/more', label: '더보기' }} count={loans?.length ?? null} countUnit="건" />
      <main className="content">
        {loadError ? (
          <div className="empty" role="alert">
            <strong>대여 기록을 불러오지 못했습니다</strong>
            <p>{loadError}</p>
            <button type="button" className="button small" onClick={() => setAttempt((n) => n + 1)}>다시 시도</button>
          </div>
        ) : loans === null ? (
          <Skeleton />
        ) : loans.length === 0 ? (
          <div className="empty">
            <strong>대여 기록이 없습니다</strong>
            <p>부원이 비품을 빌리면 여기에 남습니다.</p>
          </div>
        ) : (
          <>
            {active.length > 0 && (
              <section aria-label="대여 중">
                <h2 className="section-label">대여 중 {active.length}{overdue > 0 && ` · 반납 지남 ${overdue}`}</h2>
                <LoanList loans={active} onSelect={setOpen} showItem />
              </section>
            )}
            {returned.length > 0 && (
              <section aria-label="반납 완료">
                <h2 className="section-label">반납 완료 {returned.length}</h2>
                <LoanList loans={returned} onSelect={setOpen} showItem />
              </section>
            )}
          </>
        )}
      </main>
      {toast}

      {selected && <LoanSheet loan={selected} onClose={() => setOpen(null)} onDone={(message) => { setOpen(null); show(message); }} />}
    </>
  );
}
