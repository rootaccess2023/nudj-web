import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';

import { keys } from '@/api/queries';
import { useAuth } from '@/auth/auth';
import { updateMe } from './api';
import { showToast } from './toast';
import styles from './today.module.css';

type StepKey = 'application' | 'share' | 'goal' | 'reminders';
type Step = { key: StepKey; title: string; caption: string; done: boolean; skipped: boolean };

/** Steps that can be put off with "Not now". The first application can't: it's what Nudj is for. */
const SKIPPABLE: StepKey[] = ['share', 'goal', 'reminders'];
/** How long the finished card stays to be read (it can be dismissed sooner). */
const FINISHED_PAUSE_MS = 6000;
const FADE_MS = 450;

/** Kept in this browser for each account, like the app keeps it on the phone: steps put off, and Share jobs opened. */
type Local = { skipped: StepKey[]; shareJobsSeen: boolean };
const storageKey = (user: string) => `nudj:get-started:v2:${user}`;

function readLocal(user: string): Local {
  try {
    const parsed = JSON.parse(localStorage.getItem(storageKey(user)) ?? '{}') as Partial<Local>;
    return { skipped: Array.isArray(parsed.skipped) ? parsed.skipped : [], shareJobsSeen: parsed.shareJobsSeen === true };
  } catch {
    return { skipped: [], shareJobsSeen: false };
  }
}

function useLocal(user: string) {
  const [local, setLocal] = useState(() => readLocal(user));
  const change = (next: Local) => {
    setLocal(next);
    try {
      localStorage.setItem(storageKey(user), JSON.stringify(next));
    } catch {
      /* private mode: kept until reload */
    }
  };
  return [local, change] as const;
}

/**
 * When "Add application" opened the Add dialog: once the application is in and the dialog has closed,
 * focus goes to the next step's button (Today may remount this card meanwhile, so it's kept out here).
 */
let focusAfterAdd = 0;
const markAddStarted = () => (focusAfterAdd = Date.now());
const FOCUS_AFTER_ADD_MS = 120_000;

/** Reminders on the web are the browser's notifications for this site. */
const notificationPermission = () => (typeof Notification === 'undefined' ? 'unsupported' : Notification.permission);

/**
 * Today's Get started checklist (nudj-expo get-started.tsx): the four steps on a
 * numbered rail, the current one highlighted with its button and, but for the
 * first application, "Not now". Done steps are ticked; later ones can be done
 * early. Once every step is done or put off it says "You're all set" (or "Setup
 * done for now" when some were put off, with a toast saying where they live), fades,
 * and the finish is saved on the account so it never comes back. `note` is a line
 * under the title (the day's news while setup leads).
 */
export function FinishSetupCard({ hasApplication, outlined, note = null }: { hasApplication: boolean; outlined: boolean; note?: string | null }) {
  const { user } = useAuth();
  const client = useQueryClient();
  const navigate = useNavigate();
  const location = useLocation();
  const [local, setLocal] = useLocal(user?.slug ?? 'anon');
  const [permission, setPermission] = useState(notificationPermission);
  const [howToAllow, setHowToAllow] = useState(false);
  const goalOn = user?.weekly_goal != null && !user.weekly_goal_paused;

  const steps: Step[] = (
    [
      { key: 'application', title: 'Add your first application', caption: hasApplication ? 'Added' : 'Company and role is enough', done: hasApplication },
      { key: 'share', title: 'Check out Share jobs to Nudj', caption: local.shareJobsSeen ? 'Opened' : 'Save jobs from LinkedIn or your browser', done: local.shareJobsSeen },
      { key: 'goal', title: 'Set a weekly goal', caption: goalOn ? `${user?.weekly_goal} a week` : 'Track a steady pace', done: goalOn },
      {
        key: 'reminders',
        title: 'Turn on reminders',
        caption:
          permission === 'granted' ? 'On' : permission === 'denied' ? 'Notifications are blocked for this site' : 'So Nudj can nudge you',
        done: permission === 'granted',
      },
    ] as const
  ).map((step) => ({ ...step, skipped: !step.done && local.skipped.includes(step.key) }));

  const finished = steps.every((step) => step.done || step.skipped);
  const current = steps.find((step) => !step.done && !step.skipped);
  const doneCount = steps.filter((step) => step.done).length;
  const skippedCount = steps.filter((step) => step.skipped).length;
  const countLabel = `${doneCount} of ${steps.length} done${skippedCount > 0 ? ` · ${skippedCount} skipped` : ''}`;
  // Where the steps put off live once the card has gone.
  const skippedTools = steps.some((step) => step.skipped && (step.key === 'share' || step.key === 'goal'));
  const skippedReminders = steps.some((step) => step.skipped && step.key === 'reminders');
  const later =
    skippedCount === 0
      ? null
      : skippedTools
        ? { message: skippedReminders ? 'Finish setup any time in Tools or Profile' : 'Finish setup any time in Tools', label: 'Open Tools', to: '/tools' }
        : { message: 'Turn on reminders any time in Profile', label: 'Open Profile', to: '/profile' };
  const laterRef = useRef(later);
  useEffect(() => {
    laterRef.current = later;
  });

  const [leaving, setLeaving] = useState(false);
  const [gone, setGone] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const recorded = useRef(false);
  useEffect(() => {
    if (!finished || recorded.current) return;
    const pause = dismissed ? 0 : FINISHED_PAUSE_MS;
    const fade = setTimeout(() => setLeaving(true), pause);
    const done = setTimeout(() => {
      recorded.current = true;
      setGone(true);
      const where = laterRef.current;
      if (where) showToast(where.message, { label: where.label, onClick: () => navigate(where.to) });
      // Not saved (offline): it's tried again next time Today opens.
      updateMe({ get_started_completed: true })
        .then((saved) => client.setQueryData(keys.me, saved))
        .catch(() => {});
    }, pause + FADE_MS);
    return () => {
      clearTimeout(fade);
      clearTimeout(done);
    };
  }, [finished, dismissed, client, navigate]);

  // After "Not now", focus moves to the next step's button (or the finished card's title).
  const currentButton = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const moveFocus = useRef(false);
  useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    (currentButton.current ?? heading.current)?.focus();
  }, [current?.key]);

  // Back from the Add dialog with the application added: focus the step that's now current, not the toast.
  useEffect(() => {
    if (!focusAfterAdd || !current || current.key === 'application') return;
    if (Date.now() - focusAfterAdd > FOCUS_AFTER_ADD_MS) {
      focusAfterAdd = 0;
      return;
    }
    let tries = 0;
    const timer = setInterval(() => {
      tries += 1;
      if (document.querySelector('dialog[open]') && tries < 30) return;
      clearInterval(timer);
      focusAfterAdd = 0;
      // Only if nothing else has taken focus (it fell to the page, or the toast picked it up).
      const active = document.activeElement;
      if (!active || active === document.body || active.id === 'main' || active.closest('[popover]')) currentButton.current?.focus();
    }, 100);
    return () => clearInterval(timer);
  }, [current?.key]);

  if (gone) return null;

  function act(step: Step) {
    // From Today, the Add dialog comes back here with a "… added" toast.
    if (step.key === 'application') {
      markAddStarted();
      navigate('/applications/new', { state: { background: location, returnTo: '/' } });
    } else if (step.key === 'share') {
      setLocal({ ...local, shareJobsSeen: true });
      navigate('/tools/share-jobs');
    } else if (step.key === 'goal') navigate('/tools/weekly-goal');
    else if (permission === 'denied') setHowToAllow(!howToAllow);
    else if (typeof Notification !== 'undefined') Notification.requestPermission().then(setPermission, () => {});
  }

  const howTo = permission === 'denied' && howToAllow && (
    <span className={styles.howTo} id="how-to-allow">
      Click the icon to the left of the address bar, open Site settings or Permissions, and set Notifications to Allow. Then reload this page.
      <button
        type="button"
        className={`${styles.notNow} ${styles.howToClose}`}
        onClick={(event) => {
          // Back to the step's own button, which opened this.
          const opener = event.currentTarget.closest('li')?.querySelector<HTMLButtonElement>('button[aria-expanded]');
          setHowToAllow(false);
          opener?.focus();
        }}>
        Got it
      </button>
    </span>
  );

  const label = (key: StepKey) =>
    ({ application: 'Add application', share: 'Open', goal: 'Set a goal', reminders: permission === 'denied' ? 'How to allow' : 'Turn on' })[key];

  return (
    <section className={`${styles.setup} ${leaving ? styles.leaving : ''}`} aria-labelledby="get-started">
      <div className={styles.setupHead}>
        <h3 id="get-started" className={styles.setupTitle} ref={heading} tabIndex={-1}>
          {finished ? (skippedCount > 0 ? 'Setup done for now' : 'You’re all set') : 'Get started'}
        </h3>
        <span className={styles.setupCount}>{countLabel}</span>
        {finished && (
          <button type="button" className={styles.notNow} onClick={() => setDismissed(true)}>
            Dismiss
          </button>
        )}
      </div>
      {note && <p className={styles.setupNote}>{note}</p>}
      <ol className={styles.steps}>
        {steps.map((step, index) => {
          const isCurrent = step === current;
          // The reminders how-to open on a later step makes that the step in hand (the only one ringed).
          const inHand = !finished && howTo ? step.key === 'reminders' : isCurrent;
          const last = index === steps.length - 1;
          const caption = step.skipped ? (finished ? 'Skipped' : 'Skipped. You can still open it here.') : step.caption;
          const marker = (
            <span className={styles.rail} aria-hidden="true">
              <span className={`${styles.dot} ${step.done ? styles.dotDone : ''} ${inHand ? styles.dotCurrent : ''} ${step.skipped ? styles.dotSkipped : ''}`}>
                {step.done ? (
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth={3.5} strokeLinecap="round" strokeLinejoin="round">
                    <path d="m5 12.5 4.5 4.5L19 7.5" />
                  </svg>
                ) : step.skipped ? (
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
                    <path d="M5 12h12M13 7l5 5-5 5" />
                  </svg>
                ) : (
                  index + 1
                )}
              </span>
              {!last && <span className={`${styles.line} ${step.done ? styles.lineDone : ''}`} />}
            </span>
          );
          if (isCurrent) {
            return (
              <li key={step.key} className={styles.step}>
                {marker}
                <div className={`${styles.stepBody} ${styles.stepCurrent}`}>
                  <span className={styles.stepTitle}>{step.title}</span>
                  <span className={styles.stepCaption}>{caption}</span>
                  {step.key === 'reminders' && howTo}
                  <span className={styles.stepActions}>
                    <button
                      ref={currentButton}
                      type="button"
                      className={`${styles.stepButton} ${outlined ? styles.stepButtonOutlined : ''}`}
                      aria-expanded={step.key === 'reminders' && permission === 'denied' ? howToAllow : undefined}
                      onClick={() => act(step)}>
                      {label(step.key)}
                    </button>
                    {SKIPPABLE.includes(step.key) && (
                      <button type="button" className={styles.notNow} onClick={() => {
                          moveFocus.current = true;
                          setLocal({ ...local, skipped: [...local.skipped, step.key] });
                        }} aria-label={`Not now: ${step.title}`}>
                        Not now
                      </button>
                    )}
                  </span>
                </div>
              </li>
            );
          }
          // Done steps (only the goal can still change) and later or skipped steps can be done now.
          const tappable = !finished && (!step.done || step.key === 'goal');
          return (
            <li key={step.key} className={styles.step}>
              {marker}
              <div className={styles.stepBodyWrap}>
                <button
                  type="button"
                  className={styles.stepBody}
                  disabled={!tappable}
                  aria-expanded={step.key === 'reminders' && permission === 'denied' ? howToAllow : undefined}
                  onClick={() => act(step)}>
                  <span className={`${styles.stepTitle} ${step.done || step.skipped ? styles.stepMuted : ''}`}>{step.title}</span>
                  <span className={styles.stepCaption}>{caption}</span>
                </button>
                {step.key === 'reminders' && !finished && howTo}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
