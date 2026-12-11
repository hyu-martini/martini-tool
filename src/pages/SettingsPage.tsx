import { useEffect, useState } from 'react';
import PageHeader from '../components/PageHeader';
import Sheet from '../components/Sheet';
import { useToast } from '../components/Toast';
import { CheckIcon, ChevronIcon } from '../components/icons';
import { useSession } from '../auth/AuthGate';
import { describeError } from '../data/firebase';
import { currentSemester, memberStore, semesterLabel } from '../data/members';
import { countPersonalData, purgeable, purgePersonalData, purgeTotal, type PurgeCounts } from '../data/purge';
import { nextSemester, saveSemester, useSemester } from '../data/semester';

// 운영 설정. 자주 바꾸지 않는 설정을 모아 둔다.
// 학기는 한 학기에 한 번 바꾸는 값이라 더보기 첫 화면이 아니라 여기에 둔다.
// 관리자가 바꾸면 모든 운영진의 화면에 함께 적용된다.
export default function SettingsPage() {
  const { isManager } = useSession();
  const semester = useSemester();
  const [semesters, setSemesters] = useState<string[]>([semester]);
  const [picking, setPicking] = useState(false);
  const [saving, setSaving] = useState(false);
  // 지난 학기 개인정보 파기: 창이 열려 있는지, 고른 학기, 그 학기에 지울 자료의 수(세는 중이면 null)
  const [purging, setPurging] = useState(false);
  const [target, setTarget] = useState('');
  const [counts, setCounts] = useState<PurgeCounts | null>(null);
  const [purgeError, setPurgeError] = useState('');
  const past = semesters.filter((term) => purgeable(term, semester));
  const { show, toast } = useToast();

  // 고를 수 있는 학기: 명부가 있는 학기, 지금 학기, 다음 학기(미리 준비할 때).
  useEffect(() => {
    let stale = false;
    const base = [semester, currentSemester(), nextSemester(currentSemester())];
    const apply = (known: string[]) => { if (!stale) setSemesters([...new Set([...base, ...known])].sort().reverse()); };
    memberStore.semesters().then(apply).catch(() => apply([]));
    return () => { stale = true; };
  }, [semester]);

  async function choose(next: string) {
    if (next === semester) return setPicking(false);
    setSaving(true);
    try {
      await saveSemester(next);
      setPicking(false);
      show(`${semesterLabel(next)}로 바꿨습니다`);
    } catch (error) {
      show(describeError(error));
    } finally {
      setSaving(false);
    }
  }

  async function pickTarget(term: string) {
    setTarget(term);
    setCounts(null);
    setPurgeError('');
    try {
      setCounts(await countPersonalData(term));
    } catch (error) {
      setPurgeError(describeError(error));
    }
  }

  async function purge() {
    setSaving(true);
    setPurgeError('');
    try {
      const done = await purgePersonalData(target, semester);
      setPurging(false);
      setTarget('');
      show(`${semesterLabel(target)} 자료 ${purgeTotal(done)}건을 파기했습니다`);
    } catch (error) {
      setPurgeError(describeError(error));
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <PageHeader title="운영 설정" back={{ to: '/more', label: '더보기' }} />

      <main className="content">
        <ul className="list">
          <li>
            {isManager ? (
              <button type="button" className="row" onClick={() => setPicking(true)} aria-haspopup="dialog">
                <span className="row-text"><strong>학기</strong></span>
                <span className="row-value">{semesterLabel(semester)}</span>
                <ChevronIcon />
              </button>
            ) : (
              <div className="row static">
                <span className="row-text"><strong>학기</strong></span>
                <span className="row-value">{semesterLabel(semester)}</span>
              </div>
            )}
          </li>
          {isManager && (
            <li>
              <button type="button" className="row" onClick={() => { setTarget(''); setCounts(null); setPurgeError(''); setPurging(true); }} aria-haspopup="dialog">
                <span className="row-text"><strong>지난 학기 개인정보 파기</strong></span>
                <ChevronIcon />
              </button>
            </li>
          )}
        </ul>
      </main>
      {toast}

      {picking && (
        <Sheet title="학기 선택" onClose={() => setPicking(false)}>
          <ul className="options" role="radiogroup" aria-label="학기">
            {semesters.map((term) => {
              const selected = term === semester;
              return (
                <li key={term}>
                  <button type="button" role="radio" aria-checked={selected} className={`option ${selected ? 'on' : ''}`} onClick={() => void choose(term)} disabled={saving}>
                    <span className="row-text">
                      <strong>{semesterLabel(term)}</strong>
                      {term === currentSemester() && <small>이번 학기</small>}
                      {term === nextSemester(currentSemester()) && <small>다음 학기</small>}
                    </span>
                    <span className="option-mark" aria-hidden="true">{selected && <CheckIcon />}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </Sheet>
      )}

      {purging && (
        <Sheet title="지난 학기 개인정보 파기" onClose={() => setPurging(false)}>
          {past.length === 0 ? (
            <p className="hint flush">파기할 지난 학기가 없습니다</p>
          ) : (
            <ul className="options" role="radiogroup" aria-label="파기할 학기">
              {past.map((term) => (
                <li key={term}>
                  <button type="button" role="radio" aria-checked={term === target} className={`option ${term === target ? 'on' : ''}`} onClick={() => void pickTarget(term)} disabled={saving}>
                    <span className="row-text"><strong>{semesterLabel(term)}</strong></span>
                    <span className="option-mark" aria-hidden="true">{term === target && <CheckIcon />}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {purgeError && <p className="error" role="alert">{purgeError}</p>}
          {target && !purgeError && (counts === null ? (
            <p className="hint flush" role="status">세는 중</p>
          ) : purgeTotal(counts) === 0 ? (
            <p className="hint flush">{semesterLabel(target)}에는 파기할 자료가 없습니다</p>
          ) : (
            <div className="confirm">
              <p>{semesterLabel(target)}의 개인정보를 파기할까요?<br /><small>부원 {counts.members}명, 가입 신청 {counts.applications}건, 행사 신청 {counts.eventApplications}건을 지웁니다. 되돌릴 수 없습니다.</small></p>
              <div className="actions">
                <button type="button" className="button" onClick={() => setPurging(false)} disabled={saving}>취소</button>
                <button type="button" className="button danger" onClick={() => void purge()} disabled={saving}>{saving ? '파기 중' : '파기'}</button>
              </div>
            </div>
          ))}
        </Sheet>
      )}
    </>
  );
}
