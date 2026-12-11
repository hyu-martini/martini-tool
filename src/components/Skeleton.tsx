interface Props {
  // list: 둥근 글자와 두 줄이 있는 목록, cards: 행사처럼 쌓인 카드, grid: 재고처럼 세 칸씩 놓인 카드
  kind?: 'list' | 'cards' | 'grid';
  count?: number;
}

// 불러오는 동안 보여주는 자리 표시. 곧 나올 내용과 같은 모양이라 내용이 들어올 때 화면이 덜 흔들린다.
export default function Skeleton({ kind = 'list', count = kind === 'grid' ? 6 : kind === 'cards' ? 3 : 5 }: Props) {
  const items = Array.from({ length: count }, (_, i) => i);

  if (kind === 'cards') {
    return (
      <div className="cards skeleton" role="status" aria-label="불러오는 중">
        {items.map((i) => (
          <div key={i} className="card">
            <span className="bone line short" />
            <span className="bone line wide" />
            <span className="bone line" />
          </div>
        ))}
      </div>
    );
  }

  if (kind === 'grid') {
    return (
      <div className="stock-grid skeleton" role="status" aria-label="불러오는 중">
        {items.map((i) => <div key={i} className="bone tile" />)}
      </div>
    );
  }

  return (
    <ul className="list skeleton" role="status" aria-label="불러오는 중">
      {items.map((i) => (
        <li key={i}>
          <div className="row">
            <span className="bone circle" />
            <span className="row-text"><span className="bone line" /><span className="bone line short" /></span>
          </div>
        </li>
      ))}
    </ul>
  );
}
