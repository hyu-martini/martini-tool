import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useSession } from '../auth/AuthGate';
import type { MemberSession } from '../auth/memberSession';
import LoadError from '../components/LoadError';
import PageHeader from '../components/PageHeader';
import PullToRefresh from '../components/PullToRefresh';
import Sheet from '../components/Sheet';
import Skeleton from '../components/Skeleton';
import { useToast } from '../components/Toast';
import { CheckIcon, ChevronIcon } from '../components/icons';
import {
  BINGO_STATUS_LABEL, bingoStore, itemOf, NOTE_MAX, rankTeams,
  type Bingo, type BingoRecord, type BingoRecordKind, type BingoTeam,
} from '../data/bingo';
import { describeError } from '../data/firebase';

const formatDone = (iso: string) => (iso ? new Date(iso).toLocaleString('ko-KR', { month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }) : '');
// datetime-local 입력칸이 쓰는 모양 ("2026-12-12T19:00"), 기기의 시간대 기준.
function toLocalInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

// 기록 창이 다루는 대상: 어느 조의 어느 칸(또는 추가 미션)인지, 고치는 것이면 그 기록.
interface Target {
  team: BingoTeam;
  kind: BingoRecordKind;
  itemId: string;
  record: BingoRecord | null;
}

// 빙고 이벤트 하나의 화면. 위에 조별 순위가 있고, 조를 누르면 그 조의 빙고판과 점수, 기록이 나온다.
// 운영진은 칸이나 미션을 눌러 기록하고 고친다. 부원 화면(member를 준다)에서는 읽기만 하고, 자기 조가 먼저 열린다.
export default function BingoBoardPage({ member }: { member?: MemberSession }) {
  const { id = '' } = useParams();
  const session = useSession();
  const canRecord = !member;
  const studentId = member?.studentId;
  // undefined: 불러오는 중, null: 없는 이벤트
  const [bingo, setBingo] = useState<Bingo | null | undefined>(undefined);
  const [records, setRecords] = useState<BingoRecord[]>([]);
  const [myTeam, setMyTeam] = useState<string | null>(null);
  const [teamId, setTeamId] = useState<string | null>(null);
  const [target, setTarget] = useState<Target | null>(null);
  const [loadError, setLoadError] = useState('');
  const { show, toast } = useToast();

  const reload = useCallback(async () => {
    setLoadError('');
    try {
      const found = await bingoStore.get(id);
      setRecords(found ? await bingoStore.records(found.id) : []);
      // 내 조는 못 읽어도 판은 보여준다.
      const mine = found && studentId ? await bingoStore.myTeam(found.id, studentId).catch(() => null) : null;
      setMyTeam(mine);
      setTeamId((current) => current ?? mine);
      setBingo(found);
    } catch (error) {
      setLoadError(describeError(error));
    }
  }, [id, studentId]);

  useEffect(() => { void reload(); }, [reload]);

  const back = member ? { to: '/events', label: '행사 목록' } : { to: '/more/bingo', label: '빙고 이벤트' };
  const header = (
    <PageHeader
      title="빙고 이벤트"
      back={back}
      action={bingo && canRecord && session.isManager ? <Link to={`/more/bingo/${bingo.id}/edit`} className="button quiet">설정</Link> : undefined}
    />
  );

  if (loadError || !bingo) {
    return (
      <>
        {header}
        <main className="content">
          {loadError ? (
            <LoadError title="이벤트를 불러오지 못했습니다" message={loadError} onRetry={() => void reload()} />
          ) : bingo === undefined ? (
            <Skeleton kind="cards" />
          ) : (
            <div className="empty"><strong>이벤트를 찾을 수 없습니다</strong></div>
          )}
        </main>
      </>
    );
  }

  const ranking = rankTeams(bingo, records);
  // 고른 조가 없으면 1위 조를 보여준다.
  const current = ranking.find((r) => r.team.id === teamId) ?? ranking[0];
  const team = current.team;
  const score = current.score;
  const teamRecords = records.filter((r) => r.teamId === team.id);
  const open = (kind: BingoRecordKind, itemId: string, record: BingoRecord | null) => { if (canRecord) setTarget({ team, kind, itemId, record }); };

  return (
    <>
      {header}
      <PullToRefresh onRefresh={reload} />
      <main className="content">
        <section className="card">
          <div className="card-top">
            <span className="badges">
              <span className={`badge ${bingo.status === 'open' ? 'accent' : ''}`}>{BINGO_STATUS_LABEL[bingo.status]}</span>
              <span className="badge dashed">{bingo.size}×{bingo.size} · {bingo.teams.length}개 조</span>
            </span>
          </div>
          <strong className="event-title">{bingo.title}</strong>
          {bingo.description && <small className="bingo-desc">{bingo.description}</small>}
        </section>

        <section aria-label="순위">
          <h2 className="section-label">순위</h2>
          <ul className="list">
            {ranking.map(({ team: t, score: s, rank }) => (
              <li key={t.id}>
                <button type="button" className={`row rank-row ${t.id === team.id ? 'on' : ''}`} aria-pressed={t.id === team.id} onClick={() => setTeamId(t.id)}>
                  <span className="avatar" aria-hidden="true">{rank}</span>
                  <span className="row-text">
                    <strong>{t.name}{t.id === myTeam && <span className="badge accent"> 내 조</span>}</strong>
                    <small>{s.doneCells}/{bingo.cells.length}칸{s.lines > 0 && ` · ${s.lines}줄`}</small>
                  </span>
                  <span className="rank-points">{s.total.toLocaleString('ko-KR')}<small>P</small></span>
                </button>
              </li>
            ))}
          </ul>
        </section>

        <section aria-label={`${team.name} 빙고판`}>
          <h2 className="section-label">{team.name} 빙고판</h2>
          <div className={`bingo-grid size-${bingo.size}`} style={{ gridTemplateColumns: `repeat(${bingo.size}, minmax(0, 1fr))` }}>
            {bingo.cells.map((cell, i) => {
              const record = score.done.get(cell.id) ?? null;
              const state = record ? (record.all ? '전원 참여 완료' : '완료') : '미완료';
              const inner = (
                <>
                  <span className="bingo-title">{cell.title}</span>
                  {record ? <span className="bingo-stamp" aria-hidden="true"><CheckIcon /></span> : cell.detail && <span className="bingo-detail">{cell.detail}</span>}
                  <span className="bingo-points">{cell.points}P{record?.all && bingo.allBonus > 0 && <em>+{bingo.allBonus}</em>}</span>
                </>
              );
              const className = `bingo-cell ${record ? 'done' : ''} ${record?.all ? 'all' : ''}`;
              return canRecord ? (
                <button key={cell.id} type="button" className={className} onClick={() => open('cell', cell.id, record)} aria-label={`${i + 1}번 ${cell.title}, ${cell.points}점, ${state}`}>{inner}</button>
              ) : (
                <div key={cell.id} className={className} role="img" aria-label={`${i + 1}번 ${cell.title}, ${cell.points}점, ${state}`}>{inner}</div>
              );
            })}
          </div>
          <dl className="stats">
            <div><dt>합계</dt><dd>{score.total.toLocaleString('ko-KR')}</dd></div>
            <div><dt>칸</dt><dd>{score.cellPoints + score.allPoints}</dd></div>
            <div><dt>줄 {score.lines}</dt><dd>{score.linePoints}</dd></div>
            {bingo.extras.length > 0 && <div><dt>추가</dt><dd>{score.extraPoints}</dd></div>}
          </dl>
          {(bingo.allBonus > 0 || bingo.lineBonus > 0) && (
            <p className="hint flush">
              {[bingo.allBonus > 0 && `조원 전원 참여 +${bingo.allBonus}P`, bingo.lineBonus > 0 && `한 줄 완성 +${bingo.lineBonus}P`].filter(Boolean).join(' · ')}
            </p>
          )}
        </section>

        {bingo.extras.length > 0 && (
          <section aria-label="추가 미션">
            <h2 className="section-label">추가 미션</h2>
            <ul className="list">
              {bingo.extras.map((extra) => {
                const mine = teamRecords.filter((r) => r.kind !== 'cell' && r.itemId === extra.id);
                const done = !extra.repeat && mine.length > 0;
                return (
                  <li key={extra.id} className="row applicant">
                    <span className="applicant-main">
                      <span className="row-text">
                        <strong>{extra.title}</strong>
                        <small>{extra.points}P · {extra.repeat ? `${mine.length}회 기록` : done ? '완료' : '한 번만 인정'}</small>
                      </span>
                    </span>
                    {canRecord
                      ? <button type="button" className={`mark ${done ? 'on' : ''}`} onClick={() => open(extra.repeat ? 'repeat' : 'once', extra.id, done ? mine[0] : null)}>{done ? '완료' : '기록'}</button>
                      : done && <span className="badge accent">완료</span>}
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        <details className="fold" open={teamRecords.length > 0 && teamRecords.length <= 6}>
          <summary>{team.name} 기록 <span>{teamRecords.length}</span><ChevronIcon /></summary>
          {teamRecords.length === 0 ? (
            <p className="hint flush">아직 기록이 없습니다</p>
          ) : (
            <ul className="list">
              {teamRecords.map((record) => {
                const item = itemOf(bingo, record);
                const text = (
                  <span className="row-text">
                    <strong>{item?.title ?? '지워진 미션'}{record.all && <span className="badge accent"> 전원 참여</span>}</strong>
                    <small>{[formatDone(record.doneAt), canRecord && record.by, record.note].filter(Boolean).join(' · ')}</small>
                  </span>
                );
                const points = item ? item.points + (record.kind === 'cell' && record.all ? bingo.allBonus : 0) : 0;
                return (
                  <li key={record.id}>
                    {canRecord ? (
                      <button type="button" className="row" onClick={() => open(record.kind, record.itemId, record)}>{text}<span className="badge">+{points}P</span></button>
                    ) : (
                      <div className="row static">{text}<span className="badge">+{points}P</span></div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </details>
      </main>
      {toast}

      {target && (
        <RecordSheet
          bingo={bingo}
          target={target}
          by={session.name || session.title || '관리자'}
          onClose={() => setTarget(null)}
          onDone={(message) => { setTarget(null); show(message); void reload(); }}
        />
      )}
    </>
  );
}

interface RecordSheetProps {
  bingo: Bingo;
  target: Target;
  by: string;
  onClose: () => void;
  onDone: (message: string) => void;
}

// 미션 하나를 기록하거나, 이미 있는 기록을 고치고 취소한다.
function RecordSheet({ bingo, target, by, onClose, onDone }: RecordSheetProps) {
  const { team, kind, itemId, record } = target;
  const item = itemOf(bingo, { kind, itemId });
  const [doneAt, setDoneAt] = useState(toLocalInput(record ? new Date(record.doneAt) : new Date()));
  const [all, setAll] = useState(record?.all ?? false);
  const [note, setNote] = useState(record?.note ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [removing, setRemoving] = useState(false);
  const withBonus = kind === 'cell' && bingo.allBonus > 0;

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

  const submit = (e: FormEvent) => {
    e.preventDefault();
    void run(() => bingoStore.saveRecord(bingo, { id: record?.id, teamId: team.id, kind, itemId, all, doneAt, note }, by), record ? '기록을 고쳤습니다' : `${team.name}에 기록했습니다`);
  };

  return (
    <Sheet title={record ? '기록 수정' : '미션 기록'} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <div className="profile">
          <div>
            <strong>{item?.title ?? '지워진 미션'}</strong>
            <small>{team.name} · {item?.points ?? 0}P{withBonus && all && ` + ${bingo.allBonus}P`}</small>
          </div>
        </div>
        {withBonus && (
          <button type="button" className={`check-row ${all ? 'on' : ''}`} role="checkbox" aria-checked={all} onClick={() => setAll((v) => !v)}>
            <span className="check-box" aria-hidden="true">{all && <CheckIcon />}</span>
            <span className="row-text">
              <strong>조원 전원이 함께했습니다</strong>
              <small>+{bingo.allBonus}P</small>
            </span>
          </button>
        )}
        <label className="field">
          <span>수행한 때 <em aria-hidden="true">*</em></span>
          <input type="datetime-local" value={doneAt} onChange={(e) => setDoneAt(e.target.value)} required />
        </label>
        <label className="field">
          <span>메모</span>
          <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={NOTE_MAX} placeholder="장소나 기억할 내용 (선택)" autoComplete="off" />
        </label>
        {error && <p className="error" role="alert">{error}</p>}

        {removing && record ? (
          <div className="confirm">
            <p>이 기록을 취소할까요?<br /><small>점수에서 빠집니다. 취소한 사실은 변경 이력에 남습니다.</small></p>
            <div className="actions">
              <button type="button" className="button" onClick={() => setRemoving(false)}>돌아가기</button>
              <button type="button" className="button danger" disabled={busy} onClick={() => void run(() => bingoStore.removeRecord(bingo, record), '기록을 취소했습니다')}>기록 취소</button>
            </div>
          </div>
        ) : (
          <div className="actions">
            {record && <button type="button" className="button danger-text narrow" onClick={() => setRemoving(true)} disabled={busy}>기록 취소</button>}
            <button type="submit" className="button primary" disabled={busy}>{busy ? '저장 중' : record ? '저장' : '기록'}</button>
          </div>
        )}
      </form>
    </Sheet>
  );
}
