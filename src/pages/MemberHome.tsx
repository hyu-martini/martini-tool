import { useState } from 'react';
import type { MemberSession } from '../auth/memberSession';
import { semesterLabel } from '../data/members';

interface Props {
  member: MemberSession;
  onLogout: () => Promise<void>;
}

// 부원이 이름과 학번으로 들어오면 보는 첫 화면.
// 부원용 기능은 아직 정하지 않아서, 누구로 들어왔는지와 로그아웃만 있다.
export default function MemberHome({ member, onLogout }: Props) {
  const [busy, setBusy] = useState(false);

  return (
    <div className="app">
      <main className="gate">
        <img className="gate-logo" src="/logo.png" alt="" width="48" height="48" />
        <h1>{member.name} 님</h1>
        <dl className="detail on-bg">
          <div><dt>학번</dt><dd>{member.studentId}</dd></div>
          <div><dt>학기</dt><dd>{semesterLabel(member.semester)}</dd></div>
        </dl>
        <p>부원용 기능을 준비하고 있습니다.</p>
        <div className="actions">
          <button type="button" className="button" disabled={busy} onClick={() => { setBusy(true); void onLogout(); }}>로그아웃</button>
        </div>
      </main>
    </div>
  );
}
