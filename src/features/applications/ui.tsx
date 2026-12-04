import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode, type SVGProps, type TextareaHTMLAttributes } from 'react';

import { StagePill } from '@/components/bits';
import { ClipboardIcon, DoorIcon, FlagIcon, GhostIcon, GiftIcon, MailIcon, SearchIcon } from '@/components/icons';
import type { JobApplication } from '@/types/job-application';
import { formatShortDay, ivTime, type TimelineIcon } from './model';
import styles from './applications.module.css';

// --- Icons this group needs beyond components/icons (same lucide style) --------------

type Props = SVGProps<SVGSVGElement> & { size?: number };
function Icon({ size = 20, children, ...props }: Props) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      {children}
    </svg>
  );
}
export const MoreIcon = (p: Props) => <Icon {...p}><circle cx="5" cy="12" r="1" /><circle cx="12" cy="12" r="1" /><circle cx="19" cy="12" r="1" /></Icon>;
export const ArchiveIcon = (p: Props) => <Icon {...p}><rect x="3" y="4" width="18" height="4" rx="1" /><path d="M5 8v11a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8M10 12h4" /></Icon>;
export const CheckIcon = (p: Props) => <Icon {...p}><path d="m5 12 5 5L20 7" /></Icon>;
export const DownIcon = (p: Props) => <Icon size={16} {...p}><path d="m6 9 6 6 6-6" /></Icon>;
export const BellIcon = (p: Props) => <Icon {...p}><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.94 1.94 0 0 0 3.4 0" /></Icon>;
export const DocIcon = (p: Props) => <Icon {...p}><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M8 13h8M8 17h6" /></Icon>;
export const EditIcon = (p: Props) => <Icon {...p}><path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" /></Icon>;
export const XIcon = (p: Props) => <Icon {...p}><circle cx="12" cy="12" r="9" /><path d="m15 9-6 6M9 9l6 6" /></Icon>;
export const HelpIcon = (p: Props) => <Icon {...p}><circle cx="12" cy="12" r="9" /><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01" /></Icon>;
export const UndoIcon = (p: Props) => <Icon {...p}><path d="M9 14 4 9l5-5" /><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" /></Icon>;
export const CopyIcon = (p: Props) => <Icon {...p}><rect x="9" y="9" width="12" height="12" rx="2" /><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1" /></Icon>;
export const TrashIcon = (p: Props) => <Icon {...p}><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v5M14 11v5" /></Icon>;
export const BulbIcon = (p: Props) => <Icon {...p}><path d="M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.3 1 2.3h6c0-1 .4-1.8 1-2.3A7 7 0 0 0 12 2" /></Icon>;
/** Stepping out: Withdraw (the door is for interviews). */
export const ExitIcon = (p: Props) => <Icon {...p}><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" /></Icon>;
export const ExternalIcon = (p: Props) => <Icon size={16} {...p}><path d="M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" /></Icon>;

const TONES = {
  green: ['var(--primary-light)', 'var(--primary)'],
  blue: ['var(--check-in-light)', 'var(--check-in)'],
  violet: ['#F1ECFB', '#5B3FB0'],
  grey: ['var(--fill)', 'var(--text-2)'],
  red: ['var(--error-light)', 'var(--error-text)'],
};

/** A timeline row's or the Next card's icon, in its tile (the app's ToolIcon). */
export function KindTile({ kind, size = 40, className }: { kind: TimelineIcon; size?: number; className?: string }) {
  const s = Math.round(size * 0.5);
  const tiles: Record<TimelineIcon, [ReactNode, 'green' | 'blue' | 'violet' | 'grey' | 'red']> = {
    interview: [<DoorIcon size={s} />, 'violet'],
    followup: [<MailIcon width={s} height={s} />, 'green'],
    goal: [<FlagIcon size={s} />, 'green'],
    search: [<SearchIcon size={s} />, 'blue'],
    ghosted: [<GhostIcon size={s} />, 'grey'],
    assessment: [<ClipboardIcon size={s} />, 'violet'],
    offer: [<GiftIcon size={s} />, 'green'],
    note: [<DocIcon size={s} />, 'grey'],
    closed: [<XIcon size={s} />, 'grey'],
    withdrawn: [<ExitIcon size={s} />, 'grey'],
  };
  const [icon, tone] = tiles[kind];
  const [bg, fg] = TONES[tone];
  return (
    <span className={`${styles.kindTile} ${className ?? ''}`} style={{ width: size, height: size, borderRadius: size * 0.3, background: bg, color: fg }}>
      {icon}
    </span>
  );
}

// --- Building blocks ------------------------------------------------------------------

/** The application a dialog is about: company over role, with the stage where it's about the stage. */
export function SheetContext({ application, showStage = false }: { application: Pick<JobApplication, 'company_name' | 'job_title' | 'stage'>; showStage?: boolean }) {
  return (
    <div className={styles.context}>
      <div className={styles.contextText}>
        <strong>{application.company_name}</strong>
        <span className="muted">{application.job_title}</span>
      </div>
      {showStage && <StagePill stage={application.stage} />}
    </div>
  );
}

/** Single choice; clicking the chosen chip clears it (unless `required`). */
export function ChoiceChips<T extends string>({
  label, options, labels, value, onChange, disabled, required = false,
}: {
  label: string;
  options: readonly T[];
  labels: Record<T, string>;
  value: T | null;
  onChange: (value: T | null) => void;
  disabled?: boolean;
  required?: boolean;
}) {
  return (
    <div className="field">
      <span className={styles.fieldLabel}>{label}</span>
      <div className={styles.chips} role="radiogroup" aria-label={label} onKeyDown={(e) => radioKeys(e, true)}>
        {options.map((option, i) => (
          <button
            key={option}
            type="button"
            role="radio"
            aria-checked={value === option}
            tabIndex={value === option || (value === null && i === 0) ? 0 : -1}
            className={styles.chip}
            disabled={disabled}
            onClick={() => onChange(value === option && !required ? null : option)}>
            {labels[option]}
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * Arrow keys in a radiogroup (roving tabindex: only the checked radio is a Tab stop).
 * `select` picks the radio focus moves to; leave it off where picking saves at once.
 */
export function radioKeys(e: ReactKeyboardEvent<HTMLElement>, select: boolean) {
  const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1, Home: -Infinity, End: Infinity }[e.key];
  if (!step) return;
  const radios = [...e.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]:not(:disabled)')];
  if (!radios.length) return;
  e.preventDefault();
  const at = radios.indexOf(document.activeElement as HTMLElement);
  const next = step === -Infinity ? 0 : step === Infinity ? radios.length - 1 : (at + step + radios.length) % radios.length;
  radios.forEach((r, i) => (r.tabIndex = i === next ? 0 : -1));
  radios[next].focus();
  if (select && radios[next].getAttribute('aria-checked') !== 'true') radios[next].click();
}

/** A date input's value in words, as the rest of Nudj writes dates: "Tue 17 Nov 2026" or "Tue 17 Nov 2026, 9:00 AM". */
export function dateInWords(value: string): string | null {
  if (!value) return null;
  const d = new Date(value.length === 10 ? `${value}T12:00` : value);
  if (Number.isNaN(d.getTime())) return null;
  const day = `${formatShortDay(d)} ${d.getFullYear()}`;
  return value.length === 10 ? day : `${day}, ${ivTime(d)}`;
}

/** Under a date input: the chosen date in words (native inputs show the browser's format). Point aria-describedby at `id`. */
export function DateWords({ id, value, empty }: { id: string; value: string; empty?: string }) {
  const words = dateInWords(value);
  if (!words && !empty) return null;
  return <p id={id} className={styles.dateWords} aria-live="polite">{words ?? empty}</p>;
}

/** A textarea that starts `rows` tall and grows with its text up to `maxRows`, then scrolls. */
export function AutoTextarea({ rows = 4, maxRows = 8, value, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement> & { maxRows?: number; value: string }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const cs = getComputedStyle(el);
    const line = parseFloat(cs.lineHeight) || 22;
    const pad = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
    const border = parseFloat(cs.borderTopWidth) + parseFloat(cs.borderBottomWidth);
    el.style.height = 'auto';
    const height = Math.min(Math.max(el.scrollHeight, rows * line + pad), maxRows * line + pad) + border;
    el.style.height = `${height}px`;
  }, [value, rows, maxRows]);
  return <textarea ref={ref} rows={rows} value={value} {...props} />;
}

/** A yes/no question before something destructive (the app's Alert). */
/** Moved to components/Dialog so every area shares it. */
export { ConfirmDialog } from '@/components/Dialog';

export type MenuItem = { label: string; icon?: ReactNode; destructive?: boolean; divider?: boolean; onSelect: () => void };

/** A "More" button with a small menu under it (the app's action sheet). */
export function Menu({ label, items, children }: { label: string; items: MenuItem[]; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuItems = () => Array.from(ref.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);
  useEffect(() => {
    if (!open) return;
    menuItems()[0]?.focus();
    const close = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);
  const closeAndReturn = () => {
    setOpen(false);
    buttonRef.current?.focus();
  };
  // The menu pattern: arrows (wrapping), Home/End move between items; Escape and Tab close and go back to ⋯.
  const onKeyDown = (e: ReactKeyboardEvent) => {
    if (!open) return;
    const list = menuItems();
    const at = list.indexOf(document.activeElement as HTMLElement);
    const go = (i: number) => {
      e.preventDefault();
      list[(i + list.length) % list.length]?.focus();
    };
    if (e.key === 'ArrowDown') go(at + 1);
    else if (e.key === 'ArrowUp') go(at < 0 ? -1 : at - 1);
    else if (e.key === 'Home') go(0);
    else if (e.key === 'End') go(-1);
    else if (e.key === 'Escape') {
      e.preventDefault();
      closeAndReturn();
    } else if (e.key === 'Tab' && at >= 0) {
      // Tab carries on from ⋯ to the next control; Shift+Tab stops on ⋯.
      if (e.shiftKey) e.preventDefault();
      closeAndReturn();
    }
  };
  return (
    <div className={styles.menuWrap} ref={ref} onKeyDown={onKeyDown}>
      <button ref={buttonRef} type="button" className={styles.iconButton} aria-label={label} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>
        {children}
      </button>
      {open && (
        <div className={styles.menu} role="menu">
          {items.map((item) => (
            <div key={item.label} style={{ display: 'contents' }}>
              {item.divider && <hr className={styles.menuDivider} />}
              <button
                type="button"
                role="menuitem"
                tabIndex={-1}
                className={`${styles.menuItem} ${item.destructive ? styles.danger : ''}`}
                onClick={() => {
                  // Back to ⋯ first, so a dialog the item opens returns focus there when it closes.
                  closeAndReturn();
                  item.onSelect();
                }}>
                {item.icon}
                {item.label}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
