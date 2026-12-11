import { useState } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import type { MemberSession } from '../auth/memberSession';
import PageHeader from '../components/PageHeader';
import TabBar, { type Tab } from '../components/TabBar';
import { useToast } from '../components/Toast';
import { BoxIcon, CalendarIcon, ChevronIcon, HomeIcon, UserIcon } from '../components/icons';
import { semesterLabel } from '../data/members';

interface Props {
  member: MemberSession;
  onLogout: () => Promise<void>;
}

const tabs: Tab[] = [
  { to: '/home', label: '홈', icon: HomeIcon },
  { to: '/events', label: '행사', icon: CalendarIcon },
  { to: '/equipment', label: '비품', icon: BoxIcon },
  { to: '/my', label: '내 정보', icon: UserIcon },
];

// 부원이 이름과 학번으로 들어오면 보는 화면. 운영 화면과 같은 틀(상단, 카드·목록, 하단 탭)을 쓴다.
// 부원용 기능은 아직 정하지 않아서, 내 정보와 로그아웃 말고는 구성만 보여주는 가짜 자료다.
export default function MemberHome({ member, onLogout }: Props) {
  return (
    <div className="app">
      <Routes>
        <Route path="/home" element={<HomeTab member={member} />} />
        <Route path="/events" element={<EventsTab />} />
        <Route path="/equipment" element={<EquipmentTab />} />
        <Route path="/my" element={<MyTab member={member} onLogout={onLogout} />} />
        <Route path="*" element={<Navigate to="/home" replace />} />
      </Routes>
      <TabBar tabs={tabs} />
    </div>
  );
}

// ---------- 가짜 자료 ----------
const NOTICES = [
  { title: '12월 정기 모임 안내', date: '12월 9일' },
  { title: '교육 참가비 입금 계좌가 바뀌었습니다', date: '12월 2일' },
  { title: '비품 대여는 행사 전날까지 신청해 주세요', date: '11월 25일' },
];
const EVENTS = [
  { title: '칵테일 교육: 사워 계열', type: '칵테일 교육', when: '12월 17일 (목) 19:00', place: '학생회관 304호', status: '모집 중', mine: '신청 완료', applied: 14, capacity: 20 },
  { title: '종강총회', type: '총회', when: '12월 31일 (목) 19:00', place: '학생회관 대강당', status: '모집 예정', mine: '', applied: 0, capacity: 60 },
  { title: '칵테일 교육: 기본 도구', type: '칵테일 교육', when: '11월 27일 (금) 19:00', place: '학생회관 304호', status: '진행 완료', mine: '출석', applied: 18, capacity: 20 },
];
const ITEMS = [
  { name: '보스턴 셰이커', total: 6, available: 4 },
  { name: '지거', total: 8, available: 8 },
  { name: '바 스푼', total: 8, available: 5 },
  { name: '스트레이너', total: 5, available: 0 },
  { name: '믹싱 글라스', total: 3, available: 2 },
];

const DummyNote = () => (
  <p className="dummy-note"><span className="badge dashed">더미 화면</span> 구성만 보여주는 가짜 자료입니다.</p>
);

function EventCard({ event, onApply }: { event: (typeof EVENTS)[number]; onApply?: () => void }) {
  return (
    <div className="card">
      <div className="card-top">
        <span className="badges">
          <span className={`badge ${event.status === '모집 중' ? 'accent' : ''}`}>{event.status}</span>
          <span className="badge dashed">{event.type}</span>
        </span>
        {event.mine && <span className="badge accent">{event.mine}</span>}
      </div>
      <strong>{event.title}</strong>
      <small>{event.when} · {event.place}</small>
      <div className="meter" aria-hidden="true"><span style={{ width: `${(event.applied / event.capacity) * 100}%` }} /></div>
      <small>신청 {event.applied}명 / 정원 {event.capacity}명</small>
      {onApply && event.status === '모집 중' && !event.mine && (
        <div className="actions"><button type="button" className="button small primary" onClick={onApply}>참가 신청</button></div>
      )}
    </div>
  );
}

function HomeTab({ member }: { member: MemberSession }) {
  return (
    <>
      <PageHeader title="홈">
        <div className="header-row">
          <p className="roster-label">{semesterLabel(member.semester)}<strong>{member.name} 님</strong></p>
        </div>
      </PageHeader>
      <main className="content">
        <DummyNote />
        <section aria-label="다가오는 행사">
          <h2 className="section-label">다가오는 행사</h2>
          <EventCard event={EVENTS[0]} />
        </section>
        <section aria-label="공지">
          <h2 className="section-label">공지</h2>
          <ul className="list">
            {NOTICES.map((notice) => (
              <li key={notice.title}>
                <div className="row static">
                  <span className="row-text">
                    <strong>{notice.title}</strong>
                    <small>{notice.date}</small>
                  </span>
                  <ChevronIcon />
                </div>
              </li>
            ))}
          </ul>
        </section>
      </main>
    </>
  );
}

function EventsTab() {
  const { show, toast } = useToast();
  return (
    <>
      <PageHeader title="행사" />
      <main className="content">
        <DummyNote />
        <ul className="cards">
          {EVENTS.map((event) => (
            <li key={event.title}><EventCard event={event} onApply={() => show('준비 중인 기능입니다')} /></li>
          ))}
        </ul>
      </main>
      {toast}
    </>
  );
}

function EquipmentTab() {
  return (
    <>
      <PageHeader title="비품" />
      <main className="content">
        <DummyNote />
        <ul className="list">
          {ITEMS.map((item) => (
            <li key={item.name}>
              <div className="row static">
                <span className="row-text">
                  <strong>{item.name}</strong>
                  <small>보유 {item.total}개</small>
                </span>
                <span className={`badge ${item.available ? 'accent' : ''}`}>{item.available ? `대여 가능 ${item.available}` : '모두 대여 중'}</span>
              </div>
            </li>
          ))}
        </ul>
      </main>
    </>
  );
}

// 내 정보는 실제 로그인 정보다. 아래 메뉴는 자리만 잡아 둔 것이다.
function MyTab({ member, onLogout }: Props) {
  const [busy, setBusy] = useState(false);
  return (
    <>
      <PageHeader title="내 정보" />
      <main className="content">
        <section className="account">
          <span className="avatar large" aria-hidden="true">{member.name.slice(0, 1)}</span>
          <div className="row-text">
            <strong>{member.name}</strong>
            <small>{member.studentId} · {semesterLabel(member.semester)} 부원</small>
          </div>
          <button type="button" className="button small" disabled={busy} onClick={() => { setBusy(true); void onLogout(); }}>로그아웃</button>
        </section>
        <ul className="list">
          {['내 신청 내역', '회비 납부 확인', '비품 대여 내역'].map((menu) => (
            <li key={menu}>
              <div className="row static muted">
                <span className="row-text"><strong>{menu}</strong></span>
                <span className="badge dashed">준비 중</span>
              </div>
            </li>
          ))}
        </ul>
      </main>
    </>
  );
}
