import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import PageHeader from '../components/PageHeader';
import Skeleton from '../components/Skeleton';
import { useToast } from '../components/Toast';
import { CheckIcon, ChevronIcon, CopyIcon } from '../components/icons';
import { equipmentStore, type StockItem } from '../data/equipment';
import { eventStore, type ClubEvent } from '../data/events';
import { describeError } from '../data/firebase';
import { amountText, computeNeeds, EMPTY_PLAN, haveText, MAX_PLAN_RECIPES, recipeStore, shoppingText, SPARE, type PrepPlan, type Recipe } from '../data/recipes';
import { useSemester } from '../data/semester';

interface Loaded {
  event: ClubEvent;
  applied: number; // 참가 등록 인원 (정원 안의 신청)
  recipes: Recipe[];
  stock: StockItem[];
}

// 교육 준비: 만들 칵테일과 인원을 고르면 재료별로 필요한 양과 지금 재고에서 모자란 양을 계산한다.
// 실습은 한 사람이 한 잔씩이고, 시연 잔과 여유분을 더한다. 고른 내용은 행사마다 기억한다.
export default function EventPrepPage() {
  const { id = '' } = useParams();
  const semester = useSemester();
  // undefined: 불러오는 중, null: 없는 행사
  const [data, setData] = useState<Loaded | null | undefined>(undefined);
  const [plan, setPlan] = useState<PrepPlan>(EMPTY_PLAN);
  const [loadError, setLoadError] = useState('');
  const { show, toast } = useToast();
  const loaded = useRef(false);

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
              hint={plan.people === null ? '참가 등록 인원을 그대로 씁니다' : `참가 등록은 ${applied}명입니다`}
              value={people}
              unit="명"
              max={500}
              onChange={(value) => change({ ...plan, people: value })}
              onReset={plan.people === null ? undefined : () => change({ ...plan, people: null })}
            />
            <Counter label="시연" hint="앞에서 보여주는 잔" value={plan.demo} unit="잔" max={20} onChange={(value) => change({ ...plan, demo: value })} />
            <small>한 사람이 한 잔씩 만들어 레시피마다 {cups}잔, 여기에 여유분 {Math.round(SPARE * 100)}%를 더해 계산합니다.</small>
          </div>
        </section>

        {chosen.length === 0 ? (
          <p className="hint">만들 칵테일을 고르면 필요한 재료를 계산합니다.</p>
        ) : (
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
            <p className="hint">재고는 비품 탭에 적힌 남은 양 기준입니다. 교육이 끝나면 비품 탭에서 남은 양을 고쳐 주세요.</p>
          </>
        )}
      </main>
      {toast}
    </>
  );
}

interface CounterProps {
  label: string;
  hint: string;
  value: number;
  unit: string;
  max: number;
  onChange: (value: number) => void;
  onReset?: () => void;
}

// 숫자를 한 칸씩 올리고 내리는 줄.
function Counter({ label, hint, value, unit, max, onChange, onReset }: CounterProps) {
  return (
    <div className="counter">
      <span className="row-text">
        <strong>{label}</strong>
        <small>{hint}{onReset && <> · <button type="button" className="text-link" onClick={onReset}>되돌리기</button></>}</small>
      </span>
      <div className="stepper">
        <button type="button" onClick={() => onChange(Math.max(0, value - 1))} disabled={value <= 0} aria-label={`${label} 줄이기`}>−</button>
        <output aria-live="polite">{value}{unit}</output>
        <button type="button" onClick={() => onChange(Math.min(max, value + 1))} disabled={value >= max} aria-label={`${label} 늘리기`}>+</button>
      </div>
    </div>
  );
}
