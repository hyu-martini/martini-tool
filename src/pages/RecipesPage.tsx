import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import PageHeader from '../components/PageHeader';
import Sheet from '../components/Sheet';
import Skeleton from '../components/Skeleton';
import { useToast } from '../components/Toast';
import { CloseIcon, PlusIcon, SearchIcon } from '../components/icons';
import { equipmentStore, STOCK_CATEGORIES, type StockItem } from '../data/equipment';
import { describeError } from '../data/firebase';
import { amountText, MAX_INGREDIENTS, recipeStore, type Ingredient, type Recipe } from '../data/recipes';
import { useCached } from '../data/screenCache';

// 칵테일 레시피 목록. 한 잔에 들어가는 재료와 양을 적어 두면, 행사의 교육 준비에서 인원에 맞춰 필요한 양을 계산한다.
export default function RecipesPage() {
  const [recipes, setRecipes] = useCached<Recipe[]>('recipes');
  const [stock, setStock] = useCached<StockItem[]>('stock');
  const [loadError, setLoadError] = useState('');
  const [editing, setEditing] = useState<Recipe | 'new' | null>(null);
  const { show, toast } = useToast();

  const reload = useCallback(async () => {
    setLoadError('');
    try {
      const [recipeRows, stockRows] = await Promise.all([recipeStore.list(), equipmentStore.listStock()]);
      setRecipes(recipeRows);
      setStock(stockRows);
    } catch (error) {
      setLoadError(describeError(error));
    }
  }, [setRecipes, setStock]);

  useEffect(() => { void reload(); }, [reload]);

  const unitOf = (stockId: string) => stock?.find((s) => s.id === stockId)?.unit ?? '';

  return (
    <>
      <PageHeader title="레시피" back={{ to: '/more', label: '더보기' }} count={recipes?.length ?? null} countUnit="개" />
      <main className="content">
        {loadError ? (
          <div className="empty" role="alert">
            <strong>레시피를 불러오지 못했습니다</strong>
            <p>{loadError}</p>
            <button type="button" className="button small" onClick={() => void reload()}>다시 시도</button>
          </div>
        ) : recipes === null || stock === null ? (
          <Skeleton />
        ) : recipes.length === 0 ? (
          <div className="empty">
            <strong>등록된 레시피가 없습니다</strong>
            <p>한 잔에 들어가는 재료와 양을 적어 두면, 교육 인원에 맞춰 필요한 양을 계산해 줍니다.</p>
            <button type="button" className="button small" onClick={() => setEditing('new')}>레시피 추가</button>
          </div>
        ) : (
          <ul className="list">
            {recipes.map((recipe) => (
              <li key={recipe.id}>
                <button type="button" className="row" onClick={() => setEditing(recipe)}>
                  <span className="row-text">
                    <strong>{recipe.name}</strong>
                    <small>{recipe.ingredients.map((i) => `${stock.find((s) => s.id === i.stockId)?.name ?? i.name} ${amountText(i.amount, unitOf(i.stockId))}`).join(' · ')}</small>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </main>

      {recipes !== null && stock !== null && !loadError && (
        <div className="fab-stack">
          <button type="button" className="fab" onClick={() => setEditing('new')} aria-label="레시피 추가"><PlusIcon /></button>
        </div>
      )}
      {toast}

      {editing && stock && (
        <RecipeSheet
          recipe={editing === 'new' ? null : editing}
          stock={stock}
          onClose={() => setEditing(null)}
          onDone={(message) => { setEditing(null); show(message); void reload(); }}
        />
      )}
    </>
  );
}

interface SheetProps {
  recipe: Recipe | null;
  stock: StockItem[];
  onClose: () => void;
  onDone: (message: string) => void;
}

// 입력 중인 재료 한 줄. 양은 치는 대로 글자로 들고 있다가 저장할 때 숫자로 바꾼다.
type Line = { stockId: string; name: string; amount: string };

function RecipeSheet({ recipe, stock, onClose, onDone }: SheetProps) {
  const [name, setName] = useState(recipe?.name ?? '');
  const [note, setNote] = useState(recipe?.note ?? '');
  const [lines, setLines] = useState<Line[]>(() => (recipe?.ingredients ?? []).map((i) => ({ stockId: i.stockId, name: i.name, amount: String(i.amount) })));
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState(false);

  const itemOf = (stockId: string) => stock.find((s) => s.id === stockId);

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
      const ingredients: Ingredient[] = lines.map((line) => ({ stockId: line.stockId, name: itemOf(line.stockId)?.name ?? line.name, amount: Number(line.amount) }));
      await recipeStore.save({ id: recipe?.id, name, ingredients, note });
      return recipe ? '저장했습니다' : '레시피를 추가했습니다';
    });
  }

  return (
    <Sheet title={recipe ? '레시피 수정' : '레시피 추가'} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <label className="field">
          <span>칵테일 이름 <em aria-hidden="true">*</em></span>
          <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" required maxLength={60} />
        </label>

        <div className="field">
          <span>한 잔에 들어가는 재료 <em aria-hidden="true">*</em></span>
          {lines.length > 0 && (
            <ul className="ingredients">
              {lines.map((line, index) => {
                const item = itemOf(line.stockId);
                return (
                  <li key={line.stockId}>
                    <span className="row-text">
                      <strong>{item?.name ?? line.name}</strong>
                      {!item && <small>재고에서 지워진 품목입니다</small>}
                    </span>
                    <span className="fee-input amount-input">
                      <input
                        value={line.amount}
                        onChange={(e) => setLines((rows) => rows.map((row, i) => (i === index ? { ...row, amount: e.target.value.replace(/[^\d.]/g, '').slice(0, 6) } : row)))}
                        inputMode="decimal"
                        autoComplete="off"
                        placeholder="0"
                        aria-label={`${item?.name ?? line.name} 한 잔 분량`}
                      />
                      <span aria-hidden="true">{item?.unit ?? ''}</span>
                    </span>
                    <button type="button" className="icon-button" onClick={() => setLines((rows) => rows.filter((_, i) => i !== index))} aria-label={`${item?.name ?? line.name} 빼기`}><CloseIcon /></button>
                  </li>
                );
              })}
            </ul>
          )}
          {lines.length < MAX_INGREDIENTS && (
            <button type="button" className="button small" onClick={() => setPicking(true)}><PlusIcon />재료 추가</button>
          )}
          <small>재료는 비품 탭의 재고 품목 중에서 고릅니다. 얼음이나 가니시처럼 재고에 없는 것은 아래 메모에 적어 주세요.</small>
        </div>

        <label className="field">
          <span>메모</span>
          <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} maxLength={1000} placeholder="잔, 가니시, 만드는 법 등" />
        </label>

        {error && <p className="error" role="alert">{error}</p>}

        {removing && recipe ? (
          <div className="confirm">
            <p>{recipe.name} 레시피를 삭제할까요?<br /><small>이 레시피를 고른 교육 준비에서도 빠집니다.</small></p>
            <div className="actions">
              <button type="button" className="button" onClick={() => setRemoving(false)}>취소</button>
              <button type="button" className="button danger" disabled={busy} onClick={() => void run(async () => { await recipeStore.remove(recipe); return '레시피를 삭제했습니다'; })}>삭제</button>
            </div>
          </div>
        ) : (
          <div className="actions">
            {recipe && <button type="button" className="button danger-text narrow" onClick={() => setRemoving(true)} disabled={busy}>삭제</button>}
            <button type="submit" className="button primary" disabled={busy}>{busy ? '저장 중' : '저장'}</button>
          </div>
        )}
      </form>

      {picking && (
        <StockPicker
          stock={stock.filter((s) => !lines.some((line) => line.stockId === s.id))}
          onClose={() => setPicking(false)}
          onPick={(item) => { setLines((rows) => [...rows, { stockId: item.id, name: item.name, amount: '' }]); setPicking(false); }}
        />
      )}
    </Sheet>
  );
}

// 재고 품목 고르기. 분류별로 묶어 보여주고 이름으로 찾을 수 있다.
function StockPicker({ stock, onClose, onPick }: { stock: StockItem[]; onClose: () => void; onPick: (item: StockItem) => void }) {
  const [query, setQuery] = useState('');
  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const shown = stock.filter((s) => !q || s.name.toLowerCase().includes(q));
    return STOCK_CATEGORIES.map((category) => ({ category, items: shown.filter((s) => s.category === category) })).filter((g) => g.items.length > 0);
  }, [stock, query]);

  return (
    <Sheet title="재료 고르기" onClose={onClose}>
      <div className="search">
        <SearchIcon />
        <input type="search" enterKeyHint="search" placeholder="재고 품목 이름" aria-label="재고 품목 검색" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>
      {groups.length === 0 ? (
        <div className="empty compact"><p>{query.trim() ? '검색 결과가 없습니다.' : '고를 수 있는 재고 품목이 없습니다. 비품 탭에서 먼저 등록해 주세요.'}</p></div>
      ) : groups.map((group) => (
        <section key={group.category} aria-label={group.category}>
          <h2 className="section-label">{group.category}</h2>
          <ul className="list on-surface">
            {group.items.map((item) => (
              <li key={item.id}>
                <button type="button" className="row" onClick={() => onPick(item)}>
                  <span className="row-text"><strong>{item.name}</strong></span>
                  <span className="badge">{item.unit}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </Sheet>
  );
}
