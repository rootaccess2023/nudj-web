import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router';

import { ApiError } from '@/api/client';
import { useAuth } from '@/auth/auth';
import { AuthHeading, EmailField, PasswordField, SwitchLine, authStyles, curly, emailProblem } from '@/components/AuthForm';
import { AuthLayout } from '@/components/AuthScene';
import { focusFirstInvalid } from '@/components/forms';
import { useTitle } from '@/components/useTitle';

const MIN_PASSWORD = 8;

/** Sign up with email and a password. (Apple and Google come once the web has their sign-in SDKs.) */
export function SignupPage() {
  useTitle('Create your account');
  const { token, signUp } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [email, setEmail] = useState(params.get('email') ?? '');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [emailError, setEmailError] = useState<string>();
  const [taken, setTaken] = useState(false);
  const [passwordError, setPasswordError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const alertRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    if (error) alertRef.current?.focus();
  }, [error]);

  if (token) return <Navigate to="/" replace />;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    const badEmail = emailProblem(email);
    const badPassword = password.length < MIN_PASSWORD ? (password ? `Use at least ${MIN_PASSWORD} characters.` : 'Choose a password.') : undefined;
    setEmailError(badEmail);
    setPasswordError(badPassword);
    setTaken(false);
    setError(null);
    if (badEmail || badPassword) return focusFirstInvalid(formRef.current);
    setBusy(true);
    try {
      await signUp(email.trim(), password);
      navigate('/', { replace: true });
    } catch (err) {
      setBusy(false);
      const fields = err instanceof ApiError ? err.fieldErrors : {};
      if (fields.email?.some((m) => m.includes('taken'))) setTaken(true);
      else if (fields.password?.[0]) setPasswordError(`Password ${fields.password[0]}.`);
      else return setError(err instanceof ApiError ? curly(err.message) : 'Something went wrong. Please try again.');
      focusFirstInvalid(formRef.current);
    }
  }

  const long = password.length >= MIN_PASSWORD;
  const loginLink = `/login?email=${encodeURIComponent(email.trim())}`;

  return (
    <AuthLayout kind="signup">
      <AuthHeading title="Create your account" sub="Free for up to 50 active applications." />
      <form ref={formRef} className={authStyles.fields} onSubmit={submit} noValidate>
        {error && <p ref={alertRef} className="form-error" role="alert" tabIndex={-1}>{error}</p>}
        <EmailField
          value={email}
          onChange={(v) => { setEmail(v); setEmailError(undefined); setTaken(false); }}
          error={
            emailError ?? (taken && (
              <>
                There’s already an account with this email.
                <br />
                <Link className={authStyles.errorAction} to={loginLink}>Log in instead →</Link>
              </>
            ))
          }
        />
        <PasswordField
          id="password"
          label="Password"
          value={password}
          onChange={(v) => { setPassword(v); setPasswordError(undefined); }}
          autoComplete="new-password"
          error={passwordError}
          hint={
            <p className={authStyles.hint} data-done={long || undefined}>
              <span aria-hidden="true">{long ? '✓' : '○'}</span> At least {MIN_PASSWORD} characters
            </p>
          }
        />
        <button type="submit" className="btn btn-primary" aria-disabled={busy || undefined}>{busy ? 'Creating your account…' : 'Create account'}</button>
        <p className={`${authStyles.hint} ${authStyles.consent}`}>
          <span>
            By signing up, you agree to <span className={authStyles.nowrap}>the <Link to="/terms-of-use">Terms of Use</Link></span> and&nbsp;<Link to="/privacy-policy">Privacy Policy</Link>.
          </span>
        </p>
      </form>
      <SwitchLine>
        Already have an account? <Link to={email.trim() ? loginLink : '/login'}>Log in</Link>
      </SwitchLine>
    </AuthLayout>
  );
}
