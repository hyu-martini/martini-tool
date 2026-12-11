import type { ReactNode } from 'react';

// className을 주면 그 종류의 아이콘만 스타일로 골라낼 수 있다 (예: 화살표).
function Icon({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <svg className={`icon ${className}`.trim()} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  );
}

export const HomeIcon = () => (
  <Icon><path d="M4 10.5 12 4l8 6.5V20h-5.5v-5.5h-5V20H4v-9.5Z" /></Icon>
);
export const UserIcon = () => (
  <Icon><circle cx="12" cy="8" r="3.8" /><path d="M4.5 20.5a7.5 7.5 0 0 1 15 0" /></Icon>
);
export const TagIcon = () => (
  <Icon><path d="M4 4h7.5l8.5 8.5-7.5 7.5L4 11.5V4Z" /><circle cx="8.5" cy="8.5" r="1.3" /></Icon>
);
export const UsersIcon = () => (
  <Icon><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0" /><path d="M16 4.8a3.5 3.5 0 0 1 0 6.4M18.5 14.6a6.5 6.5 0 0 1 3 5.4" /></Icon>
);
export const CalendarIcon = () => (
  <Icon><rect x="3.5" y="5" width="17" height="15.5" rx="2.5" /><path d="M3.5 10h17M8 3v4M16 3v4" /></Icon>
);
export const BoxIcon = () => (
  <Icon><path d="M12 3 3.5 7.5v9L12 21l8.5-4.5v-9L12 3Z" /><path d="M3.5 7.5 12 12l8.5-4.5M12 12v9" /></Icon>
);
export const MenuIcon = () => (
  <Icon><path d="M4 7h16M4 12h16M4 17h16" /></Icon>
);
export const SearchIcon = () => (
  <Icon><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" /></Icon>
);
export const PlusIcon = () => (
  <Icon><path d="M12 5v14M5 12h14" /></Icon>
);
export const CloseIcon = () => (
  <Icon><path d="M6 6l12 12M18 6 6 18" /></Icon>
);
export const ChevronIcon = () => (
  <Icon className="chevron"><path d="m9 6 6 6-6 6" /></Icon>
);
export const BellIcon = () => (
  <Icon><path d="M6 9.5a6 6 0 0 1 12 0c0 5 2 6.5 2 6.5H4s2-1.500 2-6.500Z" /><path d="M10 19.500a2.200 2.200 0 0 0 4 0" /></Icon>
);
export const BackIcon = () => (
  <Icon><path d="m15 6-6 6 6 6" /></Icon>
);
export const CheckIcon = () => (
  <Icon><path d="m5 12.5 4.5 4.5L19 7.5" /></Icon>
);
export const MessageIcon = () => (
  <Icon><path d="M4 5.5h16v11H9.5L5 20v-3.5H4v-11Z" /></Icon>
);
export const CopyIcon = () => (
  <Icon><rect x="8.5" y="8.5" width="11" height="11" rx="2" /><path d="M15.5 8.5v-2a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2" /></Icon>
);
export const PhoneIcon = () => (
  <Icon><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2Z" /></Icon>
);
export const SunIcon = () => (
  <Icon><circle cx="12" cy="12" r="4" /><path d="M12 2.5v2.500M12 19v2.500M2.500 12H5M19 12h2.500M5.300 5.300l1.800 1.800M16.900 16.900l1.800 1.800M5.300 18.700l1.800-1.800M16.900 7.100l1.800-1.800" /></Icon>
);
export const MoonIcon = () => (
  <Icon><path d="M20 14.500A8 8 0 1 1 9.500 4a6.500 6.500 0 0 0 10.500 10.500Z" /></Icon>
);
export const LogoutIcon = () => (
  <Icon><path d="M14 4.500h3.500a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H14" /><path d="M10 8l-4 4 4 4M6 12h9.500" /></Icon>
);
export const GlassIcon = () => (
  <Icon><path d="M4.500 4.500h15L12 13 4.500 4.500Z" /><path d="M12 13v6.500M8 19.500h8" /></Icon>
);
export const PinIcon = () => (
  <Icon><path d="M12 21s-6.500-5.600-6.500-10.500a6.500 6.500 0 0 1 13 0C18.500 15.400 12 21 12 21Z" /><circle cx="12" cy="10.500" r="2.300" /></Icon>
);
export const WalletIcon = () => (
  <Icon><path d="M4 7.500A2.500 2.500 0 0 1 6.500 5H17a1 1 0 0 1 1 1v2" /><path d="M4 7.500V17a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7a2 2 0 0 0-2-2H6.500A2.500 2.500 0 0 1 4 7.500Z" /><path d="M16 13.500h.010" /></Icon>
);
