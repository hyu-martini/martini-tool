import { useMemo } from 'react';
import {
  bottlesOf, formatAmount, STOCK_CATEGORIES, stockLevel,
  type StockItem,
} from '../data/equipment';
import { LIQUID, Bottle } from '../components/Bottle';

// 재고를 병 그림으로 보여주고 고치는 화면. 비품 탭(EquipmentPage)의 "재고" 보기가 쓴다.
//   목록: 품목마다 병 안에 남은 양이 액체 높이로 보인다. 한 병 용량을 적지 않은 품목은 숫자 타일로 보인다.
//   수정: 병의 액체를 위아래로 끌어 남은 양을 맞추고, 새 병 개수는 −/+로 바꾼다. 손을 떼면 저장된다.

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
