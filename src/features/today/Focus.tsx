import { useRef, type KeyboardEvent, type ReactNode } from 'react';
import { Link } from 'react-router';

import type { PrepProgress } from '@/types/shared';
import { DEBRIEF_ANSWERS, focusBadge, focusIconKind, focusMeta, prepBarLabel, prepSegments, type DebriefAnswer, type TodayItem } from './focus';
import { ToolIcon, type ToolIconKind } from './ToolIcon';
import styles from './today.module.css';

/** The mint card: the eyebrow (and a white pill on the right), then the content. */
function FocusFrame({ eyebrow, done, pill, pillTone, children }: { eyebrow: string; done?: boolean; pill?: string | null; pillTone?: 'overdue'; children: ReactNode }) {
  return (
    <section className={styles.focus} aria-label="Focus">
      <div className={styles.focusTop}>
        <span className={`${styles.eyebrow} ${done ? styles.eyebrowDone : ''}`}>
          {done ? <Tick size={13} /> : '✦ '}
          {eyebrow}
        </span>
        {pill && <span className={`${styles.badge} ${pillTone === 'overdue' ? styles.badgeOverdue : ''}`}>{pill}</span>}
      </div>
      {children}
    </section>
  );
}

const Tick = ({ size }: { size: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="m5 12.5 4.5 4.5L19 7.5" />
  </svg>
);

function FocusMiddle({ icon, title, children }: { icon: ToolIconKind; title: string; children?: ReactNode }) {
  return (
    <div className={styles.focusMiddle}>
      <ToolIcon kind={icon} size={56} surface="green" />
      <div className={styles.focusText}>
        <h3 className={styles.focusTitle}>{title}</h3>
        {children}
      </div>
    </div>
  );
}

/** A button-looking link, or a button. */
type Action = { label: string; to?: string; state?: unknown; onClick?: () => void; disabled?: boolean };

function Primary({ label, to, state, onClick }: Action) {
  return to ? (
    <Link to={to} state={state} className={styles.primary}>
      {label}
    </Link>
  ) : (
    <button type="button" className={styles.primary} onClick={onClick}>
      {label}
    </button>
  );
}

function Quiet({ label, to, onClick, disabled }: Action) {
  return to ? (
    <Link to={to} className={styles.quiet} onClick={onClick}>
      {label}
    </Link>
  ) : (
    <button type="button" className={styles.quiet} onClick={onClick} disabled={disabled}>
      {label}
    </button>
  );
}

/** The one thing to do now: what it is, why today, where it's done, and a quiet "Mark …". */
export function FocusCard({ item, primary, completeLabel, onComplete }: { item: TodayItem; primary: Action; completeLabel: string; onComplete: () => void }) {
  return (
    <FocusFrame eyebrow="FOCUS" pill={focusBadge(item)} pillTone={item.kind === 'overdue' ? 'overdue' : undefined}>
      <FocusMiddle icon={focusIconKind(item)} title={item.title}>
        <p className={styles.focusMeta}>{focusMeta(item)}</p>
      </FocusMiddle>
      <div className={styles.focusActions}>
        <Primary {...primary} />
        <Quiet label={completeLabel} onClick={onComplete} />
      </div>
    </FocusFrame>
  );
}

/** One segment per prep step and "4 of 7 steps" (or "Ready"). */
function PrepBar({ progress }: { progress: PrepProgress | null }) {
  const segments = prepSegments(progress);
  const done = segments.filter(Boolean).length;
  return (
    <div className={styles.barRow} role="progressbar" aria-valuemin={0} aria-valuemax={segments.length} aria-valuenow={done} aria-label="Interview prep">
      <span className={styles.bar}>
        {segments.map((filled, index) => (
          <span key={index} className={`${styles.segment} ${filled ? styles.segmentDone : ''}`} />
        ))}
      </span>
      <span className={`${styles.barLabel} ${progress?.ready ? styles.barLabelReady : ''}`}>{prepBarLabel(progress)}</span>
    </div>
  );
}

/** Prep for an interview within 48 hours: the prep bar, "Start / Continue / Review prep" and "I'm ready". */
export function PrepFocusCard({ item, meta, progress, primary, onReady }: { item: TodayItem; meta: string; progress: PrepProgress | null; primary: Action; onReady: () => void }) {
  const actions = useRef<HTMLDivElement>(null);
  return (
    <FocusFrame eyebrow={progress?.ready ? 'FOCUS · DONE' : 'FOCUS'} done={!!progress?.ready}>
      <FocusMiddle icon="interview" title={item.title}>
        <p className={styles.focusWhen}>{meta}</p>
      </FocusMiddle>
      <PrepBar progress={progress} />
      <div className={styles.focusActions} ref={actions}>
        <Primary {...primary} />
        {!progress?.ready && (
          <Quiet
            label="I'm ready"
            onClick={() => {
              // "I'm ready" goes once pressed; focus moves to the card's main action (it stays).
              actions.current?.querySelector<HTMLElement>('a, button')?.focus();
              onReady();
            }}
          />
        )}
      </div>
    </FocusFrame>
  );
}

/** An interview within the hour: "✦ STARTS IN 40 MIN", prep progress, "Join video call" and "Open notes". */
export function StartsSoonFocusCard({
  company,
  minutes,
  time,
  sub,
  progress,
  meetingUrl,
  notesTo,
}: {
  company: string;
  minutes: number;
  time: string;
  sub: string | null;
  progress: PrepProgress | null;
  meetingUrl: string | null;
  notesTo: string;
}) {
  const total = progress?.total ?? 0;
  const prepLine = progress?.ready
    ? total > 0
      ? `Prep ${total} of ${total} done.`
      : 'Prep done.'
    : total > 0
      ? `Prep ${progress?.done ?? 0} of ${total} done.`
      : 'Prep not started.';
  return (
    <FocusFrame eyebrow={`STARTS IN ${minutes} MIN`} pill={time}>
      <FocusMiddle icon="interview" title={`${company} interview`}>
        {sub && <p className={styles.focusMeta}>{sub}</p>}
      </FocusMiddle>
      {total > 0 ? <PrepBar progress={progress} /> : <p className={styles.focusMeta}>{prepLine}</p>}
      <div className={styles.focusActions}>
        {meetingUrl ? (
          <>
            <a className={styles.primary} href={meetingUrl} target="_blank" rel="noreferrer">
              Join video call
            </a>
            <Quiet label="Open notes" to={notesTo} />
          </>
        ) : (
          <Primary label="Open notes" to={notesTo} />
        )}
      </div>
    </FocusFrame>
  );
}

const DEBRIEF_SUB = 'A 10-second note now makes round 2 prep easier.';

/**
 * After an interview: "How did it go?" with three answers (a radio group: arrow keys move
 * and choose). The answer can be changed with another tap; the chosen one's tip shows under them.
 */
export function DebriefFocusCard({
  company,
  answer,
  notesTo,
  onAnswer,
}: {
  company: string;
  answer: DebriefAnswer | null;
  notesTo: string;
  /** `viaArrow`: moved to with the arrow keys (saved once the moving stops). */
  onAnswer: (answer: DebriefAnswer, viaArrow?: boolean) => void;
}) {
  const chosen = DEBRIEF_ANSWERS.find((option) => option.key === answer) ?? null;
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const focusIndex = chosen ? DEBRIEF_ANSWERS.indexOf(chosen) : 0;

  function onKeyDown(event: KeyboardEvent, index: number) {
    const step = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const next = (index + step + DEBRIEF_ANSWERS.length) % DEBRIEF_ANSWERS.length;
    buttons.current[next]?.focus();
    onAnswer(DEBRIEF_ANSWERS[next].key, true);
  }

  return (
    <FocusFrame eyebrow="JUST FINISHED" pill={company}>
      <FocusMiddle icon="interview" title="How did it go?">
        <p className={styles.focusMeta}>{DEBRIEF_SUB}</p>
      </FocusMiddle>
      <div className={styles.answers} role="radiogroup" aria-label="How did it go?">
        {DEBRIEF_ANSWERS.map((option, index) => (
          <button
            key={option.key}
            ref={(el) => {
              buttons.current[index] = el;
            }}
            type="button"
            role="radio"
            aria-checked={option.key === answer}
            tabIndex={index === focusIndex ? 0 : -1}
            className={`${styles.answer} ${option.key === answer ? styles.answerSelected : ''}`}
            onKeyDown={(event) => onKeyDown(event, index)}
            onClick={() => option.key !== answer && onAnswer(option.key)}>
            {option.label}
          </button>
        ))}
      </div>
      <p className={styles.tip} aria-live="polite">
        {chosen ? (
          <>
            <span className={styles.saved}>
              <Tick size={14} />
              Saved
            </span>{' '}
            {chosen.tip}
          </>
        ) : (
          <>
            Pick one. You can add more in your{' '}
            <Link to={notesTo} className={styles.tipLink}>
              {company} notes
            </Link>
            .
          </>
        )}
      </p>
    </FocusFrame>
  );
}

const QUIET_SUB = 'Nothing is due, so today is a good day to add to your week.';

/** Nothing due and nothing sent today: "Send one application". */
export function QuietFocusCard({ primary }: { primary: Action }) {
  return (
    <FocusFrame eyebrow="ONE THING TODAY">
      <FocusMiddle icon="goal" title="Send one application">
        <p className={styles.focusMeta}>{QUIET_SUB}</p>
      </FocusMiddle>
      <div className={styles.focusActions}>
        <Primary {...primary} />
        <Quiet label="Save jobs from your browser" to="/tools/share-jobs" />
      </div>
    </FocusFrame>
  );
}

/** No active applications: add one ("your first" only for an account that never had one). */
export function StartHereFocusCard({ again, primary }: { again: boolean; primary: Action }) {
  return (
    <FocusFrame eyebrow="FOCUS">
      <FocusMiddle icon="goal" title={again ? 'Add an application' : 'Add your first application'}>
        <p className={styles.focusMeta}>Paste a job link or type it in. Nudj plans what comes next.</p>
      </FocusMiddle>
      <div className={styles.focusActions}>
        <Primary {...primary} />
      </div>
    </FocusFrame>
  );
}
