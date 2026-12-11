import { useState, type FormEvent } from 'react';
import AccountPicker from './AccountPicker';
import Sheet from './Sheet';
import { describeError } from '../data/firebase';
import { EVENT_TYPES, eventStore, TYPE_LABEL, type ClubEvent, type EventType, type StoredStatus } from '../data/events';
import { semesterLabel } from '../data/members';

interface Props {
  event: ClubEvent | null; // null이면 새 행사
  semester: string;
  onClose: () => void;
  onSaved: (event: ClubEvent) => void;
  onRemoved?: () => void;
}

const HOUR = 3600000;
const STATUS_CHOICES: [StoredStatus, string, string][] = [
  ['draft', '초안', '운영진만 볼 수 있고 신청 링크가 열리지 않습니다.'],
  ['open', '공개', '신청 시작부터 마감까지 링크로 신청을 받습니다.'],
  ['cancelled', '취소', '링크를 열면 취소된 행사로 안내합니다. 신청 기록은 남습니다.'],
];

// <input type="datetime-local">이 쓰는 형식(기기 시간대의 "2026-12-18T19:00")과 밀리초를 오간다.
function toInput(at: number): string {
  const d = new Date(at);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
const fromInput = (value: string) => (value ? new Date(value).getTime() : NaN);

// 새 행사의 기본값: 일주일 뒤 저녁 7시부터 2시간, 신청은 지금부터 행사 전날까지.
function defaults() {
  const startsAt = new Date(Date.now() + 7 * 24 * HOUR).setHours(19, 0, 0, 0);
  return { startsAt, endsAt: startsAt + 2 * HOUR, opensAt: new Date().setSeconds(0, 0), closesAt: startsAt - 24 * HOUR };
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
      capacity: String(event?.capacity ?? 20),
      fee: event?.fee ?? '',
      account: event?.account ?? '',
      status: event?.status ?? ('draft' as StoredStatus),
    };
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState(false);
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }));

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
        capacity: Number(form.capacity),
        fee: form.fee,
        account: form.account,
        status: form.status,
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
        <label className="field">
          <span>유형</span>
          <select value={form.type} onChange={set('type')}>
            {EVENT_TYPES.map((type) => <option key={type} value={type}>{TYPE_LABEL[type]}</option>)}
          </select>
        </label>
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
          <small>종료 시간이 지나면 진행 완료로 바뀝니다.</small>
        </label>
        <label className="field">
          <span>신청 시작 <em aria-hidden="true">*</em></span>
          <input type="datetime-local" value={form.opensAt} onChange={set('opensAt')} required />
        </label>
        <label className="field">
          <span>신청 마감 <em aria-hidden="true">*</em></span>
          <input type="datetime-local" value={form.closesAt} onChange={set('closesAt')} required />
          <small>행사 시작보다 늦을 수 없습니다.</small>
        </label>
        <label className="field">
          <span>정원 <em aria-hidden="true">*</em></span>
          <input value={form.capacity} onChange={(e) => setForm((f) => ({ ...f, capacity: e.target.value.replace(/\D/g, '') }))} inputMode="numeric" autoComplete="off" required maxLength={3} />
          <small>정원을 넘은 신청은 신청 순서대로 대기가 됩니다.</small>
        </label>
        <label className="field">
          <span>참가비</span>
          <input value={form.fee} onChange={set('fee')} autoComplete="off" maxLength={40} placeholder="5,000원" />
          <small>비워 두면 무료 행사로 안내하고 입금 확인을 묻지 않습니다.</small>
        </label>
        {/* 더보기의 계좌 설정에 등록한 계좌 중에서 고른다. 새 행사는 기본 계좌를 먼저 골라 둔다. */}
        <AccountPicker value={form.account} onChange={(account) => setForm((f) => ({ ...f, account }))} preselectDefault={!event} />
        <label className="field">
          <span>안내</span>
          <textarea value={form.description} onChange={set('description')} rows={4} maxLength={2000} placeholder="내용, 준비물, 취소 방법 등" />
        </label>

        <fieldset className="choice">
          <legend>상태</legend>
          <div className="segmented">
            {STATUS_CHOICES.filter(([value]) => value !== 'cancelled' || event).map(([value, label]) => (
              <label key={value}>
                <input type="radio" name="status" checked={form.status === value} onChange={() => setForm((f) => ({ ...f, status: value }))} />
                <span>{label}</span>
              </label>
            ))}
          </div>
          <small>{STATUS_CHOICES.find(([value]) => value === form.status)?.[2]}</small>
        </fieldset>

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
