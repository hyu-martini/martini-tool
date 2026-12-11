import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import DepartmentPicker from '../components/DepartmentPicker';
import PageHeader from '../components/PageHeader';
import SelectField from '../components/SelectField';
import Sheet from '../components/Sheet';
import { useToast } from '../components/Toast';
import { BellIcon, ChevronIcon, CloseIcon, CopyIcon, MessageIcon, PhoneIcon, PlusIcon, SearchIcon, UsersIcon } from '../components/icons';
import { Link } from 'react-router-dom';
import { GENDERS, GRADES } from '../data/colleges';
import { describeError } from '../data/firebase';
import { JOIN_CHANGED, joinStore } from '../data/join';
import { formatPhone, memberStore, semesterLabel, type Member } from '../data/members';
import { useSemester } from '../data/semester';
import { useSession } from '../auth/AuthGate';

const INITIALS = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
const PLAIN: Record<string, string> = { ㄲ: 'ㄱ', ㄸ: 'ㄷ', ㅃ: 'ㅂ', ㅆ: 'ㅅ', ㅉ: 'ㅈ' };

// 이름의 첫 글자 초성. 긴 목록을 훑어 찾기 쉽게 구역을 나누는 데 쓴다.
function initialOf(name: string): string {
  const code = name.charCodeAt(0);
  if (code >= 0xac00 && code <= 0xd7a3) {
    const initial = INITIALS[Math.floor((code - 0xac00) / 588)];
    return PLAIN[initial] ?? initial;
  }
  return /[a-z]/i.test(name[0] ?? '') ? name[0].toUpperCase() : '#';
}

function groupByInitial(members: Member[]): [string, Member[]][] {
  const groups = new Map<string, Member[]>();
  for (const member of members) {
    const key = initialOf(member.name);
    groups.set(key, [...(groups.get(key) ?? []), member]);
  }
  return [...groups];
}

export default function MembersPage() {
  const semester = useSemester();
  // 가입 신청은 회장·부회장과 관리자 계정만 본다. 운영진에게는 알림 버튼을 보여주지 않는다.
  const { isManager } = useSession();
  const [members, setMembers] = useState<Member[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [pending, setPending] = useState(0);
  const [selected, setSelected] = useState<Member | null>(null);
  const [editing, setEditing] = useState<Member | 'new' | null>(null);
  const { show, toast } = useToast();

  const reload = useCallback(async () => {
    setLoadError('');
    try {
      setMembers(await memberStore.list(semester));
    } catch (error) {
      setLoadError(describeError(error));
    }
  }, [semester]);

  useEffect(() => {
    setMembers(null);
    void reload();
  }, [reload]);

  // 처리할 가입 신청 수. 못 불러와도 명부는 그대로 쓴다.
  useEffect(() => {
    let stale = false;
    const check = () => {
      if (!isManager) return;
      joinStore.listApplications(semester)
        .then((rows) => { if (!stale) setPending(rows.length); })
        .catch(() => {});
    };
    check();
    window.addEventListener(JOIN_CHANGED, check);
    return () => { stale = true; window.removeEventListener(JOIN_CHANGED, check); };
  }, [semester, isManager]);

  function closeSearch() {
    setSearchOpen(false);
    setQuery('');
  }

  const searching = query.trim() !== '';
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!members || !q) return members ?? [];
    return members.filter((m) => [m.name, m.studentId, m.department].some((v) => v.toLowerCase().includes(q)));
  }, [members, query]);

  return (
    <>
      <PageHeader title="부원 명부">
        {searchOpen ? (
          <div className="header-row">
            <div className="search">
              <SearchIcon />
              <input
                type="search"
                enterKeyHint="search"
                placeholder="이름, 학번, 학과"
                aria-label="부원 검색"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Escape') closeSearch(); }}
              />
              {searching && (
                <button type="button" className="icon-button" onClick={() => setQuery('')} aria-label="검색어 지우기"><CloseIcon /></button>
              )}
            </div>
            <button type="button" className="button quiet" onClick={closeSearch}>닫기</button>
          </div>
        ) : (
          <div className="header-row">
            <p className="roster-label">{members && <>전체<strong>{members.length}명</strong></>}</p>
            {isManager && <Link to="/members/applications" className="icon-button bell" aria-label={pending ? `가입 신청 ${pending}건` : '가입 신청'}>
              <BellIcon />
              {pending > 0 && <span className="badge alert" aria-hidden="true">{pending}</span>}
            </Link>}
          </div>
        )}
      </PageHeader>

      <main className="content">
        {loadError ? (
          <div className="empty" role="alert">
            <strong>명부를 불러오지 못했습니다</strong>
            <p>{loadError}</p>
            <button type="button" className="button small" onClick={() => void reload()}>다시 시도</button>
          </div>
        ) : members === null ? (
          <ul className="list skeleton" aria-label="불러오는 중">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <li key={i}>
                <div className="row">
                  <span className="bone circle" />
                  <span className="row-text"><span className="bone line" /><span className="bone line short" /></span>
                </div>
              </li>
            ))}
          </ul>
        ) : members.length === 0 ? (
          <div className="empty">
            <UsersIcon />
            <strong>{semesterLabel(semester)} 명부가 비어 있습니다</strong>
            <button type="button" className="button small" onClick={() => setEditing('new')}>부원 추가</button>
          </div>
        ) : visible.length === 0 ? (
          <div className="empty">
            <SearchIcon />
            <strong>검색 결과가 없습니다</strong>
          </div>
        ) : searching ? (
          <>
            <p className="result-count" role="status">검색 결과 <strong>{visible.length}명</strong></p>
            <MemberList members={visible} onSelect={setSelected} />
          </>
        ) : (
          groupByInitial(visible).map(([initial, group]) => (
            <section key={initial} aria-label={initial}>
              <h2 className="section-label">{initial}</h2>
              <MemberList members={group} onSelect={setSelected} />
            </section>
          ))
        )}
      </main>

      {/* 매일 쓰는 검색은 엄지가 닿는 오른쪽 아래에, 드물게 쓰는 추가는 그 위에 작게 둔다. */}
      {!searchOpen && (
        <div className="fab-stack">
          <button type="button" className="fab small" onClick={() => setEditing('new')} aria-label="부원 추가"><PlusIcon /></button>
          <button type="button" className="fab" onClick={() => setSearchOpen(true)} aria-label="부원 검색"><SearchIcon /></button>
        </div>
      )}      {toast}

      {selected && (
        <MemberDetail
          member={selected}
          onClose={() => setSelected(null)}
          onEdit={() => { setEditing(selected); setSelected(null); }}
          onCopied={() => show('학번을 복사했습니다')}
          onRemoved={() => { show(`${selected.name} 님을 삭제했습니다`); setSelected(null); void reload(); }}
        />
      )}
      {editing && (
        <MemberForm
          member={editing === 'new' ? null : editing}
          semester={semester}
          onClose={() => setEditing(null)}
          onSaved={(saved) => { show(editing === 'new' ? `${saved.name} 님을 추가했습니다` : '수정했습니다'); setEditing(null); void reload(); }}
        />
      )}
    </>
  );
}

function MemberList({ members, onSelect }: { members: Member[]; onSelect: (member: Member) => void }) {
  return (
    <ul className="list">
      {members.map((m) => (
        <li key={m.id}>
          <button type="button" className="row" onClick={() => onSelect(m)}>
            <span className="avatar" aria-hidden="true">{m.name.slice(0, 1)}</span>
            <span className="row-text">
              <strong>{m.name}</strong>
              <small>{m.studentId}{m.department && ` · ${m.department}`}</small>
            </span>
            {m.note && <span className="badge">{m.note.length > 6 ? '메모' : m.note}</span>}
            <ChevronIcon />
          </button>
        </li>
      ))}
    </ul>
  );
}

interface DetailProps {
  member: Member;
  onClose: () => void;
  onEdit: () => void;
  onCopied: () => void;
  onRemoved: () => void;
}

function MemberDetail({ member, onClose, onEdit, onCopied, onRemoved }: DetailProps) {
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState('');

  async function remove() {
    setError('');
    try {
      await memberStore.remove(member);
      onRemoved();
    } catch (err) {
      setError(describeError(err));
    }
  }

  async function copyStudentId() {
    try {
      await navigator.clipboard.writeText(member.studentId);
      onCopied();
    } catch {
      // 복사 권한이 없는 환경에서는 조용히 넘어간다. 학번은 화면에 보인다.
    }
  }

  return (
    <Sheet title="부원 정보" onClose={onClose}>
      <div className="profile">
        <span className="avatar large" aria-hidden="true">{member.name.slice(0, 1)}</span>
        <div>
          <strong>{member.name}</strong>
          <small>{semesterLabel(member.semester)}{member.department && ` · ${member.department}`}</small>
        </div>
      </div>

      <div className="quick">
        {member.phone && <a href={`tel:${member.phone}`}><PhoneIcon />전화</a>}
        {member.phone && <a href={`sms:${member.phone}`}><MessageIcon />문자</a>}
        <button type="button" onClick={copyStudentId}><CopyIcon />학번 복사</button>
      </div>

      <dl className="detail">
        <div><dt>학번</dt><dd>{member.studentId}</dd></div>
        <div><dt>학과</dt><dd>{[member.college, member.department].filter(Boolean).join(' · ') || '-'}</dd></div>
        <div><dt>학년</dt><dd>{member.grade || '-'}</dd></div>
        <div><dt>성별</dt><dd>{member.gender || '-'}</dd></div>
        <div><dt>연락처</dt><dd>{member.phone ? formatPhone(member.phone) : '-'}</dd></div>
        <div><dt>메모</dt><dd className="note">{member.note || '-'}</dd></div>
      </dl>

      {confirming ? (
        <div className="confirm">
          <p>{member.name} 님을 명부에서 삭제할까요?<br /><small>{semesterLabel(member.semester)} 명부에서만 삭제되며 되돌릴 수 없습니다.</small></p>
          {error && <p className="error" role="alert">{error}</p>}
          <div className="actions">
            <button type="button" className="button" onClick={() => setConfirming(false)}>취소</button>
            <button type="button" className="button danger" onClick={remove}>삭제</button>
          </div>
        </div>
      ) : (
        <div className="actions">
          <button type="button" className="button danger-text narrow" onClick={() => setConfirming(true)}>삭제</button>
          <button type="button" className="button primary" onClick={onEdit}>수정</button>
        </div>
      )}
    </Sheet>
  );
}

interface FormProps {
  member: Member | null;
  semester: string;
  onClose: () => void;
  onSaved: (member: Member) => void;
}

function MemberForm({ member, semester, onClose, onSaved }: FormProps) {
  const [form, setForm] = useState({
    name: member?.name ?? '',
    studentId: member?.studentId ?? '',
    college: member?.college ?? '',
    department: member?.department ?? '',
    grade: member?.grade ?? '',
    gender: member?.gender ?? '',
    phone: member?.phone ?? '',
    note: member?.note ?? '',
  });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const digits = (key: 'studentId' | 'phone') => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value.replace(/\D/g, '') }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      onSaved(await memberStore.save({ id: member?.id, semester: member?.semester ?? semester, ...form }));
    } catch (err) {
      setError(describeError(err));
      setSaving(false);
    }
  }

  return (
    <Sheet title={member ? '부원 수정' : '부원 추가'} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <label className="field">
          <span>이름 <em aria-hidden="true">*</em></span>
          <input value={form.name} onChange={set('name')} autoComplete="off" enterKeyHint="next" required maxLength={30} />
        </label>
        <label className="field">
          <span>학번 <em aria-hidden="true">*</em></span>
          <input value={form.studentId} onChange={digits('studentId')} inputMode="numeric" autoComplete="off" enterKeyHint="next" required maxLength={10} placeholder="2026012345" />
          <small>숫자 8~10자리. 같은 학기에 겹칠 수 없습니다.</small>
        </label>
        <DepartmentPicker college={form.college} department={form.department} onChange={(value) => setForm((f) => ({ ...f, ...value }))} />
        <SelectField label="학년" value={form.grade} options={[{ value: '', label: '미입력' }, ...GRADES.map((grade) => ({ value: grade, label: grade }))]} onChange={(grade) => setForm((f) => ({ ...f, grade }))} />
        <fieldset className="choice">
          <legend>성별</legend>
          <div className="segmented">
            {['', ...GENDERS].map((value) => (
              <label key={value || 'none'}>
                <input type="radio" name="gender" checked={form.gender === value} onChange={() => setForm((f) => ({ ...f, gender: value }))} />
                <span>{value || '미입력'}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <label className="field">
          <span>연락처</span>
          <input value={form.phone} onChange={digits('phone')} type="tel" inputMode="numeric" autoComplete="off" enterKeyHint="next" maxLength={11} placeholder="01012345678" />
        </label>
        <label className="field">
          <span>메모</span>
          <textarea value={form.note} onChange={set('note')} rows={3} maxLength={500} placeholder="부서, 참고 사항 등" />
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="actions">
          <button type="submit" className="button primary" disabled={saving}>
            {saving ? '저장 중' : member ? '저장' : `${semesterLabel(semester)} 명부에 추가`}
          </button>
        </div>
      </form>
    </Sheet>
  );
}
