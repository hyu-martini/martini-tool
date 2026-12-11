import { useId, useState, type ReactNode } from 'react';
import Sheet from './Sheet';
import { CheckIcon, ChevronIcon } from './icons';

export interface SelectOption {
  value: string;
  label: string;
}

interface Props {
  label: string;
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  // 고른 값이 없을 때 보여줄 글자
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  // 버튼 아래에 붙이는 요소 (예: 직접 입력칸)
  children?: ReactNode;
}

// 목록에서 하나를 고르는 입력. 누르면 아래에서 시트가 올라와 큰 줄로 고른다.
// 기기마다 모양이 다른 기본 드롭다운 대신, 학기 선택과 같은 방식으로 맞췄다.
export default function SelectField({ label, value, options, onChange, placeholder = '선택', required = false, disabled = false, children }: Props) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const current = options.find((option) => option.value === value);

  return (
    <div className="field">
      <span id={`${id}-label`}>{label}{required && <em aria-hidden="true"> *</em>}</span>
      <button
        type="button"
        id={`${id}-button`}
        className={`select-button ${current ? '' : 'unset'}`}
        aria-haspopup="dialog"
        aria-labelledby={`${id}-label ${id}-button`}
        aria-required={required}
        onClick={() => setOpen(true)}
        disabled={disabled}
      >
        <span>{current?.label ?? placeholder}</span>
        <ChevronIcon />
      </button>
      {children}

      {open && (
        <Sheet title={label} onClose={() => setOpen(false)}>
          <ul className="options compact" role="radiogroup" aria-label={label}>
            {options.map((option) => {
              const selected = option.value === value;
              return (
                <li key={option.value}>
                  <button type="button" role="radio" aria-checked={selected} className={`option ${selected ? 'on' : ''}`} onClick={() => { onChange(option.value); setOpen(false); }}>
                    <span className="row-text"><strong>{option.label}</strong></span>
                    <span className="option-mark" aria-hidden="true">{selected && <CheckIcon />}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </Sheet>
      )}
    </div>
  );
}
