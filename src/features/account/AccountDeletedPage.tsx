import { Link } from 'react-router';

import { Logo } from '@/components/Logo';
import { useTitle } from '@/components/useTitle';
import { CheckIcon } from './icons';
import styles from './account.module.css';

/** After Delete account: signed out, with a clear word that it's done. */
export function AccountDeletedPage() {
  useTitle('Account deleted');
  return (
    <main className={styles.goodbye}>
      <Logo />
      <span className={styles.emptyArt} aria-hidden="true"><CheckIcon size={40} /></span>
      <h1>Your account is deleted</h1>
      <p>Your Nudj account and all your applications are gone. Thanks for giving Nudj a try. Good luck with what’s next.</p>
      <div className={styles.actions}>
        <Link to="/" className="btn btn-primary">Go to the home page</Link>
        <Link to="/signup" className="btn btn-secondary">Start a new account</Link>
      </div>
    </main>
  );
}
