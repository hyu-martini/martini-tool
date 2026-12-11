import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type FormEvent, type KeyboardEvent, type PointerEvent } from 'react';
import SelectField from '../components/SelectField';
import Sheet from '../components/Sheet';
import {
  bottlesOf, describeStock, equipmentStore, formatAmount, STOCK_CATEGORIES, STOCK_UNITS, stockLevel,
  type StockCategory, type StockItem, type StockUnit,
} from '../data/equipment';
import { describeError } from '../data/firebase';

// 재고를 병 그림으로 보여주고 고치는 화면. 비품 탭(EquipmentPage)의 "재고" 보기가 쓴다.
//   목록: 품목마다 병 안에 남은 양이 액체 높이로 보인다. 한 병 용량을 적지 않은 품목은 숫자 타일로 보인다.
//   수정: 병의 액체를 위아래로 끌어 남은 양을 맞추고, 새 병 개수는 −/+로 바꾼다. 손을 떼면 저장된다.

// 분류별 액체 색. 병 그림에만 쓴다.
const LIQUID: Record<StockCategory, string> = {
  증류주: '#a9cfe4', 리큐르: '#e8a15b', 베르무트: '#b9c56b', '음료·주스': '#f0d264', '시럽·믹스': '#d9a2c4', '기타 재료': '#b9b3a8',
};

// 병 그림. level은 0~1로, 몸통 바닥(y 134)부터 어깨(y 48)까지 액체를 채운다.
function Bottle({ level, color, ticks = false }: { level: number; color: string; ticks?: boolean }) {
  const id = useId();
  const shape = 'M24 4h12v30c0 6 12 10 12 22v70a8 8 0 0 1-8 8H20a8 8 0 0 1-8-8V56c0-12 12-16 12-22Z';
  return (
    <svg className="bottle" viewBox="0 0 60 140" aria-hidden="true">
      <clipPath id={id}><path d={shape} /></clipPath>
      <path d={shape} className="bottle-glass" />
      <rect x="0" y={134 - Math.max(0, Math.min(1, level)) * 86} width="60" height="140" fill={color} clipPath={`url(#${id})`} className="bottle-liquid" />
      <path d="M18 62v54" className="bottle-shine" />
      {/* 큰 병에는 25·50·75% 눈금을 그어 높이를 맞추기 쉽게 한다. */}
      {ticks && [0.25, 0.5, 0.75].map((mark) => <path key={mark} d={`M39 ${134 - mark * 86}h7`} className="bottle-tick" />)}
      <path d={shape} className="bottle-outline" />
      <rect x="22" y="1" width="16" height="6" rx="2" className="bottle-cap" />
    </svg>
  );
}

// 카드에 적는 짧은 양. 병으로 나눌 수 있으면 "8.9병"처럼 병 수로, 아니면 "1팩"처럼 적는다.
function shortAmount(item: StockItem): string {
  if (!bottlesOf(item)) return formatAmount(item);
  if (item.quantity === 0) return '없음';
  const count = item.quantity / item.size;
  return `${count < 0.1 ? '0.1' : count.toFixed(1).replace(/\.0$/, '')}병`;
}

interface ViewProps {
  items: StockItem[];
  onOpen: (item: StockItem) => void;
}

export default function StockView({ items, onOpen }: ViewProps) {

  // 분류 순서대로 묶는다. 품목이 없는 분류는 보여주지 않는다.
  const groups = useMemo(() => {
    // 다 쓴 품목은 각 분류의 뒤로 보낸다. 지금 있는 것이 먼저 눈에 들어오게 하기 위해서다.
    const shown = [...items].sort((a, b) => Number(a.quantity === 0) - Number(b.quantity === 0));
    return STOCK_CATEGORIES.map((category) => ({ category, items: shown.filter((item) => item.category === category) })).filter((g) => g.items.length > 0);
  }, [items]);

  return (
    <>

      {groups.map((group) => (
        <section key={group.category} aria-label={group.category}>
          <h2 className="section-label">{group.category} {group.items.length}</h2>
          <ul className="stock-grid">
            {group.items.map((item) => {
              const bottles = bottlesOf(item);
              const level = stockLevel(item);
              return (
                <li key={item.id}>
                  <button type="button" className={`stock-card is-${level}`} onClick={() => onOpen(item)}>
                    {level === 'empty' && <span className="stock-flag alert-soft">소진</span>}
                    {level === 'low' && <span className="stock-flag warn-soft">부족</span>}
                    <span className="stock-art" aria-hidden="true">
                      {bottles ? <Bottle level={bottles.level} color={LIQUID[item.category]} /> : <span className="count-tile"><b>{item.quantity.toLocaleString('ko-KR')}</b>{item.unit}</span>}
                      {/* 따지 않은 새 병이 더 있으면 병 옆에 개수를 붙인다. */}
                      {bottles && bottles.spare > 0 && <span className="spare">+{bottles.spare}</span>}
                    </span>
                    <strong>{item.name}</strong>
                    <small>{shortAmount(item)}</small>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </>
  );
}

const digits = (value: string) => value.replace(/\D/g, '');
const grouped = (value: string) => (value ? Number(value).toLocaleString('ko-KR') : '');

interface SheetProps {
  item: StockItem | null; // null이면 새 품목
  onClose: () => void;
  onChanged: () => void; // 남은 양이 저장됐다. 시트는 열어 둔다
  onDone: (message: string) => void; // 품목 정보를 저장하거나 지웠다. 시트를 닫는다
}

// 품목을 누르면 먼저 남은 양을 고치는 화면이 뜬다. 이름·분류 같은 정보는 "품목 정보"에서 고친다.
export function StockSheet({ item, onClose, onChanged, onDone }: SheetProps) {
  const [editing, setEditing] = useState(!item);
  // 남은 양을 고친 뒤 "품목 정보"로 넘어가면 방금 고친 양이 그대로 이어져야 한다.
  const [current, setCurrent] = useState(item);

  if (current && !editing) {
    return <LevelSheet item={current} onClose={onClose} onSaved={(saved) => { setCurrent(saved); onChanged(); }} onEdit={() => setEditing(true)} />;
  }
  return <InfoSheet item={current} onClose={onClose} onDone={onDone} />;
}

interface LevelProps {
  item: StockItem;
  onClose: () => void;
  onSaved: (item: StockItem) => void;
  onEdit: () => void;
}

function LevelSheet({ item, onClose, onSaved, onEdit }: LevelProps) {
  const [quantity, setQuantity] = useState(item.quantity);
  const [state, setState] = useState<'' | 'saving' | 'saved'>('');
  const [error, setError] = useState('');
  const saved = useRef(item.quantity);
  const latest = useRef(item);
  latest.current = item;
  const dragging = useRef(false);

  const shown = { ...item, quantity };
  const bottles = bottlesOf(shown);
  const step = item.unit === 'ml' || item.unit === 'g' ? 50 : 1;

  // 손을 떼고 잠깐 뒤에 저장한다. 끄는 동안 값이 바뀔 때마다 보내지 않기 위해서다.
  useEffect(() => {
    if (quantity === saved.current) return;
    const timer = setTimeout(() => { void save(quantity); }, 500);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quantity]);

  async function save(value: number) {
    if (value === saved.current) return;
    setState('saving');
    setError('');
    try {
      const { id, name, category, unit, size, minimum, note } = latest.current;
      const next = await equipmentStore.saveStock({ id, name, category, unit, size, minimum, note, quantity: value });
      saved.current = value;
      setState('saved');
      onSaved(next);
    } catch (err) {
      setState('');
      setError(describeError(err));
    }
  }

  // 닫거나 다른 화면으로 넘어가기 전에, 아직 보내지 않은 값이 있으면 먼저 저장한다.
  async function leave(then: () => void) {
    await save(quantity);
    then();
  }

  // 병을 끌거나 누른 높이를 남은 양(10% 단위)으로 바꾼다. 새 병 개수는 그대로 둔다.
  function setLevel(level: number) {
    if (!bottles) return;
    const tenths = Math.round(Math.max(0, Math.min(1, level)) * 10);
    setQuantity(Math.round(bottles.spare * item.size + (tenths / 10) * item.size));
  }
  function drag(e: PointerEvent<HTMLDivElement>) {
    if (e.type === 'pointerdown') {
      dragging.current = true;
      // 손가락이 병 밖으로 나가도 계속 따라오게 한다. 잡지 못하는 환경에서는 병 안에서만 따라온다.
      try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* 그대로 진행 */ }
    }
    if (!dragging.current) return;
    const box = e.currentTarget.getBoundingClientRect();
    // 그림의 세로 140 중 액체가 차는 구간은 48(어깨)~134(바닥)이다.
    const y = ((e.clientY - box.top) / box.height) * 140;
    setLevel((134 - y) / 86);
  }
  function keys(e: KeyboardEvent<HTMLDivElement>) {
    if (!bottles) return;
    const move = { ArrowUp: 0.1, ArrowRight: 0.1, ArrowDown: -0.1, ArrowLeft: -0.1 }[e.key];
    if (!move) return;
    e.preventDefault();
    setLevel(bottles.level + move);
  }
  const setSpare = (spare: number) => { if (bottles) setQuantity(Math.round(Math.max(0, spare) * item.size + bottles.level * item.size)); };
  // 지금 병을 비운다. 새 병이 있으면 하나를 따서 가득 찬 병이 된다.
  const finishBottle = () => { if (bottles) setQuantity(bottles.spare * item.size); };

  const percent = bottles ? Math.round(bottles.level * 100) : 0;

  return (
    <Sheet title={item.name} onClose={() => void leave(onClose)}>
      {bottles ? (
        <div className="level">
          <div
            className="level-bottle"
            style={{ '--liquid': LIQUID[item.category] } as CSSProperties}
            role="slider"
            tabIndex={0}
            aria-label="개봉한 병에 남은 양"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
            aria-valuetext={`${percent}%`}
            onPointerDown={drag}
            onPointerMove={drag}
            onPointerUp={() => { dragging.current = false; }}
            onPointerCancel={() => { dragging.current = false; }}
            onKeyDown={keys}
          >
            <Bottle level={bottles.level} color={LIQUID[item.category]} ticks />
          </div>
          <div className="level-side">
            <p className="level-percent"><b>{percent}</b>%</p>
            <div className="stock-stepper" role="group" aria-label="지금 병에 남은 양">
              <button type="button" onClick={() => setLevel(bottles.level - 0.1)} disabled={bottles.level === 0} aria-label="10% 줄이기">−</button>
              <span><small>지금 병</small><b>10%씩</b></span>
              <button type="button" onClick={() => setLevel(Math.floor(bottles.level * 10 + 1.0001) / 10)} disabled={bottles.level === 1} aria-label="10% 늘리기">+</button>
            </div>
            <div className="stock-stepper" role="group" aria-label="새 병 개수">
              <button type="button" onClick={() => setSpare(bottles.spare - 1)} disabled={bottles.spare === 0} aria-label="새 병 하나 빼기">−</button>
              <span><small>새 병</small><b>{bottles.spare}</b></span>
              <button type="button" onClick={() => setSpare(bottles.spare + 1)} aria-label="새 병 하나 더하기">+</button>
            </div>
            <button type="button" className="button small" onClick={finishBottle} disabled={bottles.level === 0 && bottles.spare === 0}>이 병 다 씀</button>
          </div>
        </div>
      ) : (
        <div className="stock-stepper large" role="group" aria-label="남은 양">
          <button type="button" onClick={() => setQuantity((q) => Math.max(0, q - step))} disabled={quantity === 0} aria-label={`${step}${item.unit} 빼기`}>−</button>
          <span><b>{quantity.toLocaleString('ko-KR')}</b><small>{item.unit}</small></span>
          <button type="button" onClick={() => setQuantity((q) => Math.min(1000000, q + step))} aria-label={`${step}${item.unit} 더하기`}>+</button>
        </div>
      )}

      <p className="level-total" role="status">
        {describeStock(shown)}{bottles && ` · ${formatAmount(shown)}`}
        {state === 'saving' && ' · 저장 중'}{state === 'saved' && ' · 저장했습니다'}
      </p>
      {error && <p className="error" role="alert">{error}</p>}

      <div className="actions">
        <button type="button" className="button" onClick={() => void leave(onEdit)}>품목 정보</button>
        <button type="button" className="button primary" onClick={() => void leave(onClose)}>닫기</button>
      </div>
    </Sheet>
  );
}

// 품목 추가와 정보 수정. 한 병 용량을 적으면 목록에서 병 그림으로 보인다.
function InfoSheet({ item, onClose, onDone }: { item: StockItem | null; onClose: () => void; onDone: (message: string) => void }) {
  const [form, setForm] = useState({
    name: item?.name ?? '',
    category: item?.category ?? ('증류주' as StockCategory),
    unit: item?.unit ?? ('ml' as StockUnit),
    quantity: item ? String(item.quantity) : '',
    size: item?.size ? String(item.size) : '',
    minimum: item?.minimum ? String(item.minimum) : '',
    note: item?.note ?? '',
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState(false);
  // 병으로 나눠 보는 것은 양으로 재는 단위(ml, g)뿐이다.
  const measured = form.unit === 'ml' || form.unit === 'g';
  const amount = (key: 'quantity' | 'size' | 'minimum', length: number) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [key]: digits(e.target.value).slice(0, length).replace(/^0+(?=\d)/, '') }));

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

  function submit(e: FormEvent) {
    e.preventDefault();
    void run(async () => {
      await equipmentStore.saveStock({
        id: item?.id, name: form.name, category: form.category, unit: form.unit, note: form.note,
        quantity: Number(form.quantity || 0), size: measured ? Number(form.size || 0) : 0, minimum: Number(form.minimum || 0),
      });
      return item ? '저장했습니다' : '품목을 추가했습니다';
    });
  }

  return (
    <Sheet title={item ? '품목 정보' : '재고 품목 추가'} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <label className="field">
          <span>이름 <em aria-hidden="true">*</em></span>
          <input value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} autoComplete="off" required maxLength={60} />
        </label>
        <SelectField label="분류" value={form.category} options={STOCK_CATEGORIES.map((c) => ({ value: c, label: c }))} onChange={(category) => setForm((f) => ({ ...f, category: category as StockCategory }))} />
        <fieldset className="choice">
          <legend>단위</legend>
          <div className="segmented">
            {STOCK_UNITS.map((unit) => (
              <label key={unit}>
                <input type="radio" name="stock-unit" checked={form.unit === unit} onChange={() => setForm((f) => ({ ...f, unit }))} />
                <span>{unit}</span>
              </label>
            ))}
          </div>
        </fieldset>
        {measured && (
          <label className="field">
            <span>한 병 용량</span>
            <span className="fee-input">
              <input value={grouped(form.size)} onChange={amount('size', 6)} inputMode="numeric" autoComplete="off" placeholder="700" maxLength={7} />
              <span aria-hidden="true">{form.unit}</span>
            </span>
          </label>
        )}
        <label className="field">
          <span>남은 양</span>
          <span className="fee-input">
            <input value={grouped(form.quantity)} onChange={amount('quantity', 7)} inputMode="numeric" autoComplete="off" placeholder="0" maxLength={9} />
            <span aria-hidden="true">{form.unit}</span>
          </span>
        </label>
        <label className="field">
          <span>부족 기준</span>
          <span className="fee-input">
            <input value={grouped(form.minimum)} onChange={amount('minimum', 7)} inputMode="numeric" autoComplete="off" placeholder="0" maxLength={9} />
            <span aria-hidden="true">{form.unit}</span>
          </span>
        </label>
        <label className="field">
          <span>메모</span>
          <input value={form.note} onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))} autoComplete="off" maxLength={200} placeholder="보관 위치, 개봉 여부 등" />
        </label>

        {error && <p className="error" role="alert">{error}</p>}

        {removing && item ? (
          <div className="confirm">
            <p>{item.name} 품목을 삭제할까요?<br /><small>되돌릴 수 없습니다. 다 쓴 것이라면 남은 양을 0으로 두면 됩니다.</small></p>
            <div className="actions">
              <button type="button" className="button" onClick={() => setRemoving(false)}>취소</button>
              <button type="button" className="button danger" disabled={busy} onClick={() => void run(async () => { await equipmentStore.removeStock(item); return '품목을 삭제했습니다'; })}>삭제</button>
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
