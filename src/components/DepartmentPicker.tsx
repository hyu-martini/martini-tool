import SelectField from './SelectField';
import { COLLEGES, departmentsOf } from '../data/colleges';

interface Props {
  college: string;
  department: string;
  onChange: (value: { college: string; department: string }) => void;
  required?: boolean;
}

// 단과대학을 고르면 그 대학의 학과(부)만 고를 수 있다. 목록(colleges.ts)에 있는 것만 고른다.
export default function DepartmentPicker({ college, department, onChange, required = false }: Props) {
  const departments = departmentsOf(college);
  // 예전 자료처럼 목록에 없는 단과대학·학과가 이미 저장돼 있으면, 그 값은 지워지지 않게 선택지로 보여준다.
  const knownCollege = college === '' || COLLEGES.some((c) => c.name === college);
  const knownDepartment = department === '' || departments.includes(department);

  const collegeOptions = [
    ...COLLEGES.map((c) => ({ value: c.name, label: c.name })),
    ...(knownCollege ? [] : [{ value: college, label: college }]),
  ];
  const departmentOptions = [
    ...departments.map((name) => ({ value: name, label: name })),
    ...(knownDepartment ? [] : [{ value: department, label: department }]),
  ];

  function selectCollege(next: string) {
    if (next === college) return;
    const only = departmentsOf(next);
    // 학과가 하나뿐인 대학은 바로 채운다.
    onChange({ college: next, department: only.length === 1 ? only[0] : '' });
  }

  return (
    <>
      <SelectField label="단과대학" value={college} options={collegeOptions} onChange={selectCollege} required={required} />
      <SelectField
        label="학과/학부"
        value={department}
        options={departmentOptions}
        onChange={(next) => onChange({ college, department: next })}
        placeholder={college || department ? '선택' : '단과대학을 먼저 선택'}
        required={required}
        disabled={departmentOptions.length === 0}
      />
    </>
  );
}
