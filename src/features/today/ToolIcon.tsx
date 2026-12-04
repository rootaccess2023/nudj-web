import { useId, type ReactNode } from 'react';

// The app's tool icons (nudj-expo src/components/brand/tool-icon.tsx): a soft tile with a small drawing.
export type ToolIconKind = 'interview' | 'followup' | 'goal' | 'assessment' | 'offer' | 'note' | 'checkin' | 'tidy' | 'ghosted';

/** The raised tile on the light green cards fades to the icon's family colour. */
const FAMILY_TINT: Record<ToolIconKind, string> = {
  interview: '#E6E9FF',
  assessment: '#E6E9FF',
  followup: '#E3F3EA',
  checkin: '#E3F3EA',
  goal: '#E3F3EA',
  tidy: '#E3F3EA',
  note: '#E3F3EA',
  ghosted: '#E7EDF1',
  offer: '#FFF0D6',
};

export function ToolIcon({ kind, size = 40, surface = 'white' }: { kind: ToolIconKind; size?: number; surface?: 'white' | 'green' }) {
  const id = `ti${useId().replace(/:/g, '')}`;
  const [top, bottom] = surface === 'white' ? ['#F5F8F6', '#EAF0ED'] : ['#FFFFFF', FAMILY_TINT[kind]];
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      aria-hidden="true"
      style={{ flex: 'none', borderRadius: size * 0.3, boxShadow: surface === 'green' ? '0 2px 6px rgba(15, 122, 90, 0.16)' : undefined }}>
      <defs>
        <linearGradient id={`${id}g`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={top} />
          <stop offset="1" stopColor={bottom} />
        </linearGradient>
        <clipPath id={`${id}c`}>
          <rect width="48" height="48" rx="14.4" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${id}c)`}>
        <rect width="48" height="48" fill={`url(#${id}g)`} />
        {DRAWINGS[kind]}
      </g>
      {surface === 'green' && <rect x="0.6" y="0.6" width="46.8" height="46.8" rx="13.9" fill="none" stroke="#0F7A5A" strokeOpacity="0.14" strokeWidth="1.2" />}
    </svg>
  );
}

const shadow = (ink: string, rx = 13) => <ellipse cx="24" cy="40.5" rx={rx} ry="2.2" fill={ink} opacity="0.13" />;

const DRAWINGS: Record<ToolIconKind, ReactNode> = {
  interview: (
    <g>
      {shadow('#3F45B5')}
      <rect x="12.5" y="7" width="23" height="33" rx="2.2" fill="#2B3080" />
      <rect x="15.5" y="10" width="17" height="30" fill="#FFC94A" />
      <path d="M15.5 10 L25.8 12 L25.8 38.4 L15.5 40 Z" fill="#5A62D8" />
      <path d="M17.3 12.8 L20 13.3 L20 37.4 L17.3 37.8 Z" fill="#7C83E6" />
      <circle cx="23.8" cy="26" r="1.3" fill="#FFC94A" />
    </g>
  ),
  followup: (
    <g>
      {shadow('#0F7A5A', 15)}
      <rect x="9" y="19" width="30" height="20" rx="2.5" fill="#0F7A5A" />
      <path d="M9 21 L24 31 L39 21 V36.5 a2.5 2.5 0 0 1 -2.5 2.5 H11.5 a2.5 2.5 0 0 1 -2.5 -2.5 Z" fill="#14936D" />
      <path d="M10 20.2 L24 30 L38 20.2" fill="none" stroke="#0A5B43" strokeWidth="1.4" strokeLinejoin="round" />
      <circle cx="24" cy="30" r="3" fill="#E07A5F" />
    </g>
  ),
  goal: (
    <g>
      {shadow('#0F7A5A', 17)}
      <path d="M7 40 L24 12 L41 40 Z" fill="#2E9C74" />
      <path d="M24 12 L41 40 L28 40 Z" fill="#1F7F5D" />
      <path d="M24 12 L28.6 19.6 L26 18.2 L24 20.4 L21.8 18.4 L19.4 19.4 Z" fill="#FFFFFF" />
      <path d="M24 12 V5" stroke="#16604A" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M24.6 5.2 L30.6 7.1 L24.6 9 Z" fill="#F2C14E" />
    </g>
  ),
  assessment: (
    <g>
      {shadow('#3F45B5', 12)}
      <rect x="13" y="9" width="22" height="31" rx="3" fill="#3F45B5" />
      <rect x="15.5" y="13" width="17" height="24.5" rx="1.2" fill="#FFFFFF" />
      <rect x="19" y="7" width="10" height="5.5" rx="1.6" fill="#2B3080" />
      <path d="M19 20 H29 M19 24.5 H26" stroke="#D5D8F5" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M19.5 30 L22.2 32.6 L27.6 27.4" fill="none" stroke="#2E9C74" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </g>
  ),
  offer: (
    <g>
      {shadow('#B26A00', 15)}
      <rect x="11" y="22" width="26" height="18" rx="2" fill="#E89A2C" />
      <rect x="11" y="22" width="13" height="18" fill="#F2AE45" />
      <rect x="9" y="16.5" width="30" height="6.5" rx="1.6" fill="#C97F14" />
      <rect x="21.5" y="16.5" width="5" height="23.5" fill="#0F7A5A" />
      <path d="M24 16.5 C21 10 14.5 11 17 16 Z M24 16.5 C27 10 33.5 11 31 16 Z" fill="#0F7A5A" />
      <circle cx="24" cy="16.5" r="2" fill="#0A5B43" />
    </g>
  ),
  ghosted: (
    <g>
      {shadow('#4F6B78', 11)}
      <path d="M13 21 A11 11 0 0 1 35 21 L35 37 Q33.2 40 31.4 37.4 Q29.6 35 27.8 37.4 Q26 40 24 37.4 Q22.2 35 20.4 37.4 Q18.6 40 16.8 37.4 Q15 35 13 37 Z" fill="#4F6B78" />
      <path d="M24 10 A11 11 0 0 1 35 21 L35 37 Q33.2 40 31.4 37.4 Q29.6 35 27.8 37.4 Q26 40 24 37.4 Z" fill="#435B67" />
      <path d="M16.5 17 A8 8 0 0 1 21 12.6" fill="none" stroke="#7F98A4" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="20" cy="22" r="2" fill="#FFFFFF" />
      <circle cx="28" cy="22" r="2" fill="#FFFFFF" />
    </g>
  ),
  checkin: (
    <g>
      {shadow('#0F7A5A', 15)}
      <rect x="9" y="17" width="28" height="21" rx="2.5" fill="#0F7A5A" />
      <path d="M9 19 L23 29 L37 19 V35.5 a2.5 2.5 0 0 1 -2.5 2.5 H11.5 a2.5 2.5 0 0 1 -2.5 -2.5 Z" fill="#14936D" />
      <path d="M10 18.2 L23 28 L36 18.2" fill="none" stroke="#0A5B43" strokeWidth="1.4" strokeLinejoin="round" />
      <circle cx="34.5" cy="14.5" r="7" fill="#F2C14E" />
      <path d="M30.4 13.2 L34 10 V16.4 Z" fill="#FFFFFF" stroke="#FFFFFF" strokeWidth="0.8" strokeLinejoin="round" />
      <path d="M33.6 13.2 H35.2 A3.2 3.2 0 0 1 38.4 16.4 V18" fill="none" stroke="#FFFFFF" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
    </g>
  ),
  tidy: (
    <g>
      {shadow('#0F7A5A', 15)}
      <rect x="9" y="13" width="22" height="16" rx="2" fill="#C5DACF" transform="rotate(-10 20 21)" />
      <rect x="15" y="19" width="24" height="18" rx="2" fill="#FFFFFF" stroke="#9FBDAF" strokeWidth="1.4" transform="rotate(5 27 28)" />
      <circle cx="36.5" cy="35" r="5.5" fill="#0F7A5A" />
      <path d="M34 35 L35.9 36.9 L39.2 33.4" fill="none" stroke="#FFFFFF" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </g>
  ),
  note: (
    <g>
      {shadow('#3F5A4F', 12)}
      <path d="M13 8 H29 L36 15 V40 H13 Z" fill="#FFFFFF" stroke="#9FBDAF" strokeWidth="1.4" strokeLinejoin="round" />
      <path d="M29 8 V15 H36 Z" fill="#C5DACF" stroke="#9FBDAF" strokeWidth="1.4" strokeLinejoin="round" />
      <path d="M17.5 21 H31 M17.5 26 H31 M17.5 31 H25" stroke="#A9BBB2" strokeWidth="1.8" strokeLinecap="round" />
      <rect x="13" y="8" width="3" height="32" fill="#0F7A5A" />
    </g>
  ),
};
