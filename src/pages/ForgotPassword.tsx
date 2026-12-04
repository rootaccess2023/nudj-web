import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router';

import { ApiError, api } from '@/api/client';
import { AuthHeading, EmailField, SwitchLine, authStyles, curly, emailProblem } from '@/components/AuthForm';
import { AuthLayout } from '@/components/AuthScene';
import { focusFirstInvalid } from '@/components/forms';
import { useTitle } from '@/components/useTitle';
import { CONTACT_EMAIL } from '@/site';

/** How long to wait after "Send it again", and after the server says too many tries (when it doesn't say). */
const RESEND_WAIT = 30;
const LIMIT_WAIT = 60;

/** Seconds left until `until` (a timestamp), ticking down; 0 once it has passed. */
function useCountdown(until: number) {
  const [left, setLeft] = useState(0);
  useEffect(() => {
    const tick = () => setLeft(Math.max(0, Math.ceil((until - Date.now()) / 1000)));
    tick();
    if (until <= Date.now()) return;
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [until]);
  return left;
}

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

/** Ask for a reset link. Always "check your email", so it never says whether an account exists (as in the app). */
export function ForgotPasswordPage() {
  const [params] = useSearchParams();
  const [email, setEmail] = useState(params.get('email') ?? '');
  const [emailError, setEmailError] = useState<string>();
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [resentAt, setResentAt] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [waitUntil, setWaitUntil] = useState(0);
  const wait = useCountdown(waitUntil);
  // Focus the field on desktop only: on phones it would open the keyboard over the scene.
  const [wide] = useState(() => window.matchMedia('(min-width: 861px)').matches);
  const formRef = useRef<HTMLFormElement>(null);
  const alertRef = useRef<HTMLParagraphElement>(null);
  useTitle(sentTo ? 'Check your email' : 'Reset your password');

  useEffect(() => {
    if (error) alertRef.current?.focus();
  }, [error]);
  // "Use a different email": back to the field, ready to change it.
  const changing = useRef(false);
  useEffect(() => {
    if (sentTo || !changing.current) return;
    changing.current = false;
    document.getElementById('email')?.focus();
  }, [sentTo]);

  async function send(e?: FormEvent) {
    e?.preventDefault();
    if (busy || wait) return;
    const again = !!sentTo;
    if (!again) {
      const bad = emailProblem(email);
      setEmailError(bad);
      if (bad) return focusFirstInvalid(formRef.current);
    }
    setBusy(true);
    setError(null);
    try {
      const to = again ? sentTo : email.trim();
      await api('/api/v1/auth/password-reset', { method: 'POST', body: { user: { email: to } } });
      setSentTo(to);
      setResentAt(again ? new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : null);
      if (again) setWaitUntil(Date.now() + RESEND_WAIT * 1000);
    } catch (err) {
      const field = err instanceof ApiError ? err.fieldErrors.email?.[0] : undefined;
      if (field && !again) {
        setEmailError(field);
        focusFirstInvalid(formRef.current);
      } else if (err instanceof ApiError && err.status === 429) {
        setWaitUntil(Date.now() + LIMIT_WAIT * 1000);
        setError('Too many tries for now.');
      } else setError(err instanceof ApiError ? curly(err.message) : 'Something went wrong. Please try again.');
    }
    setBusy(false);
  }

  function changeEmail() {
    changing.current = true;
    setSentTo(null);
    setResentAt(null);
    setError(null);
  }

  const back = (
    <SwitchLine>
      <Link to={email.trim() ? `/login?email=${encodeURIComponent(email.trim())}` : '/login'}>Back to log in</Link>
    </SwitchLine>
  );
  const errorBox = error && <p ref={alertRef} className="form-error" role="alert" tabIndex={-1}>{error}</p>;

  if (sentTo) {
    return (
      <AuthLayout kind="recovery">
        <AuthHeading title="Check your email" focus />
        <div className={authStyles.fields}>
          <p className={authStyles.sent} role="status">
            If there’s a Nudj account for <strong>{sentTo}</strong>, we’ve sent it a link to choose a new password. The link works for 2 hours. Wrong address?{' '}
            <button type="button" className={authStyles.inlineButton} onClick={changeEmail}>Use a different email</button>
          </p>
          {errorBox}
          {/* A steady name while it counts down, so a screen reader doesn't re-read it every second. */}
          <button
            type="button" className="btn btn-secondary" aria-disabled={busy || !!wait || undefined} onClick={() => send()}
            aria-label={wait ? 'Send it again, available shortly' : undefined}
          >
            {busy ? 'Sending…' : wait ? `Send it again in ${clock(wait)}` : 'Send it again'}
          </button>
          {resentAt && <p className={authStyles.resent} role="status">Sent again at {resentAt}.</p>}
          <p className={authStyles.hint}>
            <span>
              Not there? Check your spam folder, or <a href={`mailto:${CONTACT_EMAIL}`}>contact us</a>.
            </span>
          </p>
        </div>
        {back}
      </AuthLayout>
    );
  }

  return (
    <AuthLayout kind="recovery">
      <AuthHeading title="Reset your password" sub="Enter the email you signed up with, and we’ll send you a link to choose a new password." />
      <form ref={formRef} className={authStyles.fields} onSubmit={send} noValidate>
        {errorBox}
        <EmailField value={email} onChange={(v) => { setEmail(v); setEmailError(undefined); }} error={emailError} autoFocus={wide} />
        <button type="submit" className="btn btn-primary" aria-disabled={busy || !!wait || undefined} aria-label={wait ? 'Send reset link, available shortly' : undefined}>
          {busy ? 'Sending…' : wait ? `Send reset link in ${clock(wait)}` : 'Send reset link'}
        </button>
      </form>
      {back}
    </AuthLayout>
  );
}
