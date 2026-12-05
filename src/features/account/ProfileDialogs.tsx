import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router';

import { useAuth } from '@/auth/auth';
import { PasswordField } from '@/components/AuthForm';
import { Dialog } from '@/components/Dialog';
import { focusFirstInvalid } from '@/components/forms';
import { useTitle } from '@/components/useTitle';
import { APP_STORE_URL } from '@/site';
import { ProfilePage } from '@/pages/Profile';
import type { User } from '@/types/auth';
import { errorMessage, fieldMessage, useAccountApi } from './api';
import { PauseIcon } from './icons';
import { GOAL_PRESETS, MIN_PASSWORD_LENGTH } from './model';
import { GoalStepper, SavedTick, radioKeys, radioTab, useSavedFlash } from './parts';
import { showToast } from './toast';
import styles from './account.module.css';

/*
 * Profile's sheets (profile/personal, email, password, add-password, weekly-goal) as dialogs over Profile.
 * Closing goes back to Profile; with unsaved changes it asks first, like the app's discard alert.
 */

/**
 * Back to Profile, telling it which row opened this dialog (its path), so Profile can put focus back on that row:
 * the route change re-mounts Profile, so the Dialog's own opener is gone by then.
 */
function useBackToProfile() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  return () => navigate('/profile', { replace: true, state: { from: pathname } });
}

/** close() goes back to Profile, asking "Discard changes?" first when there are edits; render `confirm` beside the dialog. */
function useClose(dirty: boolean, discard: string) {
  const [asking, setAsking] = useState(false);
  const leave = useBackToProfile();
  return {
    close: (force?: boolean) => (force || !dirty ? leave() : setAsking(true)),
    // Like ConfirmDialog, but "Keep editing": a plain Cancel here would read as leaving, like the form's own Cancel.
    confirm: asking ? (
      <Dialog
        title="Discard changes?"
        onClose={() => setAsking(false)}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setAsking(false)}>Keep editing</button>
            <button type="button" className="btn btn-primary" onClick={leave}>Discard</button>
          </>
        }>
        <p style={{ margin: 0 }} className="muted">{discard}</p>
      </Dialog>
    ) : null,
  };
}

/** Profile behind, the dialog over it. */
export function OverProfile({ children }: { children: ReactNode }) {
  return (
    <>
      <ProfilePage />
      {children}
    </>
  );
}

const validatePassword = (p: string) => (!p ? 'Enter a password.' : p.length < MIN_PASSWORD_LENGTH ? `Use at least ${MIN_PASSWORD_LENGTH} characters.` : undefined);

/** Selects a password field's text after a wrong-password error, so it can be retyped at once. */
const selectField = (id: string) => requestAnimationFrame(() => (document.getElementById(id) as HTMLInputElement | null)?.select());

function Footer({ form, label, busy, busyLabel, onCancel }: { form: string; label: string; busy: boolean; busyLabel: string; onCancel: () => void }) {
  return (
    <>
      <button type="button" className="btn btn-secondary" onClick={onCancel}>Cancel</button>
      <button type="submit" form={form} className="btn btn-primary" disabled={busy}>{busy ? busyLabel : label}</button>
    </>
  );
}

/* ---------- Name ---------- */

export function PersonalDialog() {
  const { user } = useAuth();
  useTitle('Name');
  // Opened from a link or a refresh, the user may still be loading: start the form with their name.
  return user ? <NameForm user={user} /> : null;
}

function NameForm({ user }: { user: User }) {
  const { updateMe } = useAccountApi();
  const initial = { first: user.first_name ?? '', last: user.last_name ?? '' };
  const [first, setFirst] = useState(initial.first);
  const [last, setLast] = useState(initial.last);
  const [errors, setErrors] = useState<{ first?: string; last?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const { close, confirm } = useClose(first !== initial.first || last !== initial.last, 'Your name changes won’t be saved.');

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    setFormError(null);
    if (!first.trim()) {
      setErrors({ first: 'Enter your first name.' });
      return focusFirstInvalid(form);
    }
    setSaving(true);
    try {
      await updateMe({ first_name: first.trim(), last_name: last.trim() });
      close(true);
      showToast('Name saved');
    } catch (error) {
      const next = { first: fieldMessage(error, 'first_name', 'First name'), last: fieldMessage(error, 'last_name', 'Last name') };
      setErrors(next);
      if (!next.first && !next.last) setFormError(errorMessage(error));
      else focusFirstInvalid(form);
      setSaving(false);
    }
  }

  return (
    <>
      <Dialog title="Name" onClose={() => close()} footer={<Footer form="name-form" label="Save" busy={saving} busyLabel="Saving…" onCancel={() => close()} />}>
        <form id="name-form" className={styles.form} onSubmit={save} noValidate>
          {formError && <p className="form-error" role="alert">{formError}</p>}
          <div className="field">
            <label htmlFor="first-name">First name</label>
            <input id="first-name" className="input" autoComplete="given-name" value={first} autoFocus
              aria-invalid={!!errors.first || undefined} aria-describedby={errors.first ? 'first-name-error' : undefined}
              onChange={(e) => { setFirst(e.target.value); setErrors((x) => ({ ...x, first: undefined })); }} />
            {errors.first && <p className="field-error" id="first-name-error">{errors.first}</p>}
          </div>
          <div className="field">
            <label htmlFor="last-name">Last name (optional)</label>
            <input id="last-name" className="input" autoComplete="family-name" value={last}
              aria-invalid={!!errors.last || undefined} aria-describedby={errors.last ? 'last-name-error' : undefined}
              onChange={(e) => { setLast(e.target.value); setErrors((x) => ({ ...x, last: undefined })); }} />
            {errors.last && <p className="field-error" id="last-name-error">{errors.last}</p>}
          </div>
        </form>
      </Dialog>
      {confirm}
    </>
  );
}

/* ---------- Email ---------- */

/** Nothing changes until the new address is confirmed with the link emailed to it. Password accounts only. */
export function EmailDialog() {
  const { user } = useAuth();
  const { changeEmail, cancelEmailChange, resendEmailChange } = useAccountApi();
  const [email, setEmail] = useState('');
  const [current, setCurrent] = useState('');
  const [errors, setErrors] = useState<{ email?: string; current?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [different, setDifferent] = useState(false);
  const [resending, setResending] = useState(false);
  // After a resend, "Sent ✓" stands in for the link for 30 seconds, so it isn't sent again and again.
  const [sent, setSent] = useState(false);
  const differentRef = useRef<HTMLButtonElement>(null);
  const { close, confirm } = useClose(!!(email || current), 'Your email stays the same.');
  useTitle('Change email');
  useEffect(() => {
    if (!sent) return;
    const timer = setTimeout(() => setSent(false), 30_000);
    return () => clearTimeout(timer);
  }, [sent]);
  if (user && !user.sign_in_methods?.includes('password')) return <Navigate to="/profile" replace />;
  const pending = user?.pending_email ?? null;
  // While a change waits for its link, the form stays tucked away behind "Use a different address".
  const showForm = !pending || different;

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const next = {
      email: !email.trim() ? 'Enter your email.' : !/.+@.+\..+/.test(email.trim()) ? 'Enter a valid email address.' : undefined,
      current: current ? undefined : 'Enter your current password.',
    };
    setErrors(next);
    setFormError(null);
    if (next.email || next.current) return focusFirstInvalid(form);
    setSaving(true);
    try {
      await changeEmail({ email: email.trim(), current_password: current });
      close(true);
      showToast(`Link sent to ${email.trim()}`);
    } catch (error) {
      const fields = { email: fieldMessage(error, 'email', 'Email'), current: fieldMessage(error, 'current_password', 'Current password') };
      setErrors(fields);
      if (fields.email) focusFirstInvalid(form);
      else if (fields.current) selectField('current-password');
      else setFormError(errorMessage(error));
      setSaving(false);
    }
  }

  async function cancelPending() {
    setCancelling(true);
    setFormError(null);
    try {
      await cancelEmailChange();
      close(true);
      showToast(`Email change cancelled. You still log in with ${user?.email}`);
    } catch (error) {
      setFormError(errorMessage(error));
      setCancelling(false);
    }
  }

  // aria-disabled rather than disabled while sending, so keyboard focus stays on the button.
  async function resend() {
    if (resending || sent) return;
    setResending(true);
    setFormError(null);
    try {
      await resendEmailChange();
      setSent(true);
      showToast(`Link sent again to ${pending}`);
    } catch (error) {
      setFormError(errorMessage(error));
    } finally {
      setResending(false);
    }
  }

  /** Back from "Use a different address" to the pending change, dropping anything typed. */
  function keepPending() {
    setDifferent(false);
    setEmail('');
    setCurrent('');
    setErrors({});
    setFormError(null);
    requestAnimationFrame(() => differentRef.current?.focus());
  }

  return (
    <>
      <Dialog
        title="Change email"
        onClose={() => close()}
        footer={
          showForm ? (
            <Footer form="email-form" label="Send confirmation link" busy={saving} busyLabel="Sending…" onCancel={() => close()} />
          ) : (
            <button type="button" className="btn btn-secondary" onClick={() => close()}>Close</button>
          )
        }>
        <form id="email-form" className={styles.form} onSubmit={save} noValidate>
          {pending ? (
            <div className={styles.pending}>
              <strong>Waiting for confirmation</strong>
              <p>
                We sent a link to <strong>{pending}</strong>. Open it to start using that address. Until then, you log in with {user?.email}.
              </p>
              {different ? (
                <>
                  <p className={styles.small}>Send a link to a new address below. It replaces this change.</p>
                  <button type="button" className={`${styles.linkButton} ${styles.keepPending}`} onClick={keepPending}>Keep the pending change</button>
                </>
              ) : (
                <div className={`${styles.pendingActions} ${styles.emailActions}`}>
                  <button type="button" className="btn btn-secondary" disabled={cancelling} onClick={cancelPending}>
                    {cancelling ? 'Cancelling…' : 'Cancel this change'}
                  </button>
                  <button type="button" className={styles.linkButton} aria-disabled={resending || sent || undefined} onClick={resend}>
                    {resending ? 'Sending…' : sent ? 'Sent ✓' : 'Resend link'}
                  </button>
                  <button ref={differentRef} type="button" className={styles.linkButton} onClick={() => setDifferent(true)}>Use a different address</button>
                </div>
              )}
            </div>
          ) : (
            <p className={styles.lead}>
              You log in with <strong>{user?.email}</strong>. We’ll send a link to the new address; it changes once you open it.
            </p>
          )}
          {formError && <p className="form-error" role="alert">{formError}</p>}
          {showForm && (
            <>
              <div className="field">
                <label htmlFor="new-email">New email</label>
                <input id="new-email" className="input" type="email" autoComplete="email" placeholder="you@example.com" value={email} autoFocus
                  aria-invalid={!!errors.email || undefined} aria-describedby={errors.email ? 'new-email-error' : undefined}
                  onChange={(e) => { setEmail(e.target.value); setErrors((x) => ({ ...x, email: undefined })); }} />
                {errors.email && <p className="field-error" id="new-email-error">{errors.email}</p>}
              </div>
              <PasswordField id="current-password" label="Current password" value={current} autoComplete="current-password" error={errors.current}
                onChange={(v) => { setCurrent(v); setErrors((x) => ({ ...x, current: undefined })); }} />
            </>
          )}
        </form>
      </Dialog>
      {confirm}
    </>
  );
}

/* ---------- Password ---------- */

export function PasswordDialog() {
  const { user } = useAuth();
  const { changePassword, requestPasswordReset } = useAccountApi();
  const [current, setCurrent] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{ current?: string; password?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [forgot, setForgot] = useState(false);
  const [sending, setSending] = useState(false);
  const { close, confirm } = useClose(!!(current || password), 'Your password stays the same.');
  useTitle('Change password');
  if (user && !user.sign_in_methods?.includes('password')) return <Navigate to="/profile/add-password" replace />;

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const next = { current: current ? undefined : 'Enter your current password.', password: validatePassword(password) };
    setErrors(next);
    setFormError(null);
    if (next.current || next.password) return focusFirstInvalid(form);
    setSaving(true);
    try {
      await changePassword({ current_password: current, password });
      close(true);
      showToast('Password changed. Your other devices are signed out');
    } catch (error) {
      const fields = { current: fieldMessage(error, 'current_password', 'Current password'), password: fieldMessage(error, 'password', 'Password') };
      setErrors(fields);
      if (fields.current) selectField('current-password');
      else if (fields.password) focusFirstInvalid(form);
      else setFormError(errorMessage(error));
      setSaving(false);
    }
  }

  async function sendLink() {
    if (!user || sending) return;
    setSending(true);
    try {
      await requestPasswordReset(user.email);
      close(true);
      showToast(`Reset link sent to ${user.email}`);
    } catch (error) {
      setFormError(errorMessage(error));
      setSending(false);
    }
  }

  return (
    <>
      <Dialog title="Change password" onClose={() => close()} footer={<Footer form="password-form" label="Change password" busy={saving} busyLabel="Saving…" onCancel={() => close()} />}>
        <form id="password-form" className={styles.form} onSubmit={save} noValidate>
          {formError && <p className="form-error" role="alert">{formError}</p>}
          <PasswordField id="current-password" label="Current password" value={current} autoComplete="current-password" error={errors.current}
            onChange={(v) => { setCurrent(v); setErrors((x) => ({ ...x, current: undefined })); }} />
          <PasswordField id="new-password" label="New password" value={password} autoComplete="new-password" error={errors.password}
            hint={!errors.password && <p className={styles.small}>At least {MIN_PASSWORD_LENGTH} characters</p>}
            onChange={(v) => { setPassword(v); setErrors((x) => ({ ...x, password: undefined })); }} />
          <p className={styles.small}>You’ll stay signed in here; your other devices are signed out.</p>
          {forgot ? (
            <div className={styles.forgot}>
              <p>Send a reset link to <strong>{user?.email}</strong>?</p>
              <div className={styles.pendingActions}>
                <button type="button" className="btn btn-secondary" disabled={sending} onClick={sendLink} autoFocus>
                  {sending ? 'Sending…' : 'Send link'}
                </button>
                <button type="button" className={styles.linkButton} onClick={() => setForgot(false)}>Not now</button>
              </div>
            </div>
          ) : (
            <button type="button" className={styles.linkButton} onClick={() => setForgot(true)}>Forgot your current password?</button>
          )}
        </form>
      </Dialog>
      {confirm}
    </>
  );
}

/* ---------- Add a password ---------- */

/**
 * For Apple and Google accounts: a password also lets them log in with their email, and change it.
 * Adding one needs a fresh sign-in with Apple or Google to confirm it's them, which the web can't do yet,
 * so for now this points to the app.
 */
export function AddPasswordDialog() {
  const { user } = useAuth();
  const navigate = useNavigate();
  useTitle('Add a password');
  if (user?.sign_in_methods?.includes('password')) return <Navigate to="/profile/password" replace />;
  const providerName = user?.sign_in_methods?.includes('apple') ? 'Apple' : 'Google';
  const close = () => navigate('/profile', { state: { from: '/profile/add-password' } });

  return (
    <Dialog
      title="Add a password"
      onClose={close}
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={close}>Not now</button>
          <a className="btn btn-primary" href={APP_STORE_URL} target="_blank" rel="noreferrer">Open the app</a>
        </>
      }>
      <div className={styles.lead}>
        <p>You sign in with {providerName}. A password also lets you:</p>
        <ul className={styles.list}>
          <li>log in with <strong>{user?.email}</strong></li>
          <li>change your email</li>
        </ul>
        <p>For now, add one in the Nudj app: Profile, then Add a password. {providerName} keeps working.</p>
      </div>
    </Dialog>
  );
}

/* ---------- Weekly goal ---------- */

/** The pace, as four named choices or another amount, and Pause / Resume. Changes save as they're made. */
export function WeeklyGoalDialog() {
  const { user } = useAuth();
  const { updateMe } = useAccountApi();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const [otherOpen, setOtherOpen] = useState(false);
  const [saved, flashSaved] = useSavedFlash();
  const resumeRef = useRef<HTMLButtonElement>(null);
  const pauseRef = useRef<HTMLButtonElement>(null);
  const close = useBackToProfile();
  useTitle('Weekly goal');
  const target = user?.weekly_goal;
  const paused = !!user?.weekly_goal_paused && target != null;
  // Pausing removes Pause goal and Undo removes Resume goal: once the other one has rendered, focus it,
  // so focus stays in the dialog. Not on first render, where the Dialog picks the starting focus.
  const wasPaused = useRef(paused);
  useEffect(() => {
    if (paused === wasPaused.current) return;
    wasPaused.current = paused;
    (paused ? resumeRef : pauseRef).current?.focus();
  }, [paused]);
  if (!user) return null;
  // A goal that isn't one of the four (onboarding allows any) opens Other amount, showing it.
  const custom = target != null && !GOAL_PRESETS.some((p) => p.target === target);
  const showOther = otherOpen || custom;
  const noneChecked = showOther || !GOAL_PRESETS.some((p) => p.target === target);

  function save(changes: { weekly_goal?: number; weekly_goal_paused?: boolean }) {
    setError(null);
    return updateMe(changes)
      .then(flashSaved)
      .catch((e) => {
        setError(errorMessage(e));
        throw e;
      });
  }

  function pause() {
    save({ weekly_goal_paused: true })
      .then(() => {
        showToast('Weekly goal paused', { label: 'Undo', onClick: () => save({ weekly_goal_paused: false }).catch(() => {}) });
      })
      .catch(() => {});
  }

  function resume() {
    save({ weekly_goal_paused: false })
      .then(() => {
        if (!target) return;
        close();
        showToast(`Weekly goal on · ${target} ${target === 1 ? 'application' : 'applications'} a week`, { label: 'View', onClick: () => navigate('/') });
      })
      .catch(() => {});
  }

  return (
    <Dialog title="Weekly goal" onClose={close} footer={<button type="button" className="btn btn-secondary" onClick={close}>Not now</button>}>
      <div className={styles.introRow}>
        {/* With nothing chosen yet, focus starts on the question, so a focus ring on "2" doesn't read as a choice. */}
        <p className={styles.intro} tabIndex={-1} data-autofocus={(noneChecked && !paused) || undefined}>How many applications a week? Progress shows on Today.</p>
        <SavedTick show={saved} />
      </div>
      {paused && (
        <div className={styles.pausedBanner}>
          <span>
            <strong>Paused at {target} a week.</strong> Today won’t nudge you about it.
          </span>
          <button ref={resumeRef} type="button" className="btn btn-primary" onClick={resume} data-autofocus>Resume goal</button>
        </div>
      )}
      <div className={paused ? styles.dimmed : undefined} aria-disabled={paused || undefined}>
        <div className={styles.presets} role="radiogroup" aria-label="Applications a week" onKeyDown={radioKeys}>
          {GOAL_PRESETS.map((p, i) => {
            const checked = !showOther && p.target === target;
            return (
              <button
                key={p.target}
                type="button"
                role="radio"
                aria-checked={checked}
                tabIndex={radioTab(checked, i, noneChecked)}
                data-autofocus={(!paused && checked) || undefined}
                disabled={paused}
                className={styles.preset}
                onClick={() => {
                  setOtherOpen(false);
                  if (p.target !== target) save({ weekly_goal: p.target, ...(target == null && { weekly_goal_paused: false }) }).catch(() => {});
                }}>
                <strong>{p.target}</strong>
                <span>{p.label}</span>
              </button>
            );
          })}
        </div>
      </div>
      {!paused &&
        (showOther ? (
          <>
            <div className={styles.otherCard}>
              <span>Other amount</span>
              <GoalStepper value={target ?? 5} onChange={(n) => save({ weekly_goal: n }).catch(() => {})} />
            </div>
            {target != null && (
              <div className={styles.goalActions}>
                <button type="button" ref={pauseRef} className={styles.quiet} onClick={pause}><PauseIcon /> Pause goal</button>
              </div>
            )}
          </>
        ) : (
          <div className={styles.goalActions}>
            <button type="button" className={styles.quiet} data-primary onClick={() => setOtherOpen(true)}>Other amount</button>
            {target != null && <button type="button" ref={pauseRef} className={styles.quiet} onClick={pause}><PauseIcon /> Pause goal</button>}
          </div>
        ))}
      {error && <p className="form-error" role="alert">{error}</p>}
    </Dialog>
  );
}
