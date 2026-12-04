import { createContext, useContext, type KeyboardEvent, type ReactNode } from 'react';
import { Link, Outlet } from 'react-router';

import { CompanyMark } from '@/components/bits';
import { showToast } from '@/components/Toast';
import { BackIcon, ChevronIcon, CloseIcon } from '@/components/icons';
import { timeOfDay, type TimeOfDay } from './lib/dates';
import styles from './tools.module.css';

/* ---------- Scenes ---------- */

/**
 * Each tool's scene is the app's own drawing, captured at each time of day (src/assets/auth).
 * `sky` fills behind the picture where a wide hero shows more than it has.
 */
export type SceneId = 'ghosted' | 'followups' | 'interviews' | 'share' | 'goal' | 'tidy' | 'search';
const PICTURES = import.meta.glob<string>('../../assets/auth/*.webp', { eager: true, query: '?url', import: 'default' });
const SKY: Record<SceneId, Record<TimeOfDay, string>> = {
  ghosted: { morning: '#E2EDE6', afternoon: '#D7EDF1', evening: '#DFA58D', night: '#2B5349' },
  followups: { morning: '#F6D2BA', afternoon: '#F2C7AC', evening: '#D7988C', night: '#6E3D38' },
  interviews: { morning: '#5F6CB0', afternoon: '#5768B2', evening: '#4A3D86', night: '#2E3A80' },
  share: { morning: '#99C2CA', afternoon: '#91BCC6', evening: '#9A95B1', night: '#3A4962' },
  goal: { morning: '#CCE2E2', afternoon: '#C0E2EC', evening: '#9F95A4', night: '#29423C' },
  tidy: { morning: '#DFC399', afternoon: '#DBBD90', evening: '#C29A91', night: '#453B32' },
  search: { morning: '#DCEAE5', afternoon: '#D0EAEF', evening: '#CFA193', night: '#294E45' },
};

export function scenePicture(id: SceneId, tod: TimeOfDay = timeOfDay()) {
  return PICTURES[`../../assets/auth/${id}-${tod}.webp`];
}

/**
 * A tool's header: its scene, with the label, the headline and a line over it
 * (the app's hero, as a wide card). `focus` keeps the scene's subject in view when cropped.
 */
export function ToolHero({
  scene,
  focus = '70% 60%',
  label,
  headline,
  line,
  children,
  busy,
  dim,
  art,
  artClass,
  stack,
}: {
  scene: SceneId;
  focus?: string;
  label?: ReactNode;
  headline?: ReactNode;
  line?: ReactNode;
  /** The hero's action or status: right of the words on a wide screen, under them on a phone. */
  children?: ReactNode;
  busy?: boolean;
  /** Dims the picture (loading and error states), so the words read on any scene. */
  dim?: boolean;
  /** Another drawing of the scene (Ghosted with no ghosts), and a class to crop it. */
  art?: string;
  artClass?: string;
  /** Status under the words on every screen, not at the right (where it can land on the art). */
  stack?: boolean;
}) {
  const tod = timeOfDay();
  return (
    <div className={`${styles.hero} ${dim ? styles.heroDim : ''} ${stack ? styles.heroStack : ''}`} data-scene={scene} style={{ background: SKY[scene][tod] }} aria-busy={busy || undefined}>
      <img src={art ?? scenePicture(scene, tod)} alt="" className={`${styles.heroArt} ${artClass ?? ''}`} style={{ objectPosition: focus }} />
      <span className={styles.heroShade} aria-hidden="true" />
      <div className={styles.heroText}>
        {label && <p className={styles.heroLabel}>{label}</p>}
        {headline && <h2 className={styles.heroHeadline}>{headline}</h2>}
        {line && <p className={styles.heroLine}>{line}</p>}
      </div>
      {children && <div className={styles.heroSide}>{children}</div>}
    </div>
  );
}

/** Arrow keys, Home and End over a group's choices (`role`): focus moves and picks, as in a native radio group. */
function rovingKeys(role: 'radio' | 'tab') {
  return (e: KeyboardEvent<HTMLElement>) => {
    const delta: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
    if (!(e.key in delta) && e.key !== 'Home' && e.key !== 'End') return;
    const items = [...e.currentTarget.querySelectorAll<HTMLElement>(`[role="${role}"]:not(:disabled)`)];
    const at = items.indexOf(document.activeElement as HTMLElement);
    if (at < 0) return;
    e.preventDefault();
    const to = e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : (at + delta[e.key] + items.length) % items.length;
    items[to].focus();
    items[to].click();
  };
}

/**
 * For a radiogroup of buttons (role="radio"): Left/Up and Right/Down move to the previous or next
 * choice and pick it. Pair with a roving tabindex (radioTab), so Tab enters the group once.
 */
export const onRadioKeys = rovingKeys('radio');
/** The same for a tablist (role="tab"): arrows move between tabs and open them. */
export const onTabKeys = rovingKeys('tab');

/** The roving tabindex for choice `index` of a radiogroup whose checked choice is `checked` (-1: none, so the first). */
export const radioTab = (index: number, checked: number) => (index === Math.max(0, checked) ? 0 : -1);

/** The page's top: a way back, the tool's name, and an optional action on the right. */
export function ToolHead({ title, back = { to: '/tools', label: 'Tools' }, action }: { title: string; back?: { to: string; label: string }; action?: ReactNode }) {
  return (
    <header className={styles.head}>
      <div className={styles.headMain}>
        <Link to={back.to} className={styles.back}>
          <BackIcon size={16} /> {back.label}
        </Link>
        <h1 className="page-title">{title}</h1>
      </div>
      {action}
    </header>
  );
}

/* ---------- Rows and bits ---------- */

export function SectionHeader({ title, right }: { title: string; right?: ReactNode }) {
  return (
    <h2 className="label" style={{ alignItems: 'baseline' }}>
      {title}
      {right !== undefined && <span className={styles.sectionRight}>{right}</span>}
    </h2>
  );
}

/**
 * An application in a tool's list: letter tile, company (and a badge), role and a meta line,
 * and one trailing slot. With `to` the row opens it; trailing buttons stay their own.
 */
export function AppRow({
  company,
  role,
  meta,
  badge,
  trailing,
  to,
  onOpen,
  faded = false,
  small = false,
  highlight = false,
}: {
  company: string;
  role: string;
  meta?: ReactNode;
  badge?: ReactNode;
  trailing?: ReactNode;
  to?: string;
  onOpen?: () => void;
  faded?: boolean;
  small?: boolean;
  /** Just added: a soft green wash for a moment. */
  highlight?: boolean;
}) {
  const main = (
    <>
      <CompanyMark name={company} size={small ? 32 : 40} />
      <span className="row-main">
        <span className={styles.rowTitleLine}>
          <span className={`row-title ${faded ? styles.struck : ''}`}>{company}</span>
          {badge}
        </span>
        <span className="row-sub">{role}</span>
        {meta && <span className={styles.rowMeta}>{meta}</span>}
      </span>
    </>
  );
  return (
    <div className={`${styles.appRow} ${faded ? styles.faded : ''} ${highlight ? styles.fresh : ''}`}>
      {to ? (
        <Link to={to} className={styles.appRowMain}>
          {main}
        </Link>
      ) : onOpen ? (
        <button type="button" className={styles.appRowMain} onClick={onOpen}>
          {main}
        </button>
      ) : (
        <div className={styles.appRowMain}>{main}</div>
      )}
      {trailing}
    </div>
  );
}

/** A small rounded action at the end of a row ("Prepare", "Mark applied"). */
export function ActionPill({
  children,
  onClick,
  busy,
  disabled,
  label,
  tone = 'green',
}: {
  children: ReactNode;
  onClick: () => void;
  busy?: boolean;
  disabled?: boolean;
  label?: string;
  tone?: 'green' | 'plain';
}) {
  return (
    <button
      type="button"
      className={`${styles.pill} ${tone === 'plain' ? styles.pillPlain : ''}`}
      onClick={onClick}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      aria-label={label}>
      {busy ? '…' : children}
    </button>
  );
}

/**
 * Something to tick off: a round check, the title and a line, and an optional ✕ to dismiss.
 * `checked`: just ticked, shown in place (struck through) while its Undo is offered. `id` marks
 * the checkbox (data-tick-id), so a list can move focus to the next one.
 */
export function TickRow({
  title,
  meta,
  onTick,
  onDismiss,
  disabled,
  square,
  checked = false,
  leaving = false,
  id,
}: {
  title: string;
  meta?: string;
  onTick: () => void;
  onDismiss?: () => void;
  disabled?: boolean;
  square?: boolean;
  checked?: boolean;
  /** Fading out, on its way to the Done list. */
  leaving?: boolean;
  id?: string;
}) {
  return (
    <div className={`${styles.tickRow} ${leaving ? styles.tickLeaving : ''}`}>
      {/* The whole row ticks: the circle, the title and its line. */}
      <button type="button" role="checkbox" aria-checked={checked} data-tick-id={id} className={styles.tickButton} onClick={onTick} disabled={disabled}>
        <span className={`${styles.tick} ${square ? styles.tickSquare : ''} ${checked ? styles.tickOn : ''}`} aria-hidden="true">
          {checked && '✓'}
        </span>
        <span className="row-main">
          <span className={`${styles.tickTitle} ${checked ? styles.tickTitleDone : ''}`}>{title}</span>
          {meta && <span className={styles.rowMeta}>{meta}</span>}
        </span>
      </button>
      {onDismiss && (
        <button type="button" className={styles.dismiss} onClick={onDismiss} disabled={disabled} aria-label={`Dismiss: ${title}`}>
          <CloseIcon size={16} />
        </button>
      )}
    </div>
  );
}

/** A tappable row in a grouped card: title, a grey value and a chevron. */
export function ListRow({ title, right, onClick, to, leading }: { title: string; right: string; onClick?: () => void; to?: string; leading?: ReactNode }) {
  const inner = (
    <>
      {leading}
      <span className="row-main row-title">{title}</span>
      <span className="muted">{right}</span>
      <ChevronIcon className="chev" />
    </>
  );
  return to ? (
    <Link to={to} className="row" style={{ minHeight: 52 }}>
      {inner}
    </Link>
  ) : (
    <button type="button" className="row" style={{ minHeight: 52 }} onClick={onClick}>
      {inner}
    </button>
  );
}

export function Footnote({ children }: { children: ReactNode }) {
  return <p className={styles.footnote}>{children}</p>;
}

export function Notice({ children, tone = 'plain', action }: { children: ReactNode; tone?: 'plain' | 'green' | 'amber' | 'error'; action?: ReactNode }) {
  return (
    <div className={`${styles.notice} ${styles[`notice_${tone}`]}`} role={tone === 'error' ? 'alert' : undefined}>
      <span style={{ flex: 1 }}>{children}</span>
      {action}
    </div>
  );
}

/* ---------- Toasts ---------- */

type Toast = { message: string; tone?: 'error'; action?: { label: string; onClick: () => void } };
const ToastContext = createContext<(toast: Toast) => void>(showToast);

/** The app-wide toast (components/Toast). */
export const useToast = () => useContext(ToastContext);

/** Wraps the tools' pages. */
export function ToolsLayout() {
  return <Outlet />;
}
