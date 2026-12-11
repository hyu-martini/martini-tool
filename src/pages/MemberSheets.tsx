// 명부 화면(MembersPage.tsx)에서 여는 창: 부원 정보와 부원 추가·수정.
import { useState, type FormEvent } from 'react';
import DepartmentPicker from '../components/DepartmentPicker';
import SelectField from '../components/SelectField';
import Sheet from '../components/Sheet';
import { CopyIcon, MessageIcon, PhoneIcon } from '../components/icons';
import { GENDERS, GRADES } from '../data/colleges';
import { describeError } from '../data/firebase';
import { formatPhone, memberStore, semesterLabel, type Member } from '../data/members';

interface DetailProps {
  member: Member;
  onClose: () => void;
  onEdit: () => void;
  onCopied: () => void;
  onRemoved: () => void;
}

export function MemberDetail({ member, onClose, onEdit, onCopied, onRemoved }: DetailProps) {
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

export function MemberForm({ member, semester, onClose, onSaved }: FormProps) {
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
