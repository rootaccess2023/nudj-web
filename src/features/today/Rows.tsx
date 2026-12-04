import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router';

import { ChevronIcon } from '@/components/icons';
import { focusIconKind, type TodayItem } from './focus';
import { ToolIcon, type ToolIconKind } from './ToolIcon';
import styles from './today.module.css';

/** A titled white card of rows (the task list, This week, If you have time). `footer` sits under the rows. */
export function TaskCard({
  title,
  aside,
  caption,
  footer,
  children,
}: {
  title?: string;
  aside?: string;
  caption?: string;
  footer?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className={styles.section}>
      {title && (
        <div className={styles.sectionHead}>
          <h2 className={styles.sectionTitle}>{title}</h2>
          {aside && <span className={styles.sectionAside}>{aside}</span>}
        </div>
      )}
      <div className={styles.card}>
        {children}
        {footer}
      </div>
      {caption && <p className={styles.sectionCaption}>{caption}</p>}
    </section>
  );
}

/** "+3 more today" / "Show less". */
export function CardFooterButton({ label, expanded, onClick }: { label: string; expanded: boolean; onClick: () => void }) {
  return (
    <button type="button" className={styles.footer} aria-expanded={expanded} onClick={onClick}>
      {label}
      <ChevronIcon size={16} style={{ transform: `rotate(${expanded ? -90 : 90}deg)` }} />
    </button>
  );
}

const Check = ({ size = 16 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="m5 12.5 4.5 4.5L19 7.5" />
  </svg>
);

/** A title with its " · Company" kept together, so a wrapped line never starts with the "·". */
const keepSeparator = (title: string) => title.replace(/ · /g, '\u00a0· ');

function OverduePill() {
  return <span className={styles.overdue}>Overdue</span>;
}

/**
 * Before a row's action takes the focused control away (a tick, "Not yet", a menu pick), focus the
 * next row's action (or the one before), so keyboard users stay in the list. Call it before the
 * action, so the toast sees focus in place; with no other row, the toast's Undo takes focus.
 */
export function focusNextRow(from: HTMLElement | null) {
  const row = from?.closest<HTMLElement>('[data-row]');
  const rows = row?.parentElement ? [...row.parentElement.querySelectorAll<HTMLElement>(':scope > [data-row]')] : [];
  const index = row ? rows.indexOf(row) : -1;
  if (index < 0) return;
  const order = [...rows.slice(index + 1), ...rows.slice(0, index).reverse()];
  order.map((other) => other.querySelector<HTMLElement>('[data-row-action]')).find(Boolean)?.focus();
}

type RowProps = {
  item: TodayItem;
  /** Where the row's text goes (its application). */
  to: string;
  /** planButtonLabel, for the tick's label. */
  completeLabel: string;
  onComplete: () => void;
  /** More buttons beside the tick (a suggestion's menu). */
  extra?: ReactNode;
};

/** Icon, title, one grey reason line (overdue rows lead with a red pill) and a tick circle. */
export function TaskRow({ item, to, completeLabel, onComplete, extra }: RowProps) {
  const overdue = item.kind === 'overdue' || item.nudge.overdue;
  return (
    <div className={styles.row} data-row>
      <Link to={to} className={styles.rowMain}>
        <ToolIcon kind={focusIconKind(item)} />
        <span className={styles.rowText}>
          <span className={styles.rowTitle}>{keepSeparator(item.title)}</span>
          <span className={styles.rowReason}>
            {overdue && <OverduePill />}
            {item.reason}
          </span>
        </span>
      </Link>
      {extra}
      <button
        type="button"
        className={styles.circle}
        data-row-action
        onClick={(event) => {
          focusNextRow(event.currentTarget);
          onComplete();
        }}
        aria-label={`${completeLabel}: ${item.title}`} title={completeLabel}>
        <Check />
      </button>
    </div>
  );
}

/** Something just ticked off, in its place while its Undo is open: its icon dimmed, struck through, with a filled tick. */
export function DoneRow({ title, icon }: { title: string; icon: ToolIconKind }) {
  return (
    <div className={styles.row} data-row>
      <span className={styles.rowMain}>
        <span className={styles.doneIcon} aria-hidden="true">
          <ToolIcon kind={icon} />
        </span>
        <span className={styles.rowText}>
          <span className={`${styles.rowTitle} ${styles.struck}`}>
            <span className={styles.srOnly}>Done: </span>
            {keepSeparator(title)}
          </span>
        </span>
      </span>
      <span className={`${styles.circle} ${styles.circleDone}`} aria-hidden="true">
        <Check />
      </span>
    </div>
  );
}

/** "Heard back from Notion?": "Yes, log it" (opens Log update) and "Not yet" (asks again in 3 days). */
export function CheckInRow({ item, to, onNotYet }: { item: TodayItem; to: string; onNotYet: () => void }) {
  return (
    <div className={`${styles.row} ${styles.checkIn}`} data-row>
      <span className={styles.rowMain}>
        <ToolIcon kind="checkin" />
        <span className={styles.rowText}>
          <span className={styles.rowTitle}>{keepSeparator(item.title)}</span>
          <span className={styles.rowReason}>{item.reason}</span>
        </span>
      </span>
      <span className={styles.checkInActions}>
        <Link to={to} className={styles.yes} data-row-action aria-label="Yes, log an update">
          Yes, log it
        </Link>
        <button
          type="button"
          className={styles.notYet}
          onClick={(event) => {
            focusNextRow(event.currentTarget);
            onNotYet();
          }}
          aria-label="Not yet, ask again in 3 days" title="Ask again in 3 days">
          Not yet
        </button>
      </span>
    </div>
  );
}

/** A row that opens a page: icon, title, a grey line and a chevron. */
export function NavRow({ icon, title, detail, to, onClick, trailing }: { icon?: ReactNode; title: string; detail: string; to: string; onClick?: () => void; trailing?: ReactNode }) {
  return (
    <Link to={to} className={`${styles.row} ${styles.navRow}`} onClick={onClick}>
      {icon}
      <span className={styles.rowText}>
        <span className={styles.rowTitle}>{title}</span>
        <span className={styles.rowReason}>{detail}</span>
      </span>
      {trailing ?? <ChevronIcon className="chev" />}
    </Link>
  );
}

/** A suggestion: a task row whose menu (the app's swipe) has "Remind me tomorrow" and "Dismiss". */
export function SuggestionRow({ onSnooze, onDismiss, ...row }: RowProps & { onSnooze: () => void; onDismiss: () => void }) {
  return (
    <TaskRow
      {...row}
      extra={
        <RowMenu
          label={`More for ${row.item.title}`}
          items={[
            { label: 'Remind me tomorrow', onClick: onSnooze },
            { label: 'Dismiss suggestion', onClick: onDismiss },
          ]}
        />
      }
    />
  );
}

/** A "⋯" button with a small menu; closes on a pick, a click outside or Esc. */
function RowMenu({ label, items }: { label: string; items: { label: string; onClick: () => void }[] }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent | KeyboardEvent) => {
      if (event instanceof KeyboardEvent ? event.key === 'Escape' : !ref.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', close);
    };
  }, [open]);

  return (
    <span className={styles.menuWrap} ref={ref}>
      <button type="button" className={styles.menuButton} aria-label={label} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <circle cx="5" cy="12" r="1.8" />
          <circle cx="12" cy="12" r="1.8" />
          <circle cx="19" cy="12" r="1.8" />
        </svg>
      </button>
      {open && (
        <span className={styles.menu} role="menu">
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              role="menuitem"
              className={styles.menuItem}
              onClick={() => {
                setOpen(false);
                focusNextRow(ref.current);
                item.onClick();
              }}>
              {item.label}
            </button>
          ))}
        </span>
      )}
    </span>
  );
}
