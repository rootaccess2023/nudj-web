import { useRef, type KeyboardEvent } from 'react';

import styles from './messages.module.css';

export type ChipOption<T> = { value: T; label: string; disabled?: boolean };

/**
 * One choice from a row of chips: a radiogroup with a roving tabindex, so Tab
 * enters and leaves the group and the arrow keys move (and choose) within it.
 */
export function ChipRadios<T>({
  label,
  options,
  value,
  onChange,
  same = (a, b) => a === b,
  errorId,
  className = '',
}: {
  label: string;
  /** Extra layout for the group (e.g. the snooze times' grid). */
  className?: string;
  /** The id of the group's field-error, when nothing was chosen and it's needed. */
  errorId?: string;
  options: ChipOption<T>[];
  value: T | null;
  onChange: (value: T) => void;
  same?: (a: T, b: T) => boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const checked = options.findIndex((o) => value !== null && same(o.value, value) && !o.disabled);
  const tabStop = checked >= 0 ? checked : options.findIndex((o) => !o.disabled);

  function onKeyDown(e: KeyboardEvent, index: number) {
    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    const edge = e.key === 'Home' ? 0 : e.key === 'End' ? options.length - 1 : -1;
    if (!step && edge < 0) return;
    e.preventDefault();
    const n = options.length;
    const all = [...Array(n).keys()];
    // The order to try: onwards from here (wrapping), or from either end.
    const order = step ? all.slice(1).map((k) => (index + step * k + n) % n) : edge === 0 ? all : all.reverse();
    const next = order.find((i) => !options[i].disabled);
    if (next === undefined) return;
    onChange(options[next].value);
    ref.current?.querySelectorAll<HTMLButtonElement>('[role=radio]')[next]?.focus();
  }

  return (
    <div ref={ref} className={`${styles.chips} ${className}`} role="radiogroup" aria-label={label} aria-invalid={errorId ? true : undefined} aria-describedby={errorId}>
      {options.map((o, i) => (
        <button
          key={i}
          type="button"
          role="radio"
          aria-checked={i === checked}
          tabIndex={i === tabStop ? 0 : -1}
          disabled={o.disabled}
          className={styles.chip}
          onClick={() => onChange(o.value)}
          onKeyDown={(e) => onKeyDown(e, i)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}
