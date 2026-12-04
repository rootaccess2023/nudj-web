import type { SVGProps } from 'react';

// Stroke icons in the app's style (lucide shapes), drawn inline so nothing loads.
type Props = SVGProps<SVGSVGElement> & { size?: number };

function Icon({ size = 20, children, ...props }: Props) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      {children}
    </svg>
  );
}

export const TodayIcon = (p: Props) => (
  <Icon {...p}><rect x="3.5" y="5" width="17" height="15" rx="3" /><path d="M3.5 10h17M8 3v4M16 3v4" /></Icon>
);
export const BriefcaseIcon = (p: Props) => (
  <Icon {...p}><rect x="3" y="7" width="18" height="13" rx="3" /><path d="M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7" /></Icon>
);
export const MailIcon = (p: Props) => (
  <Icon {...p}><rect x="3" y="5" width="18" height="14" rx="2.5" /><path d="m4 7 8 6 8-6" /></Icon>
);
export const ToolsIcon = (p: Props) => (
  <Icon {...p}><rect x="3.5" y="3.5" width="7" height="7" rx="1.6" /><rect x="13.5" y="3.5" width="7" height="7" rx="1.6" /><rect x="3.5" y="13.5" width="7" height="7" rx="1.6" /><rect x="13.5" y="13.5" width="7" height="7" rx="1.6" /></Icon>
);
export const UserIcon = (p: Props) => (
  <Icon {...p}><circle cx="12" cy="8.5" r="4" /><path d="M4.5 20c1.4-3.6 4.3-5.5 7.5-5.5s6.1 1.9 7.5 5.5" /></Icon>
);
export const PlusIcon = (p: Props) => <Icon strokeWidth={2.6} {...p}><path d="M12 5v14M5 12h14" /></Icon>;
export const ChevronIcon = (p: Props) => <Icon size={18} {...p}><path d="m9 6 6 6-6 6" /></Icon>;
export const BackIcon = (p: Props) => <Icon {...p}><path d="M19 12H5M11 18l-6-6 6-6" /></Icon>;
export const CloseIcon = (p: Props) => <Icon size={18} {...p}><path d="M6 6l12 12M18 6 6 18" /></Icon>;
export const SearchIcon = (p: Props) => <Icon size={18} {...p}><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4 4" /></Icon>;
export const LinkIcon = (p: Props) => (
  <Icon size={16} {...p}><path d="M14 4h6v6M20 4l-9 9M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4" /></Icon>
);
export const DoorIcon = (p: Props) => <Icon {...p}><path d="M6 21V4h12v17M4 21h16M14 12h.01" /></Icon>;
export const ClipboardIcon = (p: Props) => (
  <Icon {...p}><rect x="5" y="4" width="14" height="17" rx="2.5" /><path d="M9 4h6v3H9zM9 13l2 2 4-4" /></Icon>
);
export const GhostIcon = (p: Props) => (
  <Icon {...p}><path d="M6 20V10a6 6 0 0 1 12 0v10l-2-1.5L14 20l-2-1.5-2 1.5-2-1.5z" /><path d="M10 10h.01M14 10h.01" /></Icon>
);
export const FlagIcon = (p: Props) => <Icon {...p}><path d="M5 21V4M5 4h11l-2 4 2 4H5" /></Icon>;
export const GiftIcon = (p: Props) => (
  <Icon {...p}><rect x="3.5" y="8" width="17" height="4" rx="1" /><path d="M5 12v8h14v-8M12 8v12M12 8c-2-3-5-3-5-1s3 1 5 1zm0 0c2-3 5-3 5-1s-3 1-5 1z" /></Icon>
);
export const QuestionIcon = (p: Props) => (
  <Icon {...p}><circle cx="12" cy="12" r="8.5" /><path d="M9.6 9.5a2.5 2.5 0 0 1 4.8.9c0 1.7-2.4 2.1-2.4 3.6M12 17h.01" /></Icon>
);
