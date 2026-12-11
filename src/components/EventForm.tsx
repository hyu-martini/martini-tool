import { useState, type FormEvent } from 'react';
import AccountPicker from './AccountPicker';
import FeeInput from './FeeInput';
import SelectField from './SelectField';
import Sheet from './Sheet';
import { describeError } from '../data/firebase';
import { EVENT_TYPES, eventStore, TYPE_LABEL, type ClubEvent, type EventType } from '../data/events';
import { semesterLabel } from '../data/members';

interface Props {
  event: ClubEvent | null; // null이면 새 행사
  semester: string;
  onClose: () => void;
  onSaved: (event: ClubEvent) => void;
  onRemoved?: () => void;
}

const HOUR = 3600000;

// <input type="datetime-local">이 쓰는 형식(기기 시간대의 "2026-12-18T19:00")과 밀리초를 오간다.
function toInput(at: number): string {
  const d = new Date(at);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
const fromInput = (value: string) => (value ? new Date(value).getTime() : NaN);

// 새 행사의 기본값: 일주일 뒤 저녁 7시부터 2시간, 신청과 취소는 지금부터 행사 전날까지.
function defaults() {
  const startsAt = new Date(Date.now() + 7 * 24 * HOUR).setHours(19, 0, 0, 0);
  return { startsAt, endsAt: startsAt + 2 * HOUR, opensAt: new Date().setSeconds(0, 0), closesAt: startsAt - 24 * HOUR, cancelUntil: startsAt - 24 * HOUR };
}

export default function EventForm({ event, semester, onClose, onSaved, onRemoved }: Props) {
  const [form, setForm] = useState(() => {
    const times = event ?? defaults();
    return {
      title: event?.title ?? '',
      type: event?.type ?? ('class' as EventType),
      location: event?.location ?? '',
      description: event?.description ?? '',
      startsAt: toInput(times.startsAt),
      endsAt: toInput(times.endsAt),
      opensAt: toInput(times.opensAt),
      closesAt: toInput(times.closesAt),
      cancelUntil: toInput(times.cancelUntil),
      capacity: String(event?.capacity ?? 20),
      fee: event?.fee ?? '',
      account: event?.account ?? '',
      hidden: event?.hidden ?? false,
    };
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState(false);
  const set = (key: Exclude<keyof typeof form, 'hidden'>) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      onSaved(await eventStore.save({
        id: event?.id,
        semester: event?.semester ?? semester,
        title: form.title,
        type: form.type,
        location: form.location,
        description: form.description,
        startsAt: fromInput(form.startsAt),
        endsAt: fromInput(form.endsAt),
        opensAt: fromInput(form.opensAt),
        closesAt: fromInput(form.closesAt),
        cancelUntil: fromInput(form.cancelUntil),
        capacity: Number(form.capacity),
        fee: form.fee,
        account: form.account,
        hidden: form.hidden,
        // 상태를 고르는 칸은 없다. 만들면 바로 공개되고, 예전에 초안으로 둔 행사도 저장하면 공개된다.
        // 이미 취소된 행사만 취소 상태를 유지한다.
        status: event?.status === 'cancelled' ? 'cancelled' : 'open',
      }));
    } catch (err) {
      setError(describeError(err));
      setBusy(false);
    }
  }

  async function remove() {
    if (!event) return;
    setBusy(true);
    setError('');
    try {
      await eventStore.remove(event);
      onRemoved?.();
    } catch (err) {
      setError(describeError(err));
      setBusy(false);
    }
  }

  return (
    <Sheet title={event ? '행사 수정' : '행사 만들기'} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <label className="field">
          <span>행사 이름 <em aria-hidden="true">*</em></span>
          <input value={form.title} onChange={set('title')} autoComplete="off" enterKeyHint="next" required maxLength={80} />
        </label>
        <SelectField label="유형" value={form.type} options={EVENT_TYPES.map((type) => ({ value: type, label: TYPE_LABEL[type] }))} onChange={(type) => setForm((f) => ({ ...f, type: type as EventType }))} />
        <label className="field">
          <span>장소</span>
          <input value={form.location} onChange={set('location')} autoComplete="off" enterKeyHint="next" maxLength={100} />
        </label>
        <label className="field">
          <span>행사 시작 <em aria-hidden="true">*</em></span>
          <input type="datetime-local" value={form.startsAt} onChange={set('startsAt')} required />
        </label>
        <label className="field">
          <span>행사 종료 <em aria-hidden="true">*</em></span>
          <input type="datetime-local" value={form.endsAt} onChange={set('endsAt')} required />
        </label>
        <label className="field">
          <span>신청 시작 <em aria-hidden="true">*</em></span>
          <input type="datetime-local" value={form.opensAt} onChange={set('opensAt')} required />
        </label>
        <label className="field">
          <span>신청 마감 <em aria-hidden="true">*</em></span>
          <input type="datetime-local" value={form.closesAt} onChange={set('closesAt')} required />
        </label>
        <label className="field">
          <span>취소 마감 <em aria-hidden="true">*</em></span>
          <input type="datetime-local" value={form.cancelUntil} onChange={set('cancelUntil')} required />
          <small>신청 화면에 이 시각까지 취소할 수 있다고 안내합니다.</small>
        </label>
        <label className="field">
          <span>정원 <em aria-hidden="true">*</em></span>
          <input value={form.capacity} onChange={(e) => setForm((f) => ({ ...f, capacity: e.target.value.replace(/\D/g, '') }))} inputMode="numeric" autoComplete="off" required maxLength={3} />
        </label>
        <label className="field">
          <span>참가비</span>
          <FeeInput value={form.fee} onChange={(fee) => setForm((f) => ({ ...f, fee }))} placeholder="5,000" />
        </label>
        {/* 더보기의 계좌 설정에 등록한 계좌 중에서 고른다. 새 행사는 기본 계좌를 먼저 골라 둔다. */}
        <AccountPicker value={form.account} onChange={(account) => setForm((f) => ({ ...f, account }))} preselectDefault={!event} />
        <label className="field">
          <span>안내</span>
          <textarea value={form.description} onChange={set('description')} rows={4} maxLength={2000} placeholder="내용, 준비물, 취소 방법 등" />
        </label>

        <div className="switch-row">
          <div className="row-text">
            <strong>부원 행사 목록에서 숨기기</strong>
            <small>{form.hidden ? '링크를 받은 부원과 이미 신청한 부원만 볼 수 있습니다' : '부원 화면의 행사 목록에 보입니다'}</small>
          </div>
          <button type="button" role="switch" aria-checked={form.hidden} aria-label="부원 행사 목록에서 숨기기" className="switch" onClick={() => setForm((f) => ({ ...f, hidden: !f.hidden }))}><span /></button>
        </div>

        {event && onRemoved && (removing ? (
          <div className="confirm">
            <p>{event.title} 행사를 삭제할까요?<br /><small>신청 기록도 함께 지워지며 되돌릴 수 없습니다.</small></p>
            <div className="actions">
              <button type="button" className="button" onClick={() => setRemoving(false)}>취소</button>
              <button type="button" className="button danger" onClick={remove} disabled={busy}>행사 삭제</button>
            </div>
          </div>
        ) : (
          <button type="button" className="button danger-text" onClick={() => setRemoving(true)} disabled={busy}>행사 삭제</button>
        ))}

        {error && <p className="error" role="alert">{error}</p>}
        <div className="actions">
          <button type="submit" className="button primary" disabled={busy}>
            {busy ? '저장 중' : event ? '저장' : `${semesterLabel(semester)} 행사로 만들기`}
          </button>
        </div>
      </form>
    </Sheet>
  );
}
