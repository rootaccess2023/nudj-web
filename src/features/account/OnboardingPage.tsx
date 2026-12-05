import { useState, type FormEvent, type ReactNode } from 'react';
import { useNavigate } from 'react-router';

import { useAuth } from '@/auth/auth';
import { StagePill } from '@/components/bits';
import { focusFirstInvalid } from '@/components/forms';
import { Logo } from '@/components/Logo';
import { useTitle } from '@/components/useTitle';
import type { User } from '@/types/auth';
import { errorMessage, fieldMessage, useAccountApi } from './api';
import { FlagIcon } from './icons';
import { GOAL_PRESETS } from './model';
import { GoalStepper, radioKeys, radioTab } from './parts';
import styles from './Onboarding.module.css';

const STEPS = [
  { title: 'Track your applications', body: 'Keep every job application in one place.', Art: ApplicationsArt },
  { title: 'Know what to do next', body: 'Nudj highlights follow-ups, interviews, deadlines, and next actions.', Art: NudgeArt },
  { title: 'Keep moving forward', body: 'Stay focused on the applications that need your attention.', Art: UpcomingArt },
];

type Stage = 'intro' | 'name' | 'goal';

/**
 * The app's onboarding: the intro, then your name (email sign-ups have none), then a weekly goal,
 * then Today. A goal already saved (e.g. on the phone) skips that step. Skip skips the intro only.
 * One row of dots runs through every step; Back goes to the one before.
 */
export function OnboardingPage() {
  const { user } = useAuth();
  useTitle('Welcome');
  return user ? <Flow user={user} /> : <div className={styles.screen} />;
}

function Flow({ user }: { user: User }) {
  const navigate = useNavigate();
  // Which steps this account needs, decided once: saving the name mustn't drop the step you're on.
  const [stages] = useState<Stage[]>(() => [
    'intro',
    ...(!user.first_name?.trim() ? (['name'] as const) : []),
    ...(user.weekly_goal == null ? (['goal'] as const) : []),
  ]);
  const [at, setAt] = useState(0);
  const [slide, setSlide] = useState(0);
  const stage = stages[at];
  const lastSlide = slide === STEPS.length - 1;
  const total = STEPS.length + stages.length - 1;
  const position = stage === 'intro' ? slide : STEPS.length + at - 1;

  const next = () => (at + 1 < stages.length ? setAt(at + 1) : navigate('/', { replace: true }));
  const back = stage === 'intro' ? (slide > 0 ? () => setSlide(slide - 1) : null) : () => setAt(at - 1);

  return (
    <div className={styles.screen}>
      <div className={styles.column} data-wide={stage === 'intro' || undefined}>
        <div className={styles.topBar}>
          {back ? (
            <button type="button" className={styles.textButton} aria-label="Back to previous step" onClick={back}>Back</button>
          ) : <span className={styles.spacer} />}
          <Logo />
          {stage === 'intro' && !lastSlide ? (
            <button type="button" className={styles.textButton} aria-label="Skip introduction" onClick={next}>Skip</button>
          ) : <span className={styles.spacer} />}
        </div>
        {stage === 'intro' && (
          <Introduction index={slide} footer={
            <Footer position={position} total={total}>
              <button type="button" className={`btn btn-primary ${styles.cta}`} onClick={() => (lastSlide ? next() : setSlide(slide + 1))}>
                {lastSlide ? 'Get started' : 'Next'}
              </button>
            </Footer>
          } />
        )}
        {stage === 'name' && <NameStep onDone={next} footer={(cta) => <Footer position={position} total={total}>{cta}</Footer>} />}
        {stage === 'goal' && <GoalStep onDone={next} footer={(cta) => <Footer position={position} total={total}>{cta}</Footer>} />}
      </div>
    </div>
  );
}

function Footer({ position, total, children }: { position: number; total: number; children: ReactNode }) {
  return (
    <div className={styles.footer}>
      <div className={styles.dots} role="img" aria-label={`Step ${position + 1} of ${total}`}>
        {Array.from({ length: total }, (_, i) => <span key={i} data-active={i === position || undefined} />)}
      </div>
      {children}
    </div>
  );
}

function Introduction({ index, footer }: { index: number; footer: ReactNode }) {
  const step = STEPS[index];
  return (
    <div className={styles.intro}>
      <div key={index} className={styles.step} aria-live="polite">
        <div className={styles.art} aria-hidden="true"><step.Art /></div>
        <div className={styles.copy}>
          <h1>{step.title}</h1>
          <p>{step.body}</p>
        </div>
      </div>
      {footer}
    </div>
  );
}

function NameStep({ onDone, footer }: { onDone: () => void; footer: (cta: ReactNode) => ReactNode }) {
  const { user } = useAuth();
  const { updateMe } = useAccountApi();
  const [first, setFirst] = useState(user?.first_name ?? '');
  const [last, setLast] = useState(user?.last_name ?? '');
  const [error, setError] = useState<string>();
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    setFormError(null);
    if (!first.trim()) {
      setError('Enter your first name.');
      return focusFirstInvalid(form);
    }
    setBusy(true);
    try {
      await updateMe({ first_name: first.trim(), last_name: last.trim() });
      onDone();
    } catch (caught) {
      const field = fieldMessage(caught, 'first_name', 'First name');
      if (field) {
        setError(field);
        focusFirstInvalid(form);
      } else setFormError(errorMessage(caught));
      setBusy(false);
    }
  }

  return (
    <form className={styles.form} onSubmit={submit} noValidate>
      <div className={styles.copy}>
        <h1>What’s your name?</h1>
        <p>So Nudj knows what to call you.</p>
      </div>
      {formError && <p className="form-error" role="alert">{formError}</p>}
      <div className="field">
        <label htmlFor="first-name">First name</label>
        <input id="first-name" className="input" autoComplete="given-name" autoFocus value={first}
          aria-invalid={!!error || undefined} aria-describedby={error ? 'first-name-error' : undefined}
          onChange={(e) => { setFirst(e.target.value); setError(undefined); }} />
        {error && <p className="field-error" id="first-name-error">{error}</p>}
      </div>
      <div className="field">
        <label htmlFor="last-name">Last name (optional)</label>
        <input id="last-name" className="input" autoComplete="family-name" value={last} onChange={(e) => setLast(e.target.value)} />
      </div>
      {footer(<button type="submit" className={`btn btn-primary ${styles.cta}`} disabled={busy}>{busy ? 'Saving…' : 'Continue'}</button>)}
    </form>
  );
}

function GoalStep({ onDone, footer }: { onDone: () => void; footer: (cta: ReactNode) => ReactNode }) {
  const { user } = useAuth();
  const { updateMe } = useAccountApi();
  const [target, setTarget] = useState(user?.weekly_goal ?? 5);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const picked = GOAL_PRESETS.some((p) => p.target === target);

  async function save() {
    setBusy(true);
    setError(null);
    try {
      await updateMe({ weekly_goal: target, weekly_goal_paused: user?.weekly_goal_paused ?? false });
      onDone();
    } catch (caught) {
      setError(errorMessage(caught));
      setBusy(false);
    }
  }

  return (
    <div className={styles.form}>
      <span className={styles.goalIcon}><FlagIcon size={26} /></span>
      <div className={styles.copy}>
        <h1>Set a weekly goal</h1>
        <p>How many applications do you want to send each week? Most people start with 3 to 5.</p>
      </div>
      <div className={styles.stepper}>
        <GoalStepper large value={target} onChange={setTarget} />
        <p>applications a week</p>
      </div>
      <div className={styles.quick} role="radiogroup" aria-label="Quick picks" onKeyDown={radioKeys}>
        {GOAL_PRESETS.map((p, i) => (
          <button key={p.target} type="button" role="radio" aria-checked={p.target === target} tabIndex={radioTab(p.target === target, i, !picked)}
            onClick={() => setTarget(p.target)}>
            <strong>{p.target}</strong>
            <span>{p.label}</span>
          </button>
        ))}
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}
      {footer(
        <div className={styles.ctas}>
          <button type="button" className={`btn btn-primary ${styles.cta}`} disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Set goal'}</button>
          <button type="button" className={styles.textButton} disabled={busy} onClick={onDone}>Not now</button>
          <p className={styles.small}>You can change or pause this anytime in Profile.</p>
        </div>,
      )}
    </div>
  );
}

/* Decorative mock-ups of the app's own cards. */

/** A card's text as grey bars; with a title, the first line is a real word. */
function Lines({ widths, title }: { widths: string[]; title?: string }) {
  return (
    <span className={styles.lines}>
      {widths.map((w, i) =>
        i === 0 && title ? <strong key={i}>{title}</strong> : <span key={i} data-strong={i === 0 || undefined} style={{ width: w }} />,
      )}
    </span>
  );
}

function ApplicationsArt() {
  return (
    <div className={styles.stack}>
      <div className={`${styles.mock} ${styles.behind}`}>
        <div className={styles.mockRow}><Lines widths={['55%', '40%']} title="Northwind" /><StagePill stage="applied" /></div>
      </div>
      <div className={styles.mock}>
        <div className={styles.mockRow}><Lines widths={['65%', '45%']} title="Acme Co" /><StagePill stage="interview" /></div>
        <div className={styles.nextAction}><span className={styles.arrow}>→</span><Lines widths={['50%']} title="Prep for Thursday" /></div>
      </div>
    </div>
  );
}

function NudgeArt() {
  return (
    <div className={`${styles.mock} ${styles.nudge}`}>
      <span className="label">Acme Co</span>
      <strong>Follow up on your application</strong>
      <span className="muted">Applied 7 days ago</span>
      <span className={styles.nudgeButton}>Add update →</span>
    </div>
  );
}

function UpcomingArt() {
  const today = new Date();
  const days = [1, 2, 4].map((n) => new Date(today.getFullYear(), today.getMonth(), today.getDate() + n));
  const events = ['Interview', 'Follow up', 'Deadline'];
  return (
    <div className={styles.mock}>
      {days.map((d, i) => (
        <div key={i} className={styles.event}>
          <span className={styles.date}>
            <small>{d.toLocaleDateString(undefined, { weekday: 'short' })}</small>
            <strong>{d.getDate()}</strong>
          </span>
          <Lines widths={['', '35%']} title={events[i]} />
        </div>
      ))}
    </div>
  );
}
