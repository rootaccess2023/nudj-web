import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';

import { useApplications } from '@/api/queries';
import { useAuth } from '@/auth/auth';
import { PasswordField } from '@/components/AuthForm';
import { Skeleton } from '@/components/bits';
import { focusFirstInvalid } from '@/components/forms';
import { useTitle } from '@/components/useTitle';
import type { JobApplication } from '@/types/job-application';
import { errorMessage, fieldMessage, useAccountApi } from './api';
import { DELETION_REASONS, cancelWhere, countApps, deletionWarning, isPro, type DeletionReason } from './model';
import { BackLink, radioKeys, radioTab } from './parts';
import styles from './account.module.css';

const CONFIRM_WORD = 'DELETE';

const CSV_COLUMNS: (keyof JobApplication)[] = [
  'company_name', 'job_title', 'stage', 'location', 'source', 'job_url', 'applied_at', 'next_action', 'next_action_at', 'notes', 'archived_at', 'created_at',
];

/** Every application (archived too) as a CSV file, downloaded before the account goes. */
function downloadCsv(apps: JobApplication[]) {
  const cell = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const rows = [CSV_COLUMNS.join(','), ...apps.map((a) => CSV_COLUMNS.map((c) => cell(a[c])).join(','))];
  const url = URL.createObjectURL(new Blob([rows.join('\r\n')], { type: 'text/csv' }));
  const link = Object.assign(document.createElement('a'), { href: url, download: 'nudj-applications.csv' });
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Delete account: what goes, an optional reason, then a deliberate confirmation: the password for a
 * password account, typing DELETE for an Apple or Google one. (An Apple-only account may be asked to
 * confirm in the app on an iPhone: the server's 403 says so.) Ends signed out on a goodbye page.
 */
export function AccountDataPage() {
  const { user, logOut } = useAuth();
  const { deleteAccount } = useAccountApi();
  const apps = useApplications();
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [typed, setTyped] = useState('');
  const [reason, setReason] = useState<DeletionReason | null>(null);
  const [feedback, setFeedback] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [fieldError, setFieldError] = useState<string>();
  const [error, setError] = useState<string | null>(null);
  useTitle('Delete account');

  if (!user) return <div className={`page ${styles.narrow}`}><Skeleton height={420} /></div>;
  const hasPassword = user.sign_in_methods?.includes('password') ?? true;
  const store = user.subscription?.store ?? null;
  // Deleting doesn't cancel an App Store, Google Play or Stripe subscription.
  const subscriptionWarning = isPro(user) && !!store && ['app_store', 'play_store', 'stripe'].includes(store);
  const reasons = Object.keys(DELETION_REASONS) as DeletionReason[];

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    setError(null);
    const invalid = hasPassword
      ? !password && 'Enter your password to confirm.'
      : typed.trim().toUpperCase() !== CONFIRM_WORD && `Type ${CONFIRM_WORD} to confirm.`;
    if (invalid) {
      setFieldError(invalid);
      return focusFirstInvalid(form);
    }
    setDeleting(true);
    try {
      await deleteAccount(hasPassword ? password : undefined, { reason: reason ?? undefined, feedback: feedback.trim() || undefined });
      navigate('/account-deleted', { replace: true });
      logOut();
    } catch (caught) {
      setDeleting(false);
      const field = fieldMessage(caught, 'password', 'Password');
      if (field) {
        setFieldError(field);
        requestAnimationFrame(() => (document.getElementById('delete-password') as HTMLInputElement | null)?.select());
      } else setError(errorMessage(caught));
    }
  }

  return (
    <div className={`page ${styles.narrow}`}>
      <BackLink />
      <header>
        <h1 className="page-title">Delete account</h1>
        <p className="page-sub" style={{ margin: '4px 0 0' }}>
          Your account, applications and history are stored with Nudj so they’re there on any device. Deleting removes them for good.
        </p>
      </header>

      <form className={`card ${styles.deleteCard} ${styles.form}`} onSubmit={submit} noValidate>
        <div className={styles.warning}>
          <p>{deletionWarning(countApps(apps.data))}</p>
          {subscriptionWarning && (
            <p>
              It doesn’t cancel your Nudj Pro subscription. Cancel it{' '}
              {store === 'stripe' ? <>in <Link to="/upgrade">Manage subscription</Link></> : cancelWhere(store)} first.
            </p>
          )}
        </div>
        {!!apps.data?.length && (
          <div className={styles.export}>
            <span>Want a copy first? Download your {apps.data.length === 1 ? 'application' : `${apps.data.length} applications`} as a spreadsheet.</span>
            <button type="button" className="btn btn-secondary" onClick={() => downloadCsv(apps.data ?? [])}>Download my data (CSV)</button>
          </div>
        )}

        <div className="field">
          <span className={styles.fieldLabel} id="reason-label">Why are you leaving? (optional)</span>
          <div className={styles.chips} role="radiogroup" aria-labelledby="reason-label" onKeyDown={radioKeys}>
            {reasons.map((key, i) => (
              <button key={key} type="button" role="radio" aria-checked={reason === key} tabIndex={radioTab(reason === key, i, reason === null)}
                disabled={deleting} onClick={() => setReason(reason === key ? null : key)}>
                {DELETION_REASONS[key]}
              </button>
            ))}
          </div>
        </div>
        <div className="field">
          <label htmlFor="feedback">Anything we could do better? (optional)</label>
          <textarea id="feedback" className={`input ${styles.textarea}`} maxLength={1000} value={feedback} disabled={deleting}
            onChange={(e) => setFeedback(e.target.value)} />
        </div>

        {hasPassword ? (
          <PasswordField id="delete-password" label="Enter your password to confirm" value={password} autoComplete="current-password" error={fieldError}
            onChange={(v) => { setPassword(v); setFieldError(undefined); }} />
        ) : (
          <div className="field">
            <label htmlFor="delete-confirm">Type {CONFIRM_WORD} to confirm</label>
            <input id="delete-confirm" className="input" autoComplete="off" autoCapitalize="characters" spellCheck={false} value={typed}
              aria-invalid={!!fieldError || undefined} aria-describedby={fieldError ? 'delete-confirm-error' : undefined}
              onChange={(e) => { setTyped(e.target.value); setFieldError(undefined); }} />
            {fieldError && <p className="field-error" id="delete-confirm-error">{fieldError}</p>}
          </div>
        )}
        {error && <p className="form-error" role="alert">{error}</p>}

        <div className={styles.actions}>
          <Link to="/profile" className="btn btn-secondary">Cancel</Link>
          <button type="submit" className="btn btn-danger" disabled={deleting}>
            {deleting ? 'Deleting…' : 'Delete my account'}
          </button>
        </div>
      </form>
    </div>
  );
}
