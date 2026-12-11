// 재고의 남은 양을 보여주는 병 그림과, 분류마다 다른 내용물 색.
import { useId } from 'react';
import {
  type StockCategory,
} from '../data/equipment';

// 분류별 액체 색. 병 그림에만 쓴다.
export const LIQUID: Record<StockCategory, string> = {
  증류주: '#a9cfe4', 리큐르: '#e8a15b', 베르무트: '#b9c56b', '음료·주스': '#f0d264', '시럽·믹스': '#d9a2c4', '기타 재료': '#b9b3a8',
};

// 병 그림. level은 0~1로, 몸통 바닥(y 134)부터 어깨(y 48)까지 액체를 채운다.
export function Bottle({ level, color, ticks = false }: { level: number; color: string; ticks?: boolean }) {
  const id = useId();
  const shape = 'M24 4h12v30c0 6 12 10 12 22v70a8 8 0 0 1-8 8H20a8 8 0 0 1-8-8V56c0-12 12-16 12-22Z';
  return (
    <svg className="bottle" viewBox="0 0 60 140" aria-hidden="true">
      <clipPath id={id}><path d={shape} /></clipPath>
      <path d={shape} className="bottle-glass" />
      <rect x="0" y={134 - Math.max(0, Math.min(1, level)) * 86} width="60" height="140" fill={color} clipPath={`url(#${id})`} className="bottle-liquid" />
      <path d="M18 62v54" className="bottle-shine" />
      {/* 큰 병에는 25·50·75% 눈금을 그어 높이를 맞추기 쉽게 한다. */}
      {ticks && [0.25, 0.5, 0.75].map((mark) => <path key={mark} d={`M39 ${134 - mark * 86}h7`} className="bottle-tick" />)}
      <path d={shape} className="bottle-outline" />
      <rect x="22" y="1" width="16" height="6" rx="2" className="bottle-cap" />
    </svg>
  );
}
