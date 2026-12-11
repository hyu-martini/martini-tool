import { useState } from 'react';
import SelectField from './SelectField';
import { COLLEGES, departmentsOf, OTHER_COLLEGE } from '../data/colleges';

interface Props {
  college: string;
  department: string;
  onChange: (value: { college: string; department: string }) => void;
  required?: boolean;
}

const CUSTOM = '__custom__';

// 단과대학을 고르면 그 대학의 학과(부)만 고를 수 있다.
// 목록에 없는 학과(학제 개편 전 소속 등)는 "직접 입력"으로 적는다.
export default function DepartmentPicker({ college, department, onChange, required = false }: Props) {
  const departments = departmentsOf(college);
  const listed = departments.includes(department);
  // 이미 저장된 값이 목록에 없으면 직접 입력으로 본다.
  const [custom, setCustom] = useState(false);
  const typing = college === OTHER_COLLEGE || custom || (department !== '' && !listed);
  // 예전 자료처럼 목록에 없는 단과대학이 들어 있으면 그 값도 고를 수 있게 둔다.
  const knownCollege = college === '' || college === OTHER_COLLEGE || COLLEGES.some((c) => c.name === college);

  const collegeOptions = [
    ...COLLEGES.map((c) => ({ value: c.name, label: c.name })),
    ...(knownCollege ? [] : [{ value: college, label: college }]),
    { value: OTHER_COLLEGE, label: '기타 (목록에 없음)' },
  ];
  const departmentOptions = [...departments.map((name) => ({ value: name, label: name })), { value: CUSTOM, label: '직접 입력' }];

  function selectCollege(next: string) {
    if (next === college) return;
    setCustom(false);
    const only = departmentsOf(next);
    // 학과가 하나뿐인 대학은 바로 채운다.
    onChange({ college: next, department: only.length === 1 ? only[0] : '' });
  }

  function selectDepartment(next: string) {
    setCustom(next === CUSTOM);
    onChange({ college, department: next === CUSTOM ? (listed ? '' : department) : next });
  }

  const input = typing && (
    <input value={department} onChange={(e) => onChange({ college, department: e.target.value })} required={required} maxLength={40} placeholder="학과/학부 이름" aria-label="학과/학부 직접 입력" autoComplete="off" />
  );

  return (
    <>
      <SelectField label="단과대학" value={college} options={collegeOptions} onChange={selectCollege} required={required} />
      {college === OTHER_COLLEGE ? (
        <label className="field">
          <span>학과/학부{required && <em aria-hidden="true"> *</em>}</span>
          {input}
        </label>
      ) : (
        <SelectField
          label="학과/학부"
          value={typing ? CUSTOM : department}
          options={departmentOptions}
          onChange={selectDepartment}
          placeholder={college ? '선택' : '단과대학을 먼저 선택'}
          required={required}
          disabled={!college}
        >
          {input}
        </SelectField>
      )}
    </>
  );
}
