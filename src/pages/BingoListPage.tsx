import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useSession } from '../auth/AuthGate';
import LoadError from '../components/LoadError';
import PageHeader from '../components/PageHeader';
import PullToRefresh from '../components/PullToRefresh';
import Skeleton from '../components/Skeleton';
import { ChevronIcon, PlusIcon } from '../components/icons';
import { BINGO_STATUS_LABEL, bingoStore, type Bingo } from '../data/bingo';
import { describeError } from '../data/firebase';
import { semesterLabel } from '../data/members';
import { useCached } from '../data/screenCache';

// 빙고 이벤트 목록. 조마다 같은 빙고판을 채우며 점수를 겨루는 이벤트를 여러 개 만들어 운영한다.
// 운영진 누구나 들어와 기록하고, 만들기와 설정은 회장·부회장만 한다.
export default function BingoListPage() {
  const { isManager } = useSession();
  const [bingos, setBingos] = useCached<Bingo[]>('bingos');
  const [loadError, setLoadError] = useState('');

  const reload = useCallback(async () => {
    setLoadError('');
    try {
      setBingos(await bingoStore.list());
    } catch (error) {
      setLoadError(describeError(error));
    }
  }, [setBingos]);

  useEffect(() => { void reload(); }, [reload]);

  return (
    <>
      <PageHeader title="빙고 이벤트" back={{ to: '/more', label: '더보기' }} count={bingos?.length ?? null} countUnit="개" />
      <PullToRefresh onRefresh={reload} />
      <main className="content">
        {loadError ? (
          <LoadError title="이벤트를 불러오지 못했습니다" message={loadError} onRetry={() => void reload()} />
        ) : bingos === null ? (
          <Skeleton kind="cards" />
        ) : bingos.length === 0 ? (
          <div className="empty">
            <strong>만든 이벤트가 없습니다</strong>
            {isManager && <Link to="/more/bingo/new" className="button small">이벤트 만들기</Link>}
          </div>
        ) : (
          <ul className="cards">
            {bingos.map((bingo) => (
              <li key={bingo.id}>
                <Link to={`/more/bingo/${bingo.id}`} className="card">
                  <div className="card-top">
                    <span className="badges">
                      <span className={`badge ${bingo.status === 'open' ? 'accent' : ''}`}>{BINGO_STATUS_LABEL[bingo.status]}</span>
                      <span className="badge dashed">{semesterLabel(bingo.semester)}</span>
                    </span>
                    <ChevronIcon />
                  </div>
                  <strong>{bingo.title}</strong>
                  <small>{bingo.size}×{bingo.size} · {bingo.teams.length}개 조{bingo.extras.length > 0 && ` · 추가 미션 ${bingo.extras.length}개`}</small>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </main>

      {isManager && bingos !== null && bingos.length > 0 && (
        <div className="fab-stack">
          <Link to="/more/bingo/new" className="fab" aria-label="이벤트 만들기"><PlusIcon /></Link>
        </div>
      )}
    </>
  );
}
