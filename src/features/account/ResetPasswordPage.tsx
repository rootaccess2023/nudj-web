import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';

import { ApiError, api, tokenStore } from '@/api/client';
import { useAuth } from '@/auth/auth';
import { AuthHeading, PasswordField, SwitchLine, authStyles, curly } from '@/components/AuthForm';
import { AuthLayout } from '@/components/AuthScene';
import { focusFirstInvalid } from '@/components/forms';
import { useTitle } from '@/components/useTitle';
import { CONTACT_EMAIL } from '@/site';
import type { User } from '@/types/auth';
import { errorMessage, fieldMessage } from './api';
import { MIN_PASSWORD_LENGTH } from './model';
import { showToast } from './toast';

const MISSING_TOKEN = 'This link isn’t complete. Ask for a new one.';

/**
 * Where the emailed reset link lands (/password/reset?reset_password_token=…), signed in or out.
 * Saving the new password signs out every other device and signs in here.
 */
export function ResetPasswordPage() {
  const { token: session, logIn } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const token = params.get('reset_password_token') ?? params.get('token');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string>();
  const [formError, setFormError] = useState<string | null>(null);
  // The link itself is no good (expired, used, or cut short): only a new one helps.
  const [linkProblem, setLinkProblem] = useState<string | null>(token ? null : MISSING_TOKEN);
  const [busy, setBusy] = useState(false);
  const long = password.length >= MIN_PASSWORD_LENGTH;
  const formRef = useRef<HTMLFormElement>(null);
  const alertRef = useRef<HTMLParagraphElement>(null);
  // When a submit finds the link dead, focus moves to the way out (the form it was in is gone).
  const wayOutRef = useRef<HTMLAnchorElement>(null);
  const submitted = useRef(false);
  useTitle(linkProblem ? 'Link doesn’t work' : 'Choose a new password');

  useEffect(() => {
    if (formError) alertRef.current?.focus();
  }, [formError]);
  useEffect(() => {
    if (linkProblem && submitted.current) wayOutRef.current?.focus();
  }, [linkProblem]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!token || busy) return;
    if (!long) {
      setError(password ? `Use at least ${MIN_PASSWORD_LENGTH} characters.` : 'Choose a password.');
      return focusFirstInvalid(formRef.current);
    }
    setBusy(true);
    setFormError(null);
    submitted.current = true;
    try {
      const data = await api<{ user: User; token: string }>('/api/v1/auth/password-reset', {
        method: 'PATCH',
        body: { user: { reset_password_token: token, password, password_confirmation: password } },
      });
      // Signed in already: carry on with the new token. Signed out: log in with the new password
      // (AuthProvider only starts a session from log in or sign up).
      if (session) tokenStore.set(data.token);
      else await logIn(data.user.email, password);
      showToast('Password changed · you’re signed in');
      navigate('/', { replace: true });
    } catch (caught) {
      setBusy(false);
      const field = fieldMessage(caught, 'password', 'Password');
      // A 422 without a field error is the link (reset_link_expired / reset_link_invalid).
      if (field) {
        setError(field);
        focusFirstInvalid(formRef.current);
      } else if (caught instanceof ApiError && caught.status === 422) setLinkProblem(curly(caught.message));
      else setFormError(curly(errorMessage(caught)));
    }
  }

  if (linkProblem) {
    return (
      <AuthLayout kind="recovery">
        <AuthHeading
          title="This link doesn’t work"
          sub={linkProblem}
          icon={
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M9 17H7A5 5 0 0 1 7 7h2" /><path d="M15 7h2a5 5 0 0 1 4 8" /><path d="M8 12h3" /><path d="M2 2l20 20" />
            </svg>
          }
        />
        <div className={authStyles.fields}>
          {session ? (
            <Link ref={wayOutRef} to="/" className="btn btn-primary">Close</Link>
          ) : (
            <Link ref={wayOutRef} to="/forgot-password" className="btn btn-primary">Send me a new link</Link>
          )}
        </div>
        {!session && <SwitchLine><Link to="/login">Back to log in</Link></SwitchLine>}
      </AuthLayout>
    );
  }

  return (
    <AuthLayout kind="recovery">
      <AuthHeading title="Choose a new password" sub="Saving it signs you out of Nudj on your other devices." />
      <form ref={formRef} className={authStyles.fields} onSubmit={submit} noValidate>
        {formError && (
          <p ref={alertRef} className="form-error" role="alert" tabIndex={-1}>
            <span>{formError} If it keeps happening, <a href={`mailto:${CONTACT_EMAIL}`}>contact us</a>.</span>
          </p>
        )}
        <PasswordField
          id="password"
          label="New password"
          value={password}
          onChange={(v) => { setPassword(v); setError(undefined); }}
          autoComplete="new-password"
          error={error}
          hint={
            <p className={authStyles.hint} data-done={long || undefined}>
              <span aria-hidden="true">{long ? '✓' : '○'}</span> At least {MIN_PASSWORD_LENGTH} characters
            </p>
          }
        />
        <button type="submit" className="btn btn-primary" aria-disabled={busy || undefined}>{busy ? 'Saving…' : 'Save new password'}</button>
      </form>
      {!session && <SwitchLine><Link to="/login">Back to log in</Link></SwitchLine>}
    </AuthLayout>
  );
}
