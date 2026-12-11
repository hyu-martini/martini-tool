import { toggleTheme, useTheme } from '../data/theme';
import { MoonIcon, SunIcon } from './icons';

// 밝은·어두운 테마를 바꾸는 아이콘 버튼. 지금 테마의 반대쪽 그림을 보여준다. 더보기와 내 정보가 함께 쓴다.
export default function ThemeToggle() {
  const theme = useTheme();
  return (
    <button type="button" className="icon-button" onClick={toggleTheme} aria-label={theme === 'dark' ? '밝은 테마로 바꾸기' : '어두운 테마로 바꾸기'}>
      {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
    </button>
  );
}
