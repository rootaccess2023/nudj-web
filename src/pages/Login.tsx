import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate, useSearchParams, type Location } from 'react-router';

import { ApiError } from '@/api/client';
import { useAuth } from '@/auth/auth';
import { AuthHeading, EmailField, PasswordField, SwitchLine, authStyles, curly, emailProblem } from '@/components/AuthForm';
import { AuthLayout } from '@/components/AuthScene';
import { focusFirstInvalid } from '@/components/forms';
import { useTitle } from '@/components/useTitle';

/** Log in with email and password. (Apple and Google come once the web has their sign-in SDKs.) */
export function LoginPage() {
  useTitle('Log in');
  const { token, logIn } = useAuth();
  const navigate = useNavigate();
  const from = (useLocation().state as { from?: Location } | null)?.from?.pathname ?? '/';
  const [params] = useSearchParams();
  const [email, setEmail] = useState(params.get('email') ?? '');
  const [password, setPassword] = useState('');
  const [emailError, setEmailError] = useState<string>();
  const [passwordError, setPasswordError] = useState<string>();
  // A message about the whole form (wrong details, too many tries, offline), and whether it's about the password.
  const [error, setError] = useState<{ text: string; wrong?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const alertRef = useRef<HTMLParagraphElement>(null);

  // After a failed try: back to the field to fix (its text selected, so retyping is one step), else to the message.
  useEffect(() => {
    if (!error) return;
    const field = formRef.current?.querySelector<HTMLInputElement>('[aria-invalid="true"]');
    if (field) {
      field.focus();
      field.select();
    } else alertRef.current?.focus();
  }, [error]);

  if (token) return <Navigate to={from} replace />;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    const badEmail = emailProblem(email);
    const badPassword = password ? undefined : 'Enter your password.';
    setEmailError(badEmail);
    setPasswordError(badPassword);
    setError(null);
    if (badEmail || badPassword) return focusFirstInvalid(formRef.current);
    setBusy(true);
    try {
      await logIn(email.trim(), password);
      navigate(from, { replace: true });
    } catch (err) {
      setBusy(false);
      if (err instanceof ApiError && err.status === 401) setError({ text: 'That email and password don’t match. Try again or reset your password.', wrong: true });
      else if (err instanceof ApiError) setError({ text: curly(err.message) });
      else setError({ text: 'Something went wrong. Please try again.' });
    }
  }

  const withEmail = (path: string) => (email.trim() ? `${path}?email=${encodeURIComponent(email.trim())}` : path);
  const clearWrong = () => setError((e) => (e?.wrong ? null : e));

  return (
    <AuthLayout kind="login">
      <AuthHeading title="Log in" />
      <form ref={formRef} className={authStyles.fields} onSubmit={submit} noValidate>
        {error && <p ref={alertRef} id="login-error" className="form-error" role="alert" tabIndex={-1}>{error.text}</p>}
        <EmailField
          value={email}
          onChange={(v) => { setEmail(v); setEmailError(undefined); clearWrong(); }}
          error={emailError}
        />
        <PasswordField
          id="password"
          label="Password"
          value={password}
          onChange={(v) => { setPassword(v); setPasswordError(undefined); clearWrong(); }}
          autoComplete="current-password"
          error={passwordError}
          invalidBy={error?.wrong ? 'login-error' : undefined}
          accessory={<Link to={withEmail('/forgot-password')}>Forgot password?</Link>}
        />
        <button type="submit" className="btn btn-primary" aria-disabled={busy || undefined}>{busy ? 'Logging in…' : 'Log in'}</button>
      </form>
      <SwitchLine>
        New to Nudj? <Link to={withEmail('/signup')}>Create an account</Link>
      </SwitchLine>
    </AuthLayout>
  );
}
