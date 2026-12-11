// 숫자를 하나씩 올리고 내리는 칸 (실습 인원, 시연 잔 수).

interface CounterProps {
  label: string;
  value: number;
  unit: string;
  max: number;
  onChange: (value: number) => void;
  onReset?: () => void;
}

// 숫자를 한 칸씩 올리고 내리는 줄.
export function Counter({ label, value, unit, max, onChange, onReset }: CounterProps) {
  return (
    <div className="counter">
      <span className="row-text">
        <strong>{label}</strong>
        {onReset && <small><button type="button" className="text-link" onClick={onReset}>등록 인원으로</button></small>}
      </span>
      <div className="stepper">
        <button type="button" onClick={() => onChange(Math.max(0, value - 1))} disabled={value <= 0} aria-label={`${label} 줄이기`}>−</button>
        <output aria-live="polite">{value}{unit}</output>
        <button type="button" onClick={() => onChange(Math.min(max, value + 1))} disabled={value >= max} aria-label={`${label} 늘리기`}>+</button>
      </div>
    </div>
  );
}
