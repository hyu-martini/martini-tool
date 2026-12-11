import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import PageHeader from '../components/PageHeader';
import Sheet from '../components/Sheet';
import Skeleton from '../components/Skeleton';
import { useToast } from '../components/Toast';
import { CheckIcon, ChevronIcon, CopyIcon } from '../components/icons';
import { equipmentStore, type StockItem } from '../data/equipment';
import { eventStore, type ClubEvent } from '../data/events';
import { describeError } from '../data/firebase';
import { amountText, computeNeeds, EMPTY_PLAN, estimateUsage, haveText, MAX_PLAN_RECIPES, recipeStore, shoppingText, type PrepPlan, type Recipe, type Usage } from '../data/recipes';
import { useSemester } from '../data/semester';

interface Loaded {
  event: ClubEvent;
  applied: number; // 참가 등록 인원 (정원 안의 신청)
  recipes: Recipe[];
  stock: StockItem[];
}

// 교육 준비: 만들 칵테일과 인원을 고르면 재료별로 필요한 양과 지금 재고에서 모자란 양을 계산한다.
// 실습은 한 사람이 한 잔씩이고, 시연 잔과 여유분을 더한다. 고른 내용은 행사마다 기억한다.
// 교육이 끝나면 쓴 만큼을 재고에서 한 번 뺄 수 있고, 잘못 뺐으면 되돌릴 수 있다.
export default function EventPrepPage() {
  const { id = '' } = useParams();
  const semester = useSemester();
  // undefined: 불러오는 중, null: 없는 행사
  const [data, setData] = useState<Loaded | null | undefined>(undefined);
  const [plan, setPlan] = useState<PrepPlan>(EMPTY_PLAN);
  const [loadError, setLoadError] = useState('');
  const { show, toast } = useToast();
  const loaded = useRef(false);
  const [using, setUsing] = useState(false);
  const [undoing, setUndoing] = useState(false);
  const [busy, setBusy] = useState(false);

  const reload = useCallback(async () => {
    setLoadError('');
    try {
      const event = await eventStore.get(semester, id);
      if (!event) return setData(null);
      const [applications, recipes, stock, saved] = await Promise.all([
        eventStore.listApplications(event), recipeStore.list(), equipmentStore.listStock(), recipeStore.getPlan(semester, id),
      ]);
      // 지워진 레시피는 계획에서 뺀다.
      setPlan({ ...saved, recipeIds: saved.recipeIds.filter((recipeId) => recipes.some((r) => r.id === recipeId)) });
      setData({ event, applied: Math.min(applications.length, event.capacity), recipes, stock });
      loaded.current = true;
    } catch (error) {
      setLoadError(describeError(error));
    }
  }, [semester, id]);

  useEffect(() => { void reload(); }, [reload]);

  // 고른 내용이 바뀌면 저장한다. 저장하지 못해도 계산은 화면에서 계속 볼 수 있다.
  function change(next: PrepPlan) {
    setPlan(next);
    if (loaded.current) recipeStore.savePlan(semester, id, next).catch((error) => show(describeError(error)));
  }

  const people = plan.people ?? data?.applied ?? 0;
  const cups = people + plan.demo;
  const chosen = useMemo(() => (data ? data.recipes.filter((r) => plan.recipeIds.includes(r.id)) : []), [data, plan.recipeIds]);
  const needs = useMemo(() => (data ? computeNeeds(chosen, data.stock, cups) : []), [data, chosen, cups]);
  const short = needs.filter((n) => n.short > 0);
  const enough = needs.filter((n) => n.short === 0);

  async function copy() {
    if (!data) return;
    try {
      await navigator.clipboard.writeText(shoppingText(data.event.title, cups, needs));
      show(short.length > 0 ? '장볼 목록을 복사했습니다' : '복사했습니다');
    } catch {
      show('복사하지 못했습니다');
    }
  }

  // 뺐던 양을 재고에 되돌린다.
  async function undo() {
    setBusy(true);
    try {
      setPlan(await recipeStore.undoUsage(semester, id, plan));
      setUndoing(false);
      show('재고에 되돌렸습니다');
      await reload();
    } catch (error) {
      show(describeError(error));
    } finally {
      setBusy(false);
    }
  }

  const header = <PageHeader title="교육 준비" back={{ to: `/events/${id}`, label: '행사' }} />;

  if (loadError || !data) {
    return (
      <>
        {header}
        <main className="content">
          {loadError ? (
            <div className="empty" role="alert">
              <strong>준비 화면을 불러오지 못했습니다</strong>
              <p>{loadError}</p>
              <button type="button" className="button small" onClick={() => void reload()}>다시 시도</button>
            </div>
          ) : data === undefined ? (
            <Skeleton kind="cards" />
          ) : (
            <div className="empty"><strong>행사를 찾을 수 없습니다</strong></div>
          )}
        </main>
      </>
    );
  }

  const { event, applied, recipes, stock } = data;
  const toggle = (recipeId: string) => change({
    ...plan,
    recipeIds: plan.recipeIds.includes(recipeId) ? plan.recipeIds.filter((r) => r !== recipeId) : [...plan.recipeIds, recipeId].slice(0, MAX_PLAN_RECIPES),
  });

  return (
    <>
      {header}
      <main className="content">
        <section className="card">
          <strong className="event-title">{event.title}</strong>
          <small>참가 등록 {applied}명 / 정원 {event.capacity}명</small>
        </section>

        <section aria-label="만들 칵테일">
          <h2 className="section-label">만들 칵테일 {chosen.length}</h2>
          {recipes.length === 0 ? (
            <div className="empty compact">
              <p>등록된 레시피가 없습니다.</p>
              <Link to="/more/recipes" className="button small">레시피 등록하러 가기</Link>
            </div>
          ) : (
            <ul className="list">
              {recipes.map((recipe) => {
                const on = plan.recipeIds.includes(recipe.id);
                return (
                  <li key={recipe.id}>
                    <button type="button" className="row" role="checkbox" aria-checked={on} onClick={() => toggle(recipe.id)}>
                      <span className={`pick-mark ${on ? 'on' : ''}`} aria-hidden="true">{on && <CheckIcon />}</span>
                      <span className="row-text">
                        <strong>{recipe.name}</strong>
                        <small>{recipe.ingredients.map((i) => stock.find((s) => s.id === i.stockId)?.name ?? i.name).join(' · ')}</small>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section aria-label="인원">
          <h2 className="section-label">인원</h2>
          <div className="card">
            <Counter
              label="실습 인원"
              value={people}
              unit="명"
              max={500}
              onChange={(value) => change({ ...plan, people: value })}
              onReset={plan.people === null ? undefined : () => change({ ...plan, people: null })}
            />
            <Counter label="시연" value={plan.demo} unit="잔" max={20} onChange={(value) => change({ ...plan, demo: value })} />
          </div>
        </section>

        {chosen.length > 0 && (
          <>
            <section aria-label="부족한 재료">
              <h2 className="section-label">부족한 재료 {short.length}</h2>
              {short.length === 0 ? (
                <p className="hint flush">지금 재고로 충분합니다.</p>
              ) : (
                <ul className="list">
                  {short.map((n) => (
                    <li key={n.stockId}>
                      <div className="row static">
                        <span className="row-text">
                          <strong>{n.name}</strong>
                          <small>
                            {n.missing ? '재고에 없는 품목 · ' : ''}필요 {amountText(n.need, n.unit)} · 남음 {haveText(stock.find((s) => s.id === n.stockId), n)}
                          </small>
                        </span>
                        <span className="need">
                          <b>{amountText(n.short, n.unit)}</b>
                          <small>{n.bottles > 0 ? `${n.bottles}병 필요` : '부족'}</small>
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {enough.length > 0 && (
              <details className="fold">
                <summary>충분한 재료 <span>{enough.length}</span><ChevronIcon /></summary>
                <ul className="list">
                  {enough.map((n) => (
                    <li key={n.stockId}>
                      <div className="row static">
                        <span className="row-text">
                          <strong>{n.name}</strong>
                          <small>필요 {amountText(n.need, n.unit)} · 남음 {haveText(stock.find((s) => s.id === n.stockId), n)}</small>
                        </span>
                        <span className="badge accent">충분</span>
                      </div>
                    </li>
                  ))}
                </ul>
              </details>
            )}

            <button type="button" className="button primary add-row" onClick={() => void copy()}><CopyIcon />{short.length > 0 ? '장볼 목록 복사' : '준비 결과 복사'}</button>
          </>
        )}

        {/* 교육이 끝난 뒤: 쓴 만큼을 재고에서 뺀다. 한 행사에서 한 번만 하고, 뺀 내용은 남겨 둔다. */}
        {plan.usedAt ? (
          <section aria-label="재고 반영">
            <h2 className="section-label">재고에서 뺌 · {new Date(plan.usedAt).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric' })}</h2>
            <ul className="list">
              {plan.used.map((u) => (
                <li key={u.stockId}>
                  <div className="row static">
                    <span className="row-text"><strong>{u.name}</strong></span>
                    <span className="amount">−{amountText(u.amount, stock.find((s) => s.id === u.stockId)?.unit ?? '')}</span>
                  </div>
                </li>
              ))}
            </ul>
            {undoing ? (
              <div className="confirm spaced">
                <p>뺐던 양을 재고에 되돌릴까요?</p>
                <div className="actions">
                  <button type="button" className="button" onClick={() => setUndoing(false)}>취소</button>
                  <button type="button" className="button danger" disabled={busy} onClick={() => void undo()}>되돌리기</button>
                </div>
              </div>
            ) : (
              <button type="button" className="button add-row" onClick={() => setUndoing(true)}>재고 반영 되돌리기</button>
            )}
          </section>
        ) : chosen.length > 0 && (
          <button type="button" className="button add-row" onClick={() => setUsing(true)}>쓴 만큼 재고에서 빼기</button>
        )}
      </main>
      {toast}

      {using && (
        <UsageSheet
          initial={estimateUsage(chosen, stock, cups)}
          onClose={() => setUsing(false)}
          onApply={async (usage) => {
            setPlan(await recipeStore.applyUsage(semester, id, plan, usage));
            setUsing(false);
            show('재고에서 뺐습니다');
            await reload();
          }}
        />
      )}
    </>
  );
}

interface UsageProps {
  initial: (Usage & { unit: string; have: number })[];
  onClose: () => void;
  onApply: (usage: Usage[]) => Promise<void>;
}

// 재고에서 뺄 양을 확인하고 고친다. 처음 값은 한 잔 분량 × 잔 수이고, 실제로 쓴 양이 다르면 고쳐서 뺀다.
function UsageSheet({ initial, onClose, onApply }: UsageProps) {
  const [amounts, setAmounts] = useState(() => initial.map((u) => String(u.amount)));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await onApply(initial.map((u, i) => ({ stockId: u.stockId, name: u.name, amount: Number(amounts[i] || 0) })));
    } catch (err) {
      setError(describeError(err));
      setBusy(false);
    }
  }

  return (
    <Sheet title="쓴 만큼 재고에서 빼기" onClose={onClose}>
      <form className="form" onSubmit={submit}>
        {/* 입력칸 모양을 다른 입력 화면과 맞추려고 field로 감싼다. */}
        <div className="field">
        <ul className="ingredients">
          {initial.map((u, i) => (
            <li key={u.stockId}>
              <span className="row-text">
                <strong>{u.name}</strong>
                <small>남음 {amountText(u.have, u.unit)}</small>
              </span>
              <span className="fee-input amount-input">
                <input
                  value={amounts[i]}
                  onChange={(e) => setAmounts((rows) => rows.map((row, index) => (index === i ? String(Math.min(u.have, Number(e.target.value.replace(/\D/g, '').slice(0, 7) || 0)) || '') : row)))}
                  inputMode="numeric"
                  autoComplete="off"
                  placeholder="0"
                  aria-label={`${u.name}에서 뺄 양`}
                />
                <span aria-hidden="true">{u.unit}</span>
              </span>
            </li>
          ))}
        </ul>
        </div>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="actions">
          <button type="button" className="button" onClick={onClose} disabled={busy}>취소</button>
          <button type="submit" className="button primary" disabled={busy || amounts.every((a) => !Number(a))}>{busy ? '빼는 중' : '재고에서 빼기'}</button>
        </div>
      </form>
    </Sheet>
  );
}

interface CounterProps {
  label: string;
  value: number;
  unit: string;
  max: number;
  onChange: (value: number) => void;
  onReset?: () => void;
}

// 숫자를 한 칸씩 올리고 내리는 줄.
function Counter({ label, value, unit, max, onChange, onReset }: CounterProps) {
  return (
    <div className="counter">
      <span className="row-text">
        <strong>{label}</strong>
        {onReset && <small><button type="button" className="text-link" onClick={onReset}>등록 인원으로</button></small>}
      </span>
      <div className="stepper">
        <button type="button" onClick={() => onChange(Math.max(0, value - 1))} disabled={value <= 0} aria-label={`${label} 줄이기`}>−</button>
        <output aria-live="polite">{value}{unit}</output>
        <button type="button" onClick={() => onChange(Math.min(max, value + 1))} disabled={value >= max} aria-label={`${label} 늘리기`}>+</button>
      </div>
    </div>
  );
}
