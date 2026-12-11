import { useCallback, useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { consumeNoticeState } from '../components/NoticeBell';
import PageHeader from '../components/PageHeader';
import StaffBell from '../components/StaffBell';
import { useToast } from '../components/Toast';
import { PlusIcon } from '../components/icons';
import { equipmentStore, type StockItem } from '../data/equipment';
import { describeError } from '../data/firebase';
import StockView, { StockSheet } from './StockView';
import GearView from './GearView';
import Skeleton from '../components/Skeleton';
import { useCached } from '../data/screenCache';
import PullToRefresh from '../components/PullToRefresh';

type View = 'stock' | 'gear';

// 비품 탭. 재고(술·재료의 남은 양)와 대여 비품(빌려 쓰는 물건, 지금 빌려 간 사람, 대여 기록)을 나눠 본다.
// 대여 비품과 기록은 GearView.tsx가 맡는다.
export default function EquipmentPage() {
  const [view, setView] = useState<View>('stock');
  const [stock, setStock] = useCached<StockItem[]>('stock');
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

  // 알림에서 넘어왔으면 재고 보기로 바꾸고 그 품목의 창을 바로 연다. 목록을 다 받은 뒤에 찾는다.
  const openStockId = (useLocation().state as { openStock?: string } | null)?.openStock;
  useEffect(() => {
    if (!openStockId || !stock) return;
    const item = stock.find((s) => s.id === openStockId);
    if (item) {
      setView('stock');
      setEditingStock(item);
    }
    consumeNoticeState();
  }, [openStockId, loaded]);

  return (
    <>
      {/* 보기 전환을 맨 위 한 줄에 둔다. 스크롤해도 위에 붙어 있다. */}
      <PageHeader title="비품" brandAction={<StaffBell />}>
        <div className="segmented view-switch" role="radiogroup" aria-label="보기">
          <label>
            <input type="radio" name="equipment-view" checked={view === 'stock'} onChange={() => setView('stock')} />
            <span>재고{stock && ` ${stock.length}`}</span>
          </label>
          <label>
            <input type="radio" name="equipment-view" checked={view === 'gear'} onChange={() => setView('gear')} />
            <span>대여 비품</span>
          </label>
        </div>
      </PageHeader>
      <PullToRefresh onRefresh={reload} />
      <main className="content">
        {view !== 'stock' ? (
          <GearView />
        ) : loadError ? (
          <div className="empty" role="alert">
            <strong>비품을 불러오지 못했습니다</strong>
            <p>{loadError}</p>
            <button type="button" className="button small" onClick={() => void reload()}>다시 시도</button>
          </div>
        ) : !loaded ? (
          <Skeleton kind="grid" />
        ) : (
          stock.length === 0 ? (
            <div className="empty">
              <strong>등록된 재고가 없습니다</strong>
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
