import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import LoadError from '../components/LoadError';
import PageHeader from '../components/PageHeader';
import Sheet from '../components/Sheet';
import Skeleton from '../components/Skeleton';
import { CheckIcon, CloseIcon, PlusIcon, SearchIcon } from '../components/icons';
import {
  BINGO_SIZES, BINGO_STATUS_LABEL, bingoStore, emptyBingo, MAX_EXTRAS, MAX_TEAMS, newExtra, newTeam, resizeCells,
  type Bingo, type BingoAssignment, type BingoInput, type BingoStatus, type BingoTeam,
} from '../data/bingo';
import { describeError } from '../data/firebase';
import { memberStore, type Member } from '../data/members';
import { clearScreenCache } from '../data/screenCache';
import { useSemester } from '../data/semester';

const onlyDigits = (value: string) => Number(value.replace(/\D/g, '').slice(0, 4) || 0);

// 빙고 이벤트를 만들거나 설정을 고치는 화면 (회장·부회장).
// 위에서부터 기본 정보, 판 크기와 보너스 점수, 칸마다의 미션, 판 밖의 추가 미션, 조와 조원 순서다.
// 진행 중에 칸의 미션이나 점수를 고치면 모든 조의 점수가 바뀐 값으로 다시 계산된다.
export default function BingoEditPage() {
  const { id } = useParams();
  const semester = useSemester();
  const navigate = useNavigate();
  // null: 불러오는 중
  const [form, setForm] = useState<BingoInput | null>(id ? null : emptyBingo(semester));
  const [original, setOriginal] = useState<Bingo | null>(null);
  // 조원 배정: 학번 → 이름과 조
  const [assigned, setAssigned] = useState<Map<string, BingoAssignment>>(new Map());
  const [assignDirty, setAssignDirty] = useState(false);
  const [roster, setRoster] = useState<Member[] | null>(null);
  const [picking, setPicking] = useState<BingoTeam | null>(null);
  const [loadError, setLoadError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState(false);

  useEffect(() => {
    if (!id) return;
    let stale = false;
    setLoadError('');
    (async () => {
      const found = await bingoStore.get(id);
      const rows = found ? await bingoStore.assignments(found.id) : [];
      if (stale) return;
      if (!found) return setLoadError('이벤트를 찾을 수 없습니다.');
      setOriginal(found);
      setForm(found);
      setAssigned(new Map(rows.map((row) => [row.studentId, row])));
    })().catch((err) => { if (!stale) setLoadError(describeError(err)); });
    return () => { stale = true; };
  }, [id, attempt]);

  // 조원을 고를 때 쓰는 명부. 이벤트에 적힌 학기의 명부를 쓴다. 못 불러와도 나머지 설정은 할 수 있다.
  const rosterSemester = form?.semester;
  useEffect(() => {
    if (!rosterSemester) return;
    let stale = false;
    memberStore.list(rosterSemester).then((rows) => { if (!stale) setRoster(rows); }).catch(() => { if (!stale) setRoster([]); });
    return () => { stale = true; };
  }, [rosterSemester]);

  const back = id ? { to: `/more/bingo/${id}`, label: '이벤트' } : { to: '/more/bingo', label: '빙고 이벤트' };
  if (!form) {
    return (
      <>
        <PageHeader title="이벤트 설정" back={back} />
        <main className="content">
          {loadError ? <LoadError title="설정을 불러오지 못했습니다" message={loadError} onRetry={() => setAttempt((n) => n + 1)} /> : <Skeleton />}
        </main>
      </>
    );
  }

  const set = (patch: Partial<BingoInput>) => setForm((f) => (f ? { ...f, ...patch } : f));
  const countOf = (teamId: string) => [...assigned.values()].filter((a) => a.teamId === teamId).length;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!form) return;
    setBusy(true);
    setError('');
    try {
      const saved = await bingoStore.save(form);
      // 없어진 조에 배정돼 있던 사람은 뺀다.
      const teamIds = new Set(saved.teams.map((t) => t.id));
      const next = [...assigned.values()].filter((a) => teamIds.has(a.teamId));
      if (assignDirty || next.length !== assigned.size) await bingoStore.saveAssignments(saved, next);
      clearScreenCache();
      navigate(`/more/bingo/${saved.id}`, { replace: true });
    } catch (err) {
      setError(describeError(err));
      setBusy(false);
    }
  }

  async function remove() {
    if (!original) return;
    setBusy(true);
    setError('');
    try {
      await bingoStore.remove(original);
      clearScreenCache();
      navigate('/more/bingo', { replace: true });
    } catch (err) {
      setError(describeError(err));
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader title={id ? '이벤트 설정' : '이벤트 만들기'} back={back} />
      <main className="content">
        <form className="form" onSubmit={submit}>
          <section className="card">
            <label className="field">
              <span>이벤트 이름 <em aria-hidden="true">*</em></span>
              <input value={form.title} onChange={(e) => set({ title: e.target.value })} maxLength={60} required autoComplete="off" />
            </label>
            <label className="field">
              <span>안내</span>
              <textarea value={form.description} onChange={(e) => set({ description: e.target.value })} maxLength={500} rows={2} placeholder="부원에게 보여줄 한두 줄 (선택)" />
            </label>
            <fieldset className="choice">
              <legend>상태</legend>
              <div className="segmented">
                {(Object.keys(BINGO_STATUS_LABEL) as BingoStatus[]).map((status) => (
                  <label key={status}>
                    <input type="radio" name="bingo-status" checked={form.status === status} onChange={() => set({ status })} />
                    <span>{BINGO_STATUS_LABEL[status]}</span>
                  </label>
                ))}
              </div>
              <small className="field-help">준비 중에는 부원에게 보이지 않습니다.</small>
            </fieldset>
          </section>

          <section className="card">
            <fieldset className="choice">
              <legend>판 크기</legend>
              <div className="segmented">
                {BINGO_SIZES.map((size) => (
                  <label key={size}>
                    <input type="radio" name="bingo-size" checked={form.size === size} onChange={() => set({ size, cells: resizeCells(form.cells, size) })} />
                    <span>{size}×{size}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="pair">
              <label className="field">
                <span>전원 참여 보너스</span>
                <span className="fee-input"><input inputMode="numeric" value={form.allBonus} onChange={(e) => set({ allBonus: onlyDigits(e.target.value) })} /><span>P</span></span>
              </label>
              <label className="field">
                <span>한 줄 완성 보너스</span>
                <span className="fee-input"><input inputMode="numeric" value={form.lineBonus} onChange={(e) => set({ lineBonus: onlyDigits(e.target.value) })} /><span>P</span></span>
              </label>
            </div>
            <small className="field-help">0으로 두면 그 보너스를 쓰지 않습니다.</small>
          </section>

          <section aria-label="칸">
            <h2 className="section-label">칸 {form.cells.length}</h2>
            <ol className="bingo-edit">
              {form.cells.map((cell, i) => {
                const change = (patch: Partial<typeof cell>) => set({ cells: form.cells.map((c) => (c.id === cell.id ? { ...c, ...patch } : c)) });
                return (
                  <li key={cell.id}>
                    <span className="bingo-edit-no" aria-hidden="true">{i + 1}</span>
                    <div className="bingo-edit-text">
                      <input value={cell.title} onChange={(e) => change({ title: e.target.value })} maxLength={30} placeholder="미션" aria-label={`${i + 1}번 칸 미션`} required autoComplete="off" />
                      <input value={cell.detail} onChange={(e) => change({ detail: e.target.value })} maxLength={40} placeholder="조건 (선택)" aria-label={`${i + 1}번 칸 조건`} autoComplete="off" />
                    </div>
                    <span className="fee-input"><input inputMode="numeric" value={cell.points} onChange={(e) => change({ points: onlyDigits(e.target.value) })} aria-label={`${i + 1}번 칸 점수`} /><span>P</span></span>
                  </li>
                );
              })}
            </ol>
          </section>

          <section aria-label="추가 미션">
            <h2 className="section-label">추가 미션 {form.extras.length}</h2>
            <ol className="bingo-edit">
              {form.extras.map((extra) => {
                const change = (patch: Partial<typeof extra>) => set({ extras: form.extras.map((x) => (x.id === extra.id ? { ...x, ...patch } : x)) });
                return (
                  <li key={extra.id}>
                    <button type="button" className="icon-button" onClick={() => set({ extras: form.extras.filter((x) => x.id !== extra.id) })} aria-label={`${extra.title || '추가 미션'} 지우기`}><CloseIcon /></button>
                    <div className="bingo-edit-text">
                      <input value={extra.title} onChange={(e) => change({ title: e.target.value })} maxLength={30} placeholder="미션" aria-label="추가 미션 이름" required autoComplete="off" />
                      <label className="bingo-edit-check">
                        <input type="checkbox" checked={extra.repeat} onChange={(e) => change({ repeat: e.target.checked })} />
                        여러 번 인정
                      </label>
                    </div>
                    <span className="fee-input"><input inputMode="numeric" value={extra.points} onChange={(e) => change({ points: onlyDigits(e.target.value) })} aria-label="추가 미션 점수" /><span>P</span></span>
                  </li>
                );
              })}
            </ol>
            {form.extras.length < MAX_EXTRAS && (
              <button type="button" className="button" onClick={() => set({ extras: [...form.extras, newExtra()] })}><PlusIcon />추가 미션 넣기</button>
            )}
          </section>

          <section aria-label="조">
            <h2 className="section-label">조 {form.teams.length}</h2>
            <ol className="bingo-edit">
              {form.teams.map((team) => (
                <li key={team.id}>
                  <button type="button" className="icon-button" disabled={form.teams.length <= 1} onClick={() => set({ teams: form.teams.filter((t) => t.id !== team.id) })} aria-label={`${team.name || '조'} 지우기`}><CloseIcon /></button>
                  <div className="bingo-edit-text">
                    <input value={team.name} onChange={(e) => set({ teams: form.teams.map((t) => (t.id === team.id ? { ...t, name: e.target.value } : t)) })} maxLength={20} placeholder="조 이름" aria-label="조 이름" required autoComplete="off" />
                  </div>
                  <button type="button" className="mark" onClick={() => setPicking(team)}>조원 {countOf(team.id)}명</button>
                </li>
              ))}
            </ol>
            {form.teams.length < MAX_TEAMS && (
              <button type="button" className="button" onClick={() => set({ teams: [...form.teams, newTeam(`${form.teams.length + 1}조`)] })}><PlusIcon />조 추가</button>
            )}
          </section>

          {error && <p className="error" role="alert">{error}</p>}

          {removing ? (
            <div className="confirm">
              <p>이 이벤트를 삭제할까요?<br /><small>모든 조의 기록과 조원 배정이 함께 지워지며 되돌릴 수 없습니다.</small></p>
              <div className="actions">
                <button type="button" className="button" onClick={() => setRemoving(false)}>취소</button>
                <button type="button" className="button danger" onClick={() => void remove()} disabled={busy}>삭제</button>
              </div>
            </div>
          ) : (
            <div className="actions">
              {original && <button type="button" className="button danger-text narrow" onClick={() => setRemoving(true)} disabled={busy}>삭제</button>}
              <button type="submit" className="button primary" disabled={busy}>{busy ? '저장 중' : '저장'}</button>
            </div>
          )}
        </form>
      </main>

      {picking && (
        <TeamPicker
          team={picking}
          teams={form.teams}
          roster={roster}
          assigned={assigned}
          onClose={() => setPicking(null)}
          onToggle={(member) => {
            setAssignDirty(true);
            setAssigned((current) => {
              const next = new Map(current);
              if (current.get(member.studentId)?.teamId === picking.id) next.delete(member.studentId);
              else next.set(member.studentId, { studentId: member.studentId, name: member.name, teamId: picking.id });
              return next;
            });
          }}
        />
      )}
    </>
  );
}

interface PickerProps {
  team: BingoTeam;
  teams: BingoTeam[];
  roster: Member[] | null;
  assigned: Map<string, BingoAssignment>;
  onClose: () => void;
  onToggle: (member: Member) => void;
}

// 한 조의 조원을 명부에서 고른다. 다른 조에 있는 사람을 누르면 이 조로 옮겨진다. 저장은 화면의 "저장"을 눌러야 된다.
function TeamPicker({ team, teams, roster, assigned, onClose, onToggle }: PickerProps) {
  const [query, setQuery] = useState('');
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (roster ?? []).filter((m) => !q || [m.name, m.studentId, m.department].some((v) => v.toLowerCase().includes(q)));
  }, [roster, query]);
  const teamName = (teamId: string) => teams.find((t) => t.id === teamId)?.name ?? '';

  return (
    <Sheet title={`${team.name || '조'} 조원`} onClose={onClose}>
      <div className="search">
        <SearchIcon />
        <input type="search" enterKeyHint="search" placeholder="이름, 학번, 학과" aria-label="부원 검색" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>
      {roster === null ? (
        <div className="empty" role="status"><p>불러오는 중</p></div>
      ) : visible.length === 0 ? (
        <div className="empty compact"><p>{query.trim() ? '검색 결과가 없습니다.' : '명부에 부원이 없습니다.'}</p></div>
      ) : (
        <ul className="list on-surface">
          {visible.map((member) => {
            const current = assigned.get(member.studentId);
            const mine = current?.teamId === team.id;
            return (
              <li key={member.id}>
                <button type="button" className="row" role="checkbox" aria-checked={mine} onClick={() => onToggle(member)}>
                  <span className={`option-mark ${mine ? 'on' : ''}`} aria-hidden="true">{mine && <CheckIcon />}</span>
                  <span className="row-text">
                    <strong>{member.name}</strong>
                    <small>{member.studentId}{member.department && ` · ${member.department}`}</small>
                  </span>
                  {current && !mine && <span className="badge">{teamName(current.teamId)}</span>}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <div className="actions">
        <button type="button" className="button primary" onClick={onClose}>완료</button>
      </div>
    </Sheet>
  );
}
