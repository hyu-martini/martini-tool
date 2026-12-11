import { useCallback, useEffect, useState } from 'react';
import PageHeader from '../components/PageHeader';
import Sheet from '../components/Sheet';
import { useToast } from '../components/Toast';
import { CheckIcon, ChevronIcon, UsersIcon } from '../components/icons';
import { describeError } from '../data/firebase';
import { JOIN_CHANGED, joinStore, type Application } from '../data/join';
import { formatPhone, semesterLabel } from '../data/members';
import { useSemester } from '../data/semester';
import Skeleton from '../components/Skeleton';

// 들어온 가입 신청을 처리하는 화면: 입금 확인 → 수락하면 명부에 등록.
// 명부 화면 오른쪽 위의 알림으로 들어온다. 신청 받기 설정과 링크는 더보기에 있다.
export default function ApplicationsPage() {
  const semester = useSemester();
  const [applications, setApplications] = useState<Application[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const [selected, setSelected] = useState<Application | null>(null);
  const { show, toast } = useToast();

  const reload = useCallback(async () => {
    setLoadError('');
    try {
      setApplications(await joinStore.listApplications(semester));
      window.dispatchEvent(new Event(JOIN_CHANGED));
    } catch (error) {
      setLoadError(describeError(error));
    }
  }, [semester]);

  useEffect(() => { void reload(); }, [reload]);

  const waiting = applications?.filter((a) => !a.paid).length ?? 0;

  return (
    <>
      <PageHeader
        title="가입 신청"
        back={{ to: '/members', label: '명부' }}
        count={applications?.length ?? null}
        countUnit="건"
        action={<span className="badge">{semesterLabel(semester)}</span>}
      />

      <main className="content">
        {loadError ? (
          <div className="empty" role="alert">
            <strong>신청 목록을 불러오지 못했습니다</strong>
            <p>{loadError}</p>
            <button type="button" className="button small" onClick={() => void reload()}>다시 시도</button>
          </div>
        ) : !applications ? (
          <Skeleton />
        ) : applications.length === 0 ? (
          <div className="empty">
            <UsersIcon />
            <strong>처리할 신청이 없습니다</strong>
          </div>
        ) : (
          <>
            <p className="result-count">입금 확인 전 <strong>{waiting}건</strong> · 수락 대기 <strong>{applications.length - waiting}건</strong></p>
            <ul className="list">
              {applications.map((a) => (
                <li key={a.id}>
                  <button type="button" className="row" onClick={() => setSelected(a)}>
                    <span className="avatar" aria-hidden="true">{a.name.slice(0, 1)}</span>
                    <span className="row-text">
                      <strong>{a.name}</strong>
                      <small>{a.studentId} · {a.department}</small>
                    </span>
                    <span className={`badge ${a.paid ? 'accent' : ''}`}>{a.paid ? '입금 확인' : '입금 전'}</span>
                    <ChevronIcon />
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </main>
      {toast}

      {selected && (
        <ApplicationSheet
          application={selected}
          onClose={() => setSelected(null)}
          onChanged={(next) => { setSelected(next); void reload(); }}
          onDone={(message) => { setSelected(null); show(message); void reload(); }}
        />
      )}
    </>
  );
}
interface ApplicationSheetProps {
  application: Application;
  onClose: () => void;
  onChanged: (application: Application) => void;
  onDone: (message: string) => void;
}

function ApplicationSheet({ application, onClose, onChanged, onDone }: ApplicationSheetProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [rejecting, setRejecting] = useState(false);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
  }

  const togglePaid = () => run(async () => {
    await joinStore.setPaid(application, !application.paid);
    onChanged({ ...application, paid: !application.paid });
  });
  const accept = () => run(async () => {
    await joinStore.accept(application);
    onDone(`${application.name} 님을 명부에 등록했습니다`);
  });
  const reject = () => run(async () => {
    await joinStore.reject(application);
    onDone(`${application.name} 님의 신청을 삭제했습니다`);
  });

  return (
    <Sheet title="가입 신청" onClose={onClose}>
      <div className="profile">
        <span className="avatar large" aria-hidden="true">{application.name.slice(0, 1)}</span>
        <div>
          <strong>{application.name}</strong>
          <small>{semesterLabel(application.semester)} 신청{application.createdAt && ` · ${new Date(application.createdAt).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric' })}`}</small>
        </div>
      </div>

      <dl className="detail">
        <div><dt>학번</dt><dd>{application.studentId}</dd></div>
        <div><dt>학과</dt><dd>{[application.college, application.department].filter(Boolean).join(' · ')}</dd></div>
        <div><dt>학년</dt><dd>{application.grade || '-'}</dd></div>
        <div><dt>성별</dt><dd>{application.gender || '-'}</dd></div>
        <div><dt>연락처</dt><dd><a href={`tel:${application.phone}`}>{formatPhone(application.phone)}</a></dd></div>
      </dl>

      <button type="button" className={`check-row ${application.paid ? 'on' : ''}`} role="checkbox" aria-checked={application.paid} onClick={togglePaid} disabled={busy}>
        <span className="check-box" aria-hidden="true">{application.paid && <CheckIcon />}</span>
        <span className="row-text">
          <strong>회비 입금을 확인했습니다</strong>
          <small>{application.paid ? '수락하면 명부에 등록됩니다' : '입금을 확인해야 수락할 수 있습니다'}</small>
        </span>
      </button>

      {error && <p className="error" role="alert">{error}</p>}

      {rejecting ? (
        <div className="confirm">
          <p>{application.name} 님의 신청을 삭제할까요?<br /><small>입력한 정보가 지워지며 되돌릴 수 없습니다.</small></p>
          <div className="actions">
            <button type="button" className="button" onClick={() => setRejecting(false)}>취소</button>
            <button type="button" className="button danger" onClick={reject} disabled={busy}>신청 삭제</button>
          </div>
        </div>
      ) : (
        <div className="actions">
          <button type="button" className="button danger-text narrow" onClick={() => setRejecting(true)} disabled={busy}>거절</button>
          <button type="button" className="button primary" onClick={accept} disabled={busy || !application.paid}>수락하고 명부에 등록</button>
        </div>
      )}
    </Sheet>
  );
}
