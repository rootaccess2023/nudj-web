import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router';

import { Logo } from '@/components/Logo';
import styles from './AuthForm.module.css';

/**
 * The form's heading: the logo (linking home; on desktop it sits up in the pickers' row), then a short title (the scene carries the big headline).
 * `focus`: move focus to the title when it appears, for a view that replaces the one the user was in.
 */
export function AuthHeading({ title, sub, icon, focus }: { title: string; sub?: ReactNode; icon?: ReactNode; focus?: boolean }) {
  const titleRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (focus) titleRef.current?.focus();
  }, [focus]);
  return (
    <div className={styles.heading}>
      <Link to="/" className={styles.logo} aria-label="Nudj home">
        <Logo size={28} />
      </Link>
      {icon && <span className={styles.linkIcon} aria-hidden="true">{icon}</span>}
      <h1 ref={titleRef} className={styles.title} tabIndex={focus ? -1 : undefined}>{title}</h1>
      {sub && <p className={styles.sub}>{sub}</p>}
    </div>
  );
}

type PasswordProps = {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: 'current-password' | 'new-password';
  accessory?: ReactNode;
  hint?: ReactNode;
  error?: string;
  /** Marked wrong by a message elsewhere (a form-level alert): the field is flagged and points to it. */
  invalidBy?: string;
};

/** A password field with Show / Hide. An error replaces the hint while it shows. */
export function PasswordField({ id, label, value, onChange, autoComplete, accessory, hint, error, invalidBy }: PasswordProps) {
  const [shown, setShown] = useState(false);
  const describedBy = error ? `${id}-error` : invalidBy ?? (hint ? `${id}-hint` : undefined);
  return (
    <div className={`field ${styles.passwordField}`}>
      <label htmlFor={id}>{label}</label>
      <div className={styles.password}>
        <input
          id={id}
          className="input"
          type={shown ? 'text' : 'password'}
          autoComplete={autoComplete}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={!!error || !!invalidBy || undefined}
          aria-describedby={describedBy}
        />
        <button type="button" className={styles.show} onClick={() => setShown((s) => !s)} aria-pressed={shown} aria-controls={id}>
          {shown ? 'Hide' : 'Show'}
        </button>
      </div>
      {/* After the field in Tab order, but shown at the end of the label's row (AuthForm.module.css). */}
      {accessory && <span className={styles.accessory}>{accessory}</span>}
      {error ? <p className="field-error" id={`${id}-error`}>{error}</p> : hint && <div id={`${id}-hint`}>{hint}</div>}
    </div>
  );
}

/** Server and shared messages, with the curly apostrophes the rest of the copy uses. */
export const curly = (text: string) => text.replace(/'/g, '’');

/** What's wrong with an email, checked on submit (the server checks again). */
export function emailProblem(email: string): string | undefined {
  const value = email.trim();
  if (!value) return 'Enter your email.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return 'Enter an email like you@example.com.';
  return undefined;
}

type EmailProps = {
  value: string;
  onChange: (value: string) => void;
  error?: ReactNode;
  invalidBy?: string;
  autoFocus?: boolean;
};

/** The email field. Its error (which can carry a link) replaces nothing, and points the field to itself. */
export function EmailField({ value, onChange, error, invalidBy, autoFocus }: EmailProps) {
  return (
    <div className="field">
      <label htmlFor="email">Email</label>
      <input
        id="email" className="input" type="email" autoComplete="email" placeholder="you@example.com" autoFocus={autoFocus}
        value={value} onChange={(e) => onChange(e.target.value)}
        aria-invalid={!!error || !!invalidBy || undefined}
        aria-describedby={error ? 'email-error' : invalidBy}
      />
      {error && <div className="field-error" id="email-error">{error}</div>}
    </div>
  );
}

/** The line under the form: "New to Nudj? Create an account". */
export function SwitchLine({ children }: { children: ReactNode }) {
  return <p className={styles.switch}>{children}</p>;
}

export { styles as authStyles };
