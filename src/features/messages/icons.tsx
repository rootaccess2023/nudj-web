import type { ReactNode, SVGProps } from 'react';

import { MailIcon } from '@/components/icons';
import type { DraftKind } from './kinds';

type Props = SVGProps<SVGSVGElement> & { size?: number };

function Icon({ size = 20, children, ...props }: Props) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      {children}
    </svg>
  );
}

export const ReplyIcon = (p: Props) => <Icon {...p}><path d="M9 14 4 9l5-5" /><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" /></Icon>;
export const ChatIcon = (p: Props) => <Icon {...p}><path d="M21 11.5a8.4 8.4 0 0 1-12.3 7.4L3 21l2.1-5.6A8.4 8.4 0 1 1 21 11.5Z" /><path d="M8 11.5h.01M12 11.5h.01M16 11.5h.01" /></Icon>;
export const RibbonIcon = (p: Props) => <Icon {...p}><circle cx="12" cy="9" r="5.5" /><path d="m8.5 13.5-1.5 7.5 5-3 5 3-1.5-7.5" /></Icon>;
export const PersonIcon = (p: Props) => <Icon {...p}><circle cx="12" cy="8" r="4" /><path d="M4.5 20.5a7.5 7.5 0 0 1 15 0" /></Icon>;
export const ExitIcon = (p: Props) => <Icon {...p}><path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4" /><path d="M9 16l-4-4 4-4M5 12h10" /></Icon>;
export const CheckIcon = (p: Props) => <Icon {...p}><path d="m5 12.5 4.5 4.5L19 7.5" /></Icon>;
export const CheckCircleIcon = (p: Props) => <Icon {...p}><circle cx="12" cy="12" r="9" /><path d="m8 12.3 2.8 2.7L16 9.5" /></Icon>;
export const RefreshIcon = (p: Props) => <Icon {...p}><path d="M20 11a8 8 0 1 0-2.3 5.7" /><path d="M20 4v7h-7" /></Icon>;
export const CopyIcon = (p: Props) => <Icon {...p}><rect x="8" y="8" width="12" height="12" rx="2.5" /><path d="M16 8V6.5A2.5 2.5 0 0 0 13.5 4h-7A2.5 2.5 0 0 0 4 6.5v7A2.5 2.5 0 0 0 6.5 16H8" /></Icon>;
export const PenIcon = (p: Props) => <Icon {...p}><path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4Z" /><path d="m13.5 6.5 4 4" /></Icon>;
export const ChevronDownIcon = (p: Props) => <Icon size={18} {...p}><path d="m6 9 6 6 6-6" /></Icon>;
export const AlertIcon = (p: Props) => <Icon {...p}><circle cx="12" cy="12" r="9" /><path d="M12 7.5v5M12 16h.01" /></Icon>;
export const CloudOffIcon = (p: Props) => <Icon {...p}><path d="M3 3l18 18" /><path d="M8 7.3A5.5 5.5 0 0 1 17.5 10h.5a3.5 3.5 0 0 1 2.2 6.2M16 18H7a4 4 0 0 1-1.2-7.8" /></Icon>;
export const ClockIcon = (p: Props) => <Icon {...p}><circle cx="12" cy="12" r="9" /><path d="M12 7.5V12l3 2" /></Icon>;
export const MoonIcon = (p: Props) => <Icon {...p}><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z" /></Icon>;
export const EyeOffIcon = (p: Props) => <Icon {...p}><path d="M3 3l18 18" /><path d="M10.6 5.1A9.7 9.7 0 0 1 12 5c5.5 0 9 7 9 7a16 16 0 0 1-2.6 3.4M6.6 6.6C4.2 8.2 3 12 3 12s3.5 7 9 7a9 9 0 0 0 4.4-1.2" /><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" /></Icon>;
/** Pro's sparkle, in its gold. */
export const SparkleIcon = (p: Props) => (
  <Icon strokeWidth={1.8} {...p}><path d="M12 3.5 13.8 9a2 2 0 0 0 1.2 1.2l5.5 1.8-5.5 1.8a2 2 0 0 0-1.2 1.2L12 20.5 10.2 15A2 2 0 0 0 9 13.8L3.5 12 9 10.2A2 2 0 0 0 10.2 9Z" /></Icon>
);

const KIND_ICONS: Record<DraftKind, (p: Props) => ReactNode> = {
  interview_thank_you: MailIcon,
  post_interview_follow_up: MailIcon,
  follow_up_suggestion: MailIcon,
  rejection_reply: ReplyIcon,
  feedback_request: ChatIcon,
  offer_reply: RibbonIcon,
  recruiter_reply: PersonIcon,
  withdrawal: ExitIcon,
};

/** A message's tile: green for one that's due (owed), grey for one the user could start (optional). */
export function MessageIcon({ kind, due = false, size = 40 }: { kind: DraftKind; due?: boolean; size?: number }) {
  const Glyph = KIND_ICONS[kind];
  return (
    <span
      aria-hidden="true"
      style={{
        width: size, height: size, flex: 'none', borderRadius: size * 0.3, display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: due ? 'var(--primary-light)' : 'var(--fill)', color: due ? 'var(--primary)' : 'var(--text-2)',
      }}>
      <Glyph size={Math.round(size * 0.5)} />
    </span>
  );
}
