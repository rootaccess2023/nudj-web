import { useEffect, useLayoutEffect } from 'react';
import { Link, Outlet, useLocation } from 'react-router';

import { useAuth } from '@/auth/auth';
import { BriefcaseIcon, MailIcon, PlusIcon, TodayIcon, ToolsIcon, UserIcon } from '@/components/icons';
import { Logo } from '@/components/Logo';
import { SparklesIcon } from '@/features/account/icons';
import { initials as initialsOf } from '@/features/account/model';
import { MessagesNavBadge } from '@/features/messages/parts';
import styles from './Shell.module.css';

const NAV = [
  { to: '/', label: 'Today', Icon: TodayIcon },
  { to: '/applications', label: 'Applications', Icon: BriefcaseIcon },
  { to: '/messages', label: 'Messages', Icon: MailIcon },
  { to: '/tools', label: 'Tools', Icon: ToolsIcon },
  { to: '/profile', label: 'Profile', Icon: UserIcon },
];

/** Which tab a page belongs to: writing a message is Messages, Upgrade is Profile, interview prep is Tools. */
function section(path: string) {
  if (/^\/applications\/[^/]+\/(write|draft)/.test(path) || path.startsWith('/messages')) return '/messages';
  if (path.startsWith('/upgrade') || path.startsWith('/profile')) return '/profile';
  if (path.startsWith('/tools') || path.startsWith('/interviews')) return '/tools';
  if (path.startsWith('/applications')) return '/applications';
  return path === '/' ? '/' : null;
}

/** Signed-in layout: the sidebar (a bottom bar on phones) beside the page. */
export function Shell() {
  const { user } = useAuth();
  const location = useLocation();
  const name = [user?.first_name, user?.last_name].filter(Boolean).join(' ');
  const initials = user ? initialsOf(user) : '';
  const pro = user?.subscription?.plan === 'pro';
  const current = section(location.pathname);
  // The section's title by default. A layout effect, so it runs before a page's own useTitle (a
  // passive effect) and the page's more specific title wins, even though the Shell is its parent.
  const sectionTitle = NAV.find((n) => n.to === current)?.label;
  useLayoutEffect(() => {
    document.title = sectionTitle ? `${sectionTitle} · Nudj` : 'Nudj';
  }, [sectionTitle]);
  // Lets the toast sit over the page column and above the phone tab bar.
  useEffect(() => {
    document.body.dataset.shell = '';
    return () => void delete document.body.dataset.shell;
  }, []);

  return (
    <div className={styles.shell}>
      <a href="#main" className="skip-link">Skip to content</a>
      <nav className={styles.sidebar} aria-label="Main">
        <Link to="/" className={styles.logo} aria-label="Nudj, Today">
          <Logo />
        </Link>
        <div className={styles.items}>
          {NAV.map(({ to, label, Icon }) => (
            <Link
              key={to}
              to={to}
              aria-current={current === to ? 'page' : undefined}
              className={`${styles.item} ${current === to ? styles.active : ''}`}>
              <Icon />
              <span className={styles.itemLabel}>{label}</span>
              {to === '/messages' && <MessagesNavBadge className={styles.badge} />}
            </Link>
          ))}
        </div>
        <div className={styles.foot}>
          {/* Opens over the page the user is on. */}
          <Link to="/applications/new" state={{ background: location }} className={`btn btn-primary ${styles.add}`}>
            <PlusIcon size={18} />
            Add application
          </Link>
          {user && (
            <div className={styles.user}>
              {/* The whole block opens Profile; Upgrade is its own link beside it. */}
              <Link to="/profile" className={styles.userLink}>
                <span className={styles.avatar}>{initials || <UserIcon size={18} />}</span>
                {/* Long names truncate: the full one shows on hover. */}
                <span className={styles.userName} title={name || user.email}>{name || user.email}</span>
              </Link>
              {pro ? (
                <span className={styles.pro}>
                  <SparklesIcon size={13} /> Nudj Pro
                </span>
              ) : (
                <Link to="/upgrade" className={`${styles.plan} ${styles.planLink}`}>
                  Free plan · <span>Upgrade</span>
                </Link>
              )}
            </div>
          )}
        </div>
      </nav>
      <main id="main" tabIndex={-1} className={styles.main}>
        <Outlet />
      </main>
    </div>
  );
}
