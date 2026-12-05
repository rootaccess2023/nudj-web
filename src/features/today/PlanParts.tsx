import { useEffect, useRef, useState } from 'react';

import { ChevronIcon } from '@/components/icons';
import type { TimeOfDay } from './dates';
import type { DoneEntry } from './hooks';
import styles from './today.module.css';

/**
 * "Today's plan" with its count ("3 to do", "1 of 3 done", "Nothing due"). Once
 * something is done, the count opens a small list of what's done today (over the
 * page, so the focus card doesn't move), with Undo on the tick that can still be undone.
 */
export function PlanHeading({
  label,
  done,
  undoableId,
  onUndo,
}: {
  label: string | null;
  done: DoneEntry[];
  undoableId: string | null;
  onUndo: (entry: DoneEntry) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const canExpand = done.length > 0;
  const open = expanded && canExpand;
  const started = done.some((entry) => entry.counted) || !!label?.includes(' done');
  const ref = useRef<HTMLDivElement>(null);

  // Closes on a click outside or Esc (focus goes back to the count).
  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent | KeyboardEvent) => {
      if (event instanceof KeyboardEvent) {
        if (event.key !== 'Escape') return;
        setExpanded(false);
        ref.current?.querySelector<HTMLButtonElement>('button[aria-expanded]')?.focus();
      } else if (!ref.current?.contains(event.target as Node)) setExpanded(false);
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', close);
    };
  }, [open]);

  return (
    <div className={styles.planHead} ref={ref}>
      <div className={styles.sectionHead}>
        <h2 className={styles.sectionTitle}>Today’s plan</h2>
        {label &&
          (canExpand ? (
            <button
              type="button"
              className={`${styles.count} ${started ? styles.countDone : ''}`}
              aria-expanded={open}
              aria-controls="done-today"
              onClick={() => setExpanded(!expanded)}>
              {label}
              <ChevronIcon size={14} style={{ transform: `rotate(${open ? -90 : 90}deg)` }} />
            </button>
          ) : (
            <span className={`${styles.count} ${started ? styles.countDone : ''}`}>{label}</span>
          ))}
      </div>
      {open && (
        <ul className={styles.donePanel} id="done-today" aria-label="Done today">
          {done.map((entry) => (
            <li key={entry.key} className={styles.doneItem}>
              <span className={styles.tick} aria-hidden="true">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3.5} strokeLinecap="round" strokeLinejoin="round">
                  <path d="m5 12.5 4.5 4.5L19 7.5" />
                </svg>
              </span>
              <span className={styles.doneTitle}>
                <span className={styles.srOnly}>Done: </span>
                {entry.title}
              </span>
              {entry.nudge && undoableId === entry.key && (
                <button type="button" className={styles.undo} onClick={() => onUndo(entry)} aria-label={`Undo: ${entry.title}`}>
                  Undo
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** By day the day isn't over, only what it needed; from the evening, it's done. */
const TITLE: Record<TimeOfDay, string> = {
  morning: 'You’re clear for today.',
  afternoon: 'You’re clear for today.',
  evening: 'That’s today done.',
  night: 'That’s today done.',
};

/** The day's done card in place of the focus: a small sky tile with the sun or moon, and a line when it adds something. */
export function DoneStrip({ line, timeOfDay }: { line: string | null; timeOfDay: TimeOfDay }) {
  return (
    <section className={styles.doneStrip} aria-label={line ? `${TITLE[timeOfDay]} ${line}` : TITLE[timeOfDay]}>
      <span className={`${styles.sky} ${styles[`sky_${timeOfDay}`]}`} aria-hidden="true">
        {timeOfDay === 'night' ? (
          <svg width="22" height="22" viewBox="0 0 24 24">
            <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" fill="#fff" />
          </svg>
        ) : (
          <svg width="22" height="22" viewBox="0 0 24 24">
            <circle cx="12" cy="12" r="5" fill={timeOfDay === 'evening' ? '#D9682B' : '#E9A21B'} />
            <path
              d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8"
              stroke={timeOfDay === 'evening' ? '#D9682B' : '#E9A21B'}
              strokeWidth="2"
              strokeLinecap="round"
            />
          </svg>
        )}
      </span>
      <span className={styles.doneStripText}>
        <span className={styles.doneStripTitle}>{TITLE[timeOfDay]}</span>
        {line && <span className={styles.doneStripLine}>{line}</span>}
      </span>
    </section>
  );
}
