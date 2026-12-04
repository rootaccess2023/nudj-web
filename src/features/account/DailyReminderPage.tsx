import { useState } from 'react';

import { useAuth } from '@/auth/auth';
import { Skeleton } from '@/components/bits';
import { useTitle } from '@/components/useTitle';
import type { SearchStatus } from '@/types/shared';
import { errorMessage, useAccountApi } from './api';
import { MinusIcon, PauseIcon, PhoneIcon, PlusIcon } from './icons';
import { FIRST_HOUR, LAST_HOUR, REMINDER_TYPES, STATUS_TOAST, formatHour, reminderHour, reminderOn, statusOf } from './model';
import { BackLink, SavedTick, Switch, useSavedFlash } from './parts';
import { showToast } from './toast';
import styles from './account.module.css';

/**
 * Reminders: the hour the daily one goes out and what it covers, saved to the account as they're changed.
 * Whether reminders are on is per phone in the app (notification permission), so the web says where to turn them on.
 */
export function DailyReminderPage() {
  const { user } = useAuth();
  const { updateMe } = useAccountApi();
  const [error, setError] = useState<string | null>(null);
  const [saved, flashSaved] = useSavedFlash();
  useTitle('Reminders');

  function save(changes: Parameters<typeof updateMe>[0]) {
    setError(null);
    return updateMe(changes).then(flashSaved, (e) => {
      setError(errorMessage(e));
      throw e;
    });
  }

  /** Paused search turns reminders off: set it back to Looking from here, with Undo. */
  function resumeSearch(from: SearchStatus) {
    save({ search_status: 'actively_looking' })
      .then(() =>
        showToast(STATUS_TOAST.actively_looking, { label: 'Undo', onClick: () => save({ search_status: from }).catch(() => {}) }),
      )
      .catch(() => {});
  }

  if (!user) return <div className={`page ${styles.narrow}`}><Skeleton height={300} /></div>;
  const hour = reminderHour(user);
  const paused = statusOf(user) === 'not_looking';

  return (
    <div className={`page ${styles.narrow}`}>
      <BackLink />
      <header>
        <h1 className="page-title">Reminders</h1>
        <p className="page-sub" style={{ margin: '4px 0 0' }}>At most one notification a day, only when something needs you.</p>
      </header>

      {paused ? (
        <div className={`${styles.note} ${styles.noteWarning}`}>
          <PauseIcon />
          <span className={styles.noteBody}>
            <span><strong>Off while your search is paused.</strong> Set your search back to Looking to get them again.</span>
            <button type="button" className="btn btn-primary" onClick={() => resumeSearch(statusOf(user))}>Resume search</button>
          </span>
        </div>
      ) : (
        <div className={styles.note}>
          <PhoneIcon />
          <span>Reminders come to your phone from the Nudj app. Turn them on or off there; the time and what they cover are saved to your account.</span>
        </div>
      )}

      <section className={`section ${paused ? styles.dimmed : ''}`} aria-labelledby="time">
        <h2 id="time" className="label">Time <SavedTick show={saved} /></h2>
        <div className="card">
          <div className={styles.hourRow}>
            <span className="row-title">Daily at</span>
            <div className={styles.hour}>
              <button type="button" className={styles.round} aria-label="Earlier" disabled={paused || hour <= FIRST_HOUR} onClick={() => save({ reminder_hour: hour - 1 }).catch(() => {})}>
                <MinusIcon />
              </button>
              <output aria-live="polite" aria-label="Reminder time">{formatHour(hour)}</output>
              <button type="button" className={styles.round} aria-label="Later" disabled={paused || hour >= LAST_HOUR} onClick={() => save({ reminder_hour: hour + 1 }).catch(() => {})}>
                <PlusIcon />
              </button>
            </div>
          </div>
        </div>
      </section>

      <section className={`section ${paused ? styles.dimmed : ''}`} aria-labelledby="about">
        <h2 id="about" className="label">{paused ? 'Remind me about (saved for when you resume)' : 'Remind me about'}</h2>
        <div className="card">
          {REMINDER_TYPES.map((type) => (
            <label key={type.key} className={styles.toggleRow}>
              <span className="row-main">
                <span className="row-title">{type.title}</span>
                <span className="row-sub">{type.description}</span>
                {paused && reminderOn(user, type.key) && <span className={`row-sub ${styles.resumeOn}`}>On when you resume</span>}
              </span>
              <Switch label={type.title} checked={reminderOn(user, type.key)} disabled={paused} onChange={(on) => save({ [type.key]: on }).catch(() => {})} />
            </label>
          ))}
        </div>
      </section>
      {error && <p className="form-error" role="alert">{error}</p>}
    </div>
  );
}
