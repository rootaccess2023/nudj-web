import type { SVGProps } from 'react';

// The settings rows' line icons (the app's Ionicons outlines, drawn like components/icons.tsx).
type Props = SVGProps<SVGSVGElement> & { size?: number };

function Icon({ size = 21, children, ...props }: Props) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      {children}
    </svg>
  );
}

export const MailIcon = (p: Props) => <Icon {...p}><rect x="3" y="5" width="18" height="14" rx="2.5" /><path d="m4 7 8 6 8-6" /></Icon>;
export const LockIcon = (p: Props) => <Icon {...p}><rect x="5" y="10.5" width="14" height="10" rx="2.5" /><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" /></Icon>;
export const HelpIcon = (p: Props) => <Icon {...p}><circle cx="12" cy="12" r="9" /><path d="M9.6 9.5a2.5 2.5 0 0 1 4.8.9c0 1.7-2.4 2.1-2.4 3.6M12 17h.01" /></Icon>;
export const ShieldIcon = (p: Props) => <Icon {...p}><path d="M12 3 5 6v5.5c0 4.3 3 8 7 9.5 4-1.5 7-5.2 7-9.5V6z" /><path d="m9 12 2 2 4-4" /></Icon>;
export const DocIcon = (p: Props) => <Icon {...p}><path d="M7 3h7l5 5v13H7z" /><path d="M14 3v5h5M10 13h6M10 17h6" /></Icon>;
export const LogOutIcon = (p: Props) => <Icon {...p}><path d="M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4M15 8l4 4-4 4M19 12H9" /></Icon>;
export const SparklesIcon = (p: Props) => <Icon {...p}><path d="M10 4l1.6 4.4L16 10l-4.4 1.6L10 16l-1.6-4.4L4 10l4.4-1.6zM18 14l.8 2.2L21 17l-2.2.8L18 20l-.8-2.2L15 17l2.2-.8z" /></Icon>;
export const BriefcaseIcon = (p: Props) => <Icon {...p}><rect x="3" y="7" width="18" height="13" rx="3" /><path d="M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7M3 12.5h18" /></Icon>;
export const ExternalIcon = (p: Props) => <Icon size={16} {...p}><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" /></Icon>;
export const PhoneIcon = (p: Props) => <Icon {...p}><rect x="7" y="3" width="10" height="18" rx="2.5" /><path d="M11 17.5h2" /></Icon>;
export const CheckIcon = (p: Props) => <Icon strokeWidth={2.6} size={14} {...p}><path d="m5 12.5 4.5 4.5L19 7.5" /></Icon>;
export const MinusIcon = (p: Props) => <Icon strokeWidth={2.4} size={18} {...p}><path d="M5 12h14" /></Icon>;
export const PlusIcon = (p: Props) => <Icon strokeWidth={2.4} size={18} {...p}><path d="M12 5v14M5 12h14" /></Icon>;
export const FlagIcon = (p: Props) => <Icon {...p}><path d="M5 21V4M5 4h11l-2 4 2 4H5" /></Icon>;
export const CompassIcon = (p: Props) => <Icon {...p}><circle cx="12" cy="12" r="9" /><path d="m15.5 8.5-2 5-5 2 2-5z" /></Icon>;
export const BellIcon = (p: Props) => <Icon {...p}><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z" /><path d="M10 20.5a2 2 0 0 0 4 0" /></Icon>;
export const PauseIcon = (p: Props) => <Icon size={18} {...p}><path d="M9 6v12M15 6v12" /></Icon>;
