import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import PageHeader from '../components/PageHeader';
import { useToast } from '../components/Toast';
import { ChevronIcon, PlusIcon } from '../components/icons';
import { describeError } from '../data/firebase';
import { formatMeetingDate, meetingStore, meetingTitle, type Meeting } from '../data/meetings';
import { semesterLabel } from '../data/members';
import { useSemester } from '../data/semester';
import Skeleton from '../components/Skeleton';
import { useCached } from '../data/screenCache';

// 학기의 회의록 목록. 줄을 누르면 그 회의의 회의록을 쓰는 화면으로 간다.
export default function MeetingsPage() {
  const semester = useSemester();
  const navigate = useNavigate();
  const [meetings, setMeetings] = useCached<Meeting[]>(`meetings:${semester}`);
  const [loadError, setLoadError] = useState('');
  const [creating, setCreating] = useState(false);
  const { show, toast } = useToast();

  const reload = useCallback(async () => {
    setLoadError('');
    try {
      setMeetings(await meetingStore.list(semester));
    } catch (error) {
      setLoadError(describeError(error));
    }
  }, [semester]);

  // 학기가 바뀌면 그 학기의 기억해 둔 목록(없으면 자리 표시)이 먼저 보이고, 새로 받은 내용으로 바뀐다.
  useEffect(() => {
    void reload();
  }, [reload]);

  // 물어보는 칸 없이 오늘 날짜의 빈 회의록을 만들고 바로 쓰는 화면으로 간다.
  async function create() {
    setCreating(true);
    try {
      const meeting = await meetingStore.create(semester);
      navigate(`/more/meetings/${meeting.id}`);
    } catch (error) {
      show(describeError(error));
      setCreating(false);
    }
  }

  return (
    <>
      <PageHeader title="회의록" back={{ to: '/more', label: '더보기' }} count={meetings?.length ?? null} countUnit="개" />

      <main className="content">
        {loadError ? (
          <div className="empty" role="alert">
            <strong>회의록을 불러오지 못했습니다</strong>
            <p>{loadError}</p>
            <button type="button" className="button small" onClick={() => void reload()}>다시 시도</button>
          </div>
        ) : !meetings ? (
          <Skeleton />
        ) : meetings.length === 0 ? (
          <div className="empty">
            <strong>{semesterLabel(semester)} 회의록이 없습니다</strong>
            <button type="button" className="button small" onClick={() => void create()} disabled={creating}>회의록 쓰기</button>
          </div>
        ) : (
          <ul className="list">
            {meetings.map((meeting) => {
              const preview = meeting.body.trim().split('\n')[0];
              return (
                <li key={meeting.id}>
                  <Link to={`/more/meetings/${meeting.id}`} className="row">
                    <span className="row-text">
                      <strong>{meetingTitle(meeting)}</strong>
                      <small>{formatMeetingDate(meeting.heldAt)}{preview && ` · ${preview}`}</small>
                    </span>
                    <ChevronIcon />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </main>

      <div className="fab-stack">
        <button type="button" className="fab" onClick={() => void create()} disabled={creating} aria-label="회의록 쓰기"><PlusIcon /></button>
      </div>
      {toast}
    </>
  );
}
