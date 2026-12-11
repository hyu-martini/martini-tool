import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import PageHeader from '../components/PageHeader';
import SelectField from '../components/SelectField';
import Sheet from '../components/Sheet';
import { useToast } from '../components/Toast';
import { CheckIcon, ChevronIcon, PlusIcon } from '../components/icons';
import {
  equipmentStore, formatAmount, MAX_PHOTO_LENGTH, shrinkPhoto, STOCK_CATEGORIES, STOCK_UNITS,
  type GearItem, type StockCategory, type StockItem, type StockUnit,
} from '../data/equipment';
import { describeError } from '../data/firebase';

type View = 'stock' | 'gear';

// 비품 탭. 재고(술·재료의 남은 양)와 대여 비품(빌려 쓰는 물건)을 나눠 본다.
export default function EquipmentPage() {
  const [view, setView] = useState<View>('stock');
  const [stock, setStock] = useState<StockItem[] | null>(null);
  const [gear, setGear] = useState<GearItem[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const [editingStock, setEditingStock] = useState<StockItem | 'new' | null>(null);
  const [openGear, setOpenGear] = useState<GearItem | 'new' | null>(null);
  const { show, toast } = useToast();

  const reload = useCallback(async () => {
    setLoadError('');
    try {
      const [stockRows, gearRows] = await Promise.all([equipmentStore.listStock(), equipmentStore.listGear()]);
      setStock(stockRows);
      setGear(gearRows);
    } catch (error) {
      setLoadError(describeError(error));
    }
  }, []);

  useEffect(() => { void reload(); }, [reload]);

  // 분류 순서대로 묶는다. 품목이 없는 분류는 보여주지 않는다.
  const groups = useMemo(
    () => STOCK_CATEGORIES.map((category) => ({ category, items: (stock ?? []).filter((item) => item.category === category) })).filter((g) => g.items.length > 0),
    [stock],
  );
  const empty = (stock ?? []).filter((item) => item.quantity === 0).length;
  const loaded = stock !== null && gear !== null;

  return (
    <>
      <PageHeader title="비품" />
      <main className="content">
        <div className="segmented view-switch" role="radiogroup" aria-label="보기">
          <label>
            <input type="radio" name="equipment-view" checked={view === 'stock'} onChange={() => setView('stock')} />
            <span>재고{stock && ` ${stock.length}`}</span>
          </label>
          <label>
            <input type="radio" name="equipment-view" checked={view === 'gear'} onChange={() => setView('gear')} />
            <span>대여 비품{gear && ` ${gear.length}`}</span>
          </label>
        </div>

        {loadError ? (
          <div className="empty" role="alert">
            <strong>비품을 불러오지 못했습니다</strong>
            <p>{loadError}</p>
            <button type="button" className="button small" onClick={() => void reload()}>다시 시도</button>
          </div>
        ) : !loaded ? (
          <div className="empty" role="status"><p>불러오는 중</p></div>
        ) : view === 'stock' ? (
          stock.length === 0 ? (
            <div className="empty">
              <strong>등록된 재고가 없습니다</strong>
              <p>술과 재료를 등록하고 남은 양을 적어 두세요.</p>
              <button type="button" className="button small" onClick={() => setEditingStock('new')}>품목 추가</button>
            </div>
          ) : (
            <>
              {empty > 0 && <p className="list-note">다 쓴 품목 {empty}개</p>}
              {groups.map((group) => (
                <section key={group.category} aria-label={group.category}>
                  <h2 className="section-label">{group.category} {group.items.length}</h2>
                  <ul className="list">
                    {group.items.map((item) => (
                      <li key={item.id}>
                        <button type="button" className="row" onClick={() => setEditingStock(item)}>
                          <span className="row-text">
                            <strong>{item.name}</strong>
                            {item.note && <small>{item.note}</small>}
                          </span>
                          {item.quantity === 0 ? <span className="badge alert-soft">소진</span> : <span className="amount">{formatAmount(item)}</span>}
                          <ChevronIcon />
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </>
          )
        ) : gear.length === 0 ? (
          <div className="empty">
            <strong>등록된 대여 비품이 없습니다</strong>
            <p>빌려 쓰는 물건의 위치와 주의 사항을 적어 두세요.</p>
            <button type="button" className="button small" onClick={() => setOpenGear('new')}>비품 추가</button>
          </div>
        ) : (
          <ul className="list">
            {gear.map((item) => (
              <li key={item.id}>
                <button type="button" className="row" onClick={() => setOpenGear(item)}>
                  {item.photo ? <img className="thumb" src={item.photo} alt="" /> : <span className="thumb" aria-hidden="true">{item.name.slice(0, 1)}</span>}
                  <span className="row-text">
                    <strong>{item.name}</strong>
                    <small>보유 {item.quantity}개{item.location && ` · ${item.location}`}</small>
                  </span>
                  {!item.lendable && <span className="badge">대여 중지</span>}
                  <ChevronIcon />
                </button>
              </li>
            ))}
          </ul>
        )}
      </main>

      {loaded && !loadError && (
        <div className="fab-stack">
          <button type="button" className="fab" onClick={() => (view === 'stock' ? setEditingStock('new') : setOpenGear('new'))} aria-label={view === 'stock' ? '재고 품목 추가' : '대여 비품 추가'}>
            <PlusIcon />
          </button>
        </div>
      )}
      {toast}

      {editingStock && (
        <StockSheet
          item={editingStock === 'new' ? null : editingStock}
          onClose={() => setEditingStock(null)}
          onDone={(message) => { setEditingStock(null); show(message); void reload(); }}
        />
      )}
      {openGear && (
        <GearSheet
          item={openGear === 'new' ? null : openGear}
          onClose={() => setOpenGear(null)}
          onDone={(message) => { setOpenGear(null); show(message); void reload(); }}
        />
      )}
    </>
  );
}

const digits = (value: string) => value.replace(/\D/g, '');

// 재고 품목 추가·수정. 가장 자주 하는 일이 남은 양 고치기라서 그 칸을 맨 위에 둔다.
function StockSheet({ item, onClose, onDone }: { item: StockItem | null; onClose: () => void; onDone: (message: string) => void }) {
  const [form, setForm] = useState({
    name: item?.name ?? '',
    category: item?.category ?? ('증류주' as StockCategory),
    unit: item?.unit ?? ('ml' as StockUnit),
    quantity: item ? String(item.quantity) : '',
    note: item?.note ?? '',
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState(false);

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
      await equipmentStore.saveStock({ id: item?.id, ...form, quantity: Number(form.quantity || 0) });
      return item ? '저장했습니다' : '품목을 추가했습니다';
    });
  }

  const shown = form.quantity ? Number(form.quantity).toLocaleString('ko-KR') : '';

  return (
    <Sheet title={item ? item.name : '재고 품목 추가'} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <label className="field">
          <span>남은 양</span>
          <span className="fee-input">
            <input value={shown} onChange={(e) => setForm((f) => ({ ...f, quantity: digits(e.target.value).slice(0, 7).replace(/^0+(?=\d)/, '') }))} inputMode="numeric" autoComplete="off" placeholder="0" maxLength={9} />
            <span aria-hidden="true">{form.unit}</span>
          </span>
        </label>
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

// 대여 비품. 있는 것은 먼저 안내(사진, 위치, 주의 사항)를 보여주고, 수정을 누르면 입력 칸으로 바뀐다.
function GearSheet({ item, onClose, onDone }: { item: GearItem | null; onClose: () => void; onDone: (message: string) => void }) {
  const [editing, setEditing] = useState(!item);
  const [form, setForm] = useState({
    name: item?.name ?? '',
    quantity: String(item?.quantity ?? 1),
    location: item?.location ?? '',
    description: item?.description ?? '',
    precautions: item?.precautions ?? '',
    photo: item?.photo ?? '',
    lendable: item?.lendable ?? true,
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const set = (key: 'name' | 'location' | 'description' | 'precautions') => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }));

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

  async function pickPhoto(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    try {
      const photo = await shrinkPhoto(file, MAX_PHOTO_LENGTH);
      setForm((f) => ({ ...f, photo }));
    } catch (err) {
      setError(err instanceof Error && err.message.startsWith('사진') ? err.message : '사진을 읽지 못했습니다. 다른 사진을 골라 주세요.');
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    void run(async () => {
      await equipmentStore.saveGear({ id: item?.id, ...form, quantity: Number(form.quantity || 0) });
      return item ? '저장했습니다' : '비품을 추가했습니다';
    });
  }

  if (item && !editing) {
    return (
      <Sheet title={item.name} onClose={onClose}>
        {item.photo && <img className="photo" src={item.photo} alt={`${item.name} 사진`} />}
        <dl className="detail">
          <div><dt>보유</dt><dd>{item.quantity}개{!item.lendable && ' · 대여 중지'}</dd></div>
          {item.location && <div><dt>위치</dt><dd>{item.location}</dd></div>}
          {item.description && <div><dt>설명</dt><dd className="note">{item.description}</dd></div>}
          {item.precautions && <div><dt>주의</dt><dd className="note">{item.precautions}</dd></div>}
        </dl>
        <div className="actions">
          <button type="button" className="button" onClick={() => setEditing(true)}>수정</button>
          <button type="button" className="button primary" onClick={onClose}>닫기</button>
        </div>
      </Sheet>
    );
  }

  return (
    <Sheet title={item ? '비품 수정' : '대여 비품 추가'} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <div className="photo-field">
          {form.photo ? <img className="photo" src={form.photo} alt="고른 사진" /> : <div className="photo empty-photo">사진 없음</div>}
          <div className="actions">
            <button type="button" className="button small" onClick={() => fileInput.current?.click()}>{form.photo ? '사진 바꾸기' : '사진 고르기'}</button>
            {form.photo && <button type="button" className="button small" onClick={() => setForm((f) => ({ ...f, photo: '' }))}>사진 빼기</button>}
          </div>
          <input ref={fileInput} type="file" accept="image/*" hidden onChange={(e) => void pickPhoto(e)} />
        </div>
        <label className="field">
          <span>이름 <em aria-hidden="true">*</em></span>
          <input value={form.name} onChange={set('name')} autoComplete="off" required maxLength={60} />
        </label>
        <label className="field">
          <span>보유 수량 <em aria-hidden="true">*</em></span>
          <input value={form.quantity} onChange={(e) => setForm((f) => ({ ...f, quantity: digits(e.target.value).slice(0, 4) }))} inputMode="numeric" autoComplete="off" required maxLength={4} />
        </label>
        <label className="field">
          <span>보관 위치</span>
          <input value={form.location} onChange={set('location')} autoComplete="off" maxLength={100} placeholder="동아리방 책장 아래 칸" />
        </label>
        <label className="field">
          <span>설명</span>
          <textarea value={form.description} onChange={set('description')} rows={3} maxLength={1000} />
        </label>
        <label className="field">
          <span>주의 사항</span>
          <textarea value={form.precautions} onChange={set('precautions')} rows={3} maxLength={1000} placeholder="사용 후 씻어서 말려 주세요 등" />
        </label>
        <button type="button" className={`check-row ${form.lendable ? 'on' : ''}`} role="checkbox" aria-checked={form.lendable} onClick={() => setForm((f) => ({ ...f, lendable: !f.lendable }))}>
          <span className="check-box" aria-hidden="true">{form.lendable && <CheckIcon />}</span>
          <span className="row-text">
            <strong>대여 가능</strong>
            <small>끄면 목록에 대여 중지로 표시됩니다</small>
          </span>
        </button>

        {error && <p className="error" role="alert">{error}</p>}

        {removing && item ? (
          <div className="confirm">
            <p>{item.name} 비품을 삭제할까요?<br /><small>사진과 안내도 함께 지워지며 되돌릴 수 없습니다.</small></p>
            <div className="actions">
              <button type="button" className="button" onClick={() => setRemoving(false)}>취소</button>
              <button type="button" className="button danger" disabled={busy} onClick={() => void run(async () => { await equipmentStore.removeGear(item); return '비품을 삭제했습니다'; })}>삭제</button>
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
