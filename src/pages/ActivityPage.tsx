import { useCallback, useEffect, useState } from 'react';
import LoadError from '../components/LoadError';
import PageHeader from '../components/PageHeader';
import PullToRefresh from '../components/PullToRefresh';
import SelectField from '../components/SelectField';
import Skeleton from '../components/Skeleton';
import { AREAS, listActivity, type Activity } from '../data/activity';
import { describeError } from '../data/firebase';

const PAGE = 100;
const ALL = '전체';

const dayOf = (iso: string) => (iso ? new Date(iso).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', weekday: 'short' }) : '시각 없음');
const timeOf = (iso: string) => (iso ? new Date(iso).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', hour12: false }) : '');

// 날짜가 바뀌는 곳에서 묶는다. 기록은 이미 최근 순이다.
function groupByDay(rows: Activity[]): [string, Activity[]][] {
  const groups: [string, Activity[]][] = [];
  for (const row of rows) {
    const day = dayOf(row.at);
    const last = groups[groups.length - 1];
    if (last && last[0] === day) last[1].push(row);
    else groups.push([day, [row]]);
  }
  return groups;
}

// 변경 이력(활동 기록). 운영진이 앱에서 바꾼 것을 최근 순으로 보여준다 (누가, 언제, 어느 기능에서, 무엇을).
// 회장·부회장과 관리자 계정만 연다. 기록은 각 기능이 바꿀 때 저절로 남으며, 여기서는 읽기만 한다.
export default function ActivityPage() {
  const [rows, setRows] = useState<Activity[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const [max, setMax] = useState(PAGE);
  const [area, setArea] = useState(ALL);

  const reload = useCallback(async () => {
    setLoadError('');
    try {
      setRows(await listActivity(max));
    } catch (error) {
      setLoadError(describeError(error));
    }
  }, [max]);

  useEffect(() => { void reload(); }, [reload]);

  const visible = (rows ?? []).filter((row) => area === ALL || row.area === area);
  // 불러온 만큼 꽉 찼으면 더 오래된 기록이 남아 있을 수 있다.
  const mayHaveMore = rows !== null && rows.length >= max;

  return (
    <>
      <PageHeader title="변경 이력" back={{ to: '/more', label: '더보기' }} />
      <PullToRefresh onRefresh={reload} />
      <main className="content">
        {loadError ? (
          <LoadError title="변경 이력을 불러오지 못했습니다" message={loadError} onRetry={() => void reload()} />
        ) : rows === null ? (
          <Skeleton />
        ) : rows.length === 0 ? (
          <div className="empty">
            <strong>아직 기록이 없습니다</strong>
            <p>운영진이 명부, 행사, 재고 등을 바꾸면 여기에 남습니다.</p>
          </div>
        ) : (
          <>
            <SelectField label="기능" value={area} options={[ALL, ...AREAS].map((value) => ({ value, label: value }))} onChange={setArea} />
            {visible.length === 0 ? (
              <div className="empty compact"><p>이 기능의 기록이 없습니다.</p></div>
            ) : groupByDay(visible).map(([day, items]) => (
              <section key={day} aria-label={day}>
                <h2 className="section-label">{day}</h2>
                <ul className="list">
                  {items.map((item) => (
                    <li key={item.id}>
                      <div className="row static activity-row">
                        <time dateTime={item.at}>{timeOf(item.at)}</time>
                        <span className="row-text">
                          <strong>{item.text}</strong>
                          <small>{item.actor} · {item.area}</small>
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
            {mayHaveMore && <button type="button" className="button" onClick={() => setMax((n) => n + PAGE)}>이전 기록 더 보기</button>}
          </>
        )}
      </main>
    </>
  );
}
