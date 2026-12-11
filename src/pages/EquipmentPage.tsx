import { useCallback, useEffect, useState } from 'react';
import PageHeader from '../components/PageHeader';
import { useToast } from '../components/Toast';
import { PlusIcon } from '../components/icons';
import { equipmentStore, type StockItem } from '../data/equipment';
import { describeError } from '../data/firebase';
import StockView, { StockSheet } from './StockView';
import GearView from './GearView';

type View = 'stock' | 'gear' | 'log';

// 비품 탭. 재고(술·재료의 남은 양), 대여 비품(빌려 쓰는 물건과 지금 빌려 간 사람), 대여 기록을 나눠 본다.
// 대여 비품과 기록은 GearView.tsx가 맡는다.
export default function EquipmentPage() {
  const [view, setView] = useState<View>('stock');
  const [stock, setStock] = useState<StockItem[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const [editingStock, setEditingStock] = useState<StockItem | 'new' | null>(null);
  const { show, toast } = useToast();

  const reload = useCallback(async () => {
    setLoadError('');
    try {
      setStock(await equipmentStore.listStock());
    } catch (error) {
      setLoadError(describeError(error));
    }
  }, []);

  useEffect(() => { void reload(); }, [reload]);

  const loaded = stock !== null;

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
            <span>대여 비품</span>
          </label>
          <label>
            <input type="radio" name="equipment-view" checked={view === 'log'} onChange={() => setView('log')} />
            <span>대여 기록</span>
          </label>
        </div>

        {view !== 'stock' ? (
          <GearView view={view} />
        ) : loadError ? (
          <div className="empty" role="alert">
            <strong>비품을 불러오지 못했습니다</strong>
            <p>{loadError}</p>
            <button type="button" className="button small" onClick={() => void reload()}>다시 시도</button>
          </div>
        ) : !loaded ? (
          <div className="empty" role="status"><p>불러오는 중</p></div>
        ) : (
          stock.length === 0 ? (
            <div className="empty">
              <strong>등록된 재고가 없습니다</strong>
              <p>술과 재료를 등록하고 남은 양을 적어 두세요.</p>
              <button type="button" className="button small" onClick={() => setEditingStock('new')}>품목 추가</button>
            </div>
          ) : (
            <StockView items={stock} onOpen={setEditingStock} />
          )
        )}
      </main>

      {view === 'stock' && loaded && !loadError && (
        <div className="fab-stack">
          <button type="button" className="fab" onClick={() => setEditingStock('new')} aria-label="재고 품목 추가">
            <PlusIcon />
          </button>
        </div>
      )}
      {toast}

      {editingStock && (
        <StockSheet
          item={editingStock === 'new' ? null : editingStock}
          onClose={() => setEditingStock(null)}
          onChanged={() => void reload()}
          onDone={(message) => { setEditingStock(null); show(message); void reload(); }}
        />
      )}
    </>
  );
}
