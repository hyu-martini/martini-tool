import { useEffect, useState } from 'react';
import PageHeader from '../components/PageHeader';
import Sheet from '../components/Sheet';
import { useToast } from '../components/Toast';
import { CheckIcon, ChevronIcon } from '../components/icons';
import { useSession } from '../auth/AuthGate';
import { describeError } from '../data/firebase';
import { currentSemester, memberStore, semesterLabel } from '../data/members';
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
        </ul>
        <p className="hint">
          명부, 가입 신청, 행사가 이 학기를 보여줍니다. 학기가 바뀔 때 한 번 바꾸면 모든 운영진에게 함께 적용됩니다.
          {!isManager && ' 학기는 관리자만 바꿀 수 있습니다.'}
        </p>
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
    </>
  );
}
