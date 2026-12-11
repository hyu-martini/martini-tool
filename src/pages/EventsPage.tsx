import PageHeader from '../components/PageHeader';
import { ChevronIcon } from '../components/icons';

// 더미 화면: 구성만 보여주는 가짜 데이터다. 기능 설계 후 실제 화면으로 바꾼다.
const events = [
  { title: '11월 칵테일 교육', date: '11월 20일 (금) 19:00', status: '모집 중', applied: 14, capacity: 20 },
  { title: '종강총회', date: '12월 18일 (금) 18:30', status: '모집 예정', applied: 0, capacity: 60 },
  { title: '10월 칵테일 교육', date: '10월 16일 (금) 19:00', status: '진행 완료', applied: 20, capacity: 20 },
];

export default function EventsPage() {
  return (
    <>
      <PageHeader title="행사" />
      <main className="content">
        <p className="dummy-note"><span className="badge dashed">더미 화면</span> 구성만 보여주는 가짜 자료입니다.</p>
        <ul className="cards">
          {events.map((event) => (
            <li key={event.title} className="card">
              <div className="card-top">
                <span className={`badge ${event.status === '모집 중' ? 'accent' : ''}`}>{event.status}</span>
                <ChevronIcon />
              </div>
              <strong>{event.title}</strong>
              <small>{event.date}</small>
              <div className="meter" aria-hidden="true"><span style={{ width: `${(event.applied / event.capacity) * 100}%` }} /></div>
              <small>신청 {event.applied}명 / 정원 {event.capacity}명</small>
            </li>
          ))}
        </ul>
      </main>
    </>
  );
}
