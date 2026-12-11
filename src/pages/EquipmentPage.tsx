import PageHeader from '../components/PageHeader';

// 더미 화면: 구성만 보여주는 가짜 데이터다.
const items = [
  { name: '보스턴 셰이커', total: 6, available: 4 },
  { name: '지거', total: 8, available: 8 },
  { name: '바 스푼', total: 8, available: 5 },
  { name: '스트레이너', total: 5, available: 0 },
  { name: '믹싱 글라스', total: 3, available: 2 },
];

export default function EquipmentPage() {
  return (
    <>
      <PageHeader title="비품" />
      <main className="content">
        <p className="dummy-note"><span className="badge dashed">더미 화면</span> 구성만 보여주는 가짜 자료입니다.</p>
        <ul className="list">
          {items.map((item) => (
            <li key={item.name}>
              <div className="row static">
                <span className="row-text">
                  <strong>{item.name}</strong>
                  <small>보유 {item.total}개</small>
                </span>
                <span className={`badge ${item.available ? 'accent' : ''}`}>
                  {item.available ? `대여 가능 ${item.available}` : '모두 대여 중'}
                </span>
              </div>
            </li>
          ))}
        </ul>
      </main>
    </>
  );
}
