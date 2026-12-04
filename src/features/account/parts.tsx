import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router';

import { BackIcon, ChevronIcon } from '@/components/icons';
import { CheckIcon, ExternalIcon, MinusIcon, PlusIcon } from './icons';
import { GOAL_MAX, GOAL_MIN, clampGoal } from './model';
import styles from './account.module.css';

type RowProps = {
  icon?: ReactNode;
  title: string;
  value?: ReactNode;
  trailing?: ReactNode;
  /** A route, an outside link (opens in a new tab), or a button. */
  to?: string;
  href?: string;
  onClick?: () => void;
  disabled?: boolean;
  chevron?: boolean;
  emphasis?: boolean;
};

/** A settings row, as the app's SettingsCard: line icon, title over value, then a chevron. */
export function SettingsRow({ icon, title, value, trailing, to, href, onClick, disabled, chevron = true, emphasis }: RowProps) {
  const body = (
    <>
      {icon && <span className={`${styles.rowIcon} ${emphasis ? styles.emphasis : ''}`}>{icon}</span>}
      <span className="row-main">
        <span className={`row-title ${emphasis ? styles.emphasis : ''}`}>{title}</span>
        {value && <span className="row-sub">{value}</span>}
      </span>
      {trailing}
      {href ? <ExternalIcon className="chev" /> : chevron && <ChevronIcon className="chev" />}
    </>
  );
  if (to) return <Link className="row" to={to}>{body}</Link>;
  if (href) return <a className="row" href={href} target={href.startsWith('mailto:') ? undefined : '_blank'} rel="noreferrer">{body}</a>;
  return (
    <button type="button" className="row" onClick={onClick} disabled={disabled}>
      {body}
    </button>
  );
}

/** Back to Profile (or `to`), telling Profile which row to focus again. */
export function BackLink({ to = '/profile', label = 'Profile' }: { to?: string; label?: string }) {
  const { pathname } = useLocation();
  return (
    <Link to={to} state={{ from: pathname }} className={styles.back}>
      <BackIcon size={18} /> {label}
    </Link>
  );
}

/** An on/off switch (a checkbox read as a switch). */
export function Switch({ checked, onChange, label, disabled }: { checked: boolean; onChange: (on: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <input
      type="checkbox"
      role="switch"
      className={styles.switch}
      checked={checked}
      disabled={disabled}
      aria-label={label}
      onChange={(e) => onChange(e.target.checked)}
    />
  );
}

/** − [number] + for the weekly goal (1–100); the number can be typed too. */
export function GoalStepper({ value, onChange, large }: { value: number; onChange: (n: number) => void; large?: boolean }) {
  return (
    <div className={large ? styles.stepperLarge : styles.stepper}>
      <button type="button" aria-label="Decrease weekly goal" disabled={value <= GOAL_MIN} onClick={() => onChange(clampGoal(value - 1))}>
        <MinusIcon />
      </button>
      <input
        inputMode="numeric"
        aria-label="Applications per week"
        value={value}
        maxLength={3}
        onFocus={(e) => e.target.select()}
        onChange={(e) => {
          const digits = e.target.value.replace(/\D/g, '');
          if (digits) onChange(clampGoal(Number(digits)));
        }}
      />
      <button type="button" aria-label="Increase weekly goal" disabled={value >= GOAL_MAX} onClick={() => onChange(clampGoal(value + 1))}>
        <PlusIcon />
      </button>
    </div>
  );
}

/* ---------- Radiogroups: one Tab stop, arrow keys move and select ---------- */

const STEPS: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

/** onKeyDown for a role="radiogroup" of role="radio" buttons: arrows, Home and End move focus and select. */
export function radioKeys(e: KeyboardEvent<HTMLElement>) {
  const radios = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]:not(:disabled)'));
  const at = radios.indexOf(document.activeElement as HTMLElement);
  if (at < 0) return;
  const to = e.key === 'Home' ? 0 : e.key === 'End' ? radios.length - 1 : STEPS[e.key] ? (at + STEPS[e.key] + radios.length) % radios.length : -1;
  if (to < 0) return;
  e.preventDefault();
  if (to === at) return;
  radios[to].focus();
  radios[to].click();
}

/** tabIndex for radio `index`: the checked one, or the first when none is. */
export const radioTab = (checked: boolean, index: number, noneChecked: boolean) => (checked || (noneChecked && index === 0) ? 0 : -1);

/** "Saved", shown for a moment after a change that saves as it's made. */
export function SavedTick({ show }: { show: boolean }) {
  return (
    <span className={styles.saved} role="status" aria-live="polite">
      {show && (
        <>
          <CheckIcon /> Saved
        </>
      )}
    </span>
  );
}

/** [shown, flash]: flash() shows "Saved" for two seconds. */
export function useSavedFlash() {
  const [shown, setShown] = useState(false);
  const timer = useRef<number>(undefined);
  const flash = useCallback(() => {
    setShown(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setShown(false), 2000);
  }, []);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return [shown, flash] as const;
}
