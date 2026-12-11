import LoadError from '../components/LoadError';
import { useCallback, useEffect, useMemo, useState } from 'react';
import PageHeader from '../components/PageHeader';
import StaffBell from '../components/StaffBell';
import { useToast } from '../components/Toast';
import { ChevronIcon, CloseIcon, PlusIcon, SearchIcon, UsersIcon } from '../components/icons';
import { describeError } from '../data/firebase';
import { memberStore, semesterLabel, type Member } from '../data/members';
import { useSemester } from '../data/semester';
import Skeleton from '../components/Skeleton';
import { useCached } from '../data/screenCache';
import PullToRefresh from '../components/PullToRefresh';
import { MemberDetail, MemberForm } from './MemberSheets';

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
  const [members, setMembers] = useCached<Member[]>(`members:${semester}`);
  const [loadError, setLoadError] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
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

  // 학기가 바뀌면 그 학기의 기억해 둔 목록(없으면 자리 표시)이 먼저 보이고, 새로 받은 내용으로 바뀐다.
  useEffect(() => {
    void reload();
  }, [reload]);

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
      <PageHeader title="부원 명부" brandAction={<StaffBell />}>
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
          </div>
        )}
      </PageHeader>

      <PullToRefresh onRefresh={reload} />
      <main className="content">
        {loadError ? (
          <LoadError title="명부를 불러오지 못했습니다" message={loadError} onRetry={() => void reload()} />
        ) : members === null ? (
          <Skeleton count={6} />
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
