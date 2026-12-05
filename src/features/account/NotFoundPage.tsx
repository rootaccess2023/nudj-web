import { Link } from 'react-router';

import { useTitle } from '@/components/useTitle';
import { CompassIcon } from './icons';
import styles from './account.module.css';

/**
 * A link to a page that doesn't exist. The app goes straight home; the web says so first,
 * since a mistyped or old address is easier to land on in a browser.
 */
export function NotFoundPage() {
  useTitle('Page not found');
  return (
    <div className={`page ${styles.notFound}`}>
      <span className={styles.emptyArt} aria-hidden="true"><CompassIcon size={40} /></span>
      <h1 className="page-title">We couldn’t find that page</h1>
      <p>The link may be old or mistyped. Everything you track is still here.</p>
      <div className={styles.actions}>
        <Link to="/" className="btn btn-primary">Go to Today</Link>
        <Link to="/applications" className="btn btn-secondary">Applications</Link>
      </div>
    </div>
  );
}
