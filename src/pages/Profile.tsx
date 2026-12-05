import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router';

import { useApplications } from '@/api/queries';
import { useAuth } from '@/auth/auth';
import { Skeleton } from '@/components/bits';
import { ConfirmDialog } from '@/components/Dialog';
import { ChevronIcon, UserIcon } from '@/components/icons';
import { useTitle } from '@/components/useTitle';
import { useAccountApi, errorMessage } from '@/features/account/api';
import { BellIcon, BriefcaseIcon, DocIcon, FlagIcon, HelpIcon, LockIcon, LogOutIcon, MailIcon, ShieldIcon, SparklesIcon } from '@/features/account/icons';
import { PRO_ADDS, STATUSES, STATUS_HELP, STATUS_LABELS, STATUS_TOAST, countApps, everyoneHasPro, initials, isPro, planSummary, reminderLine, statusOf, weeklyGoalLine } from '@/features/account/model';
import { SettingsRow, radioKeys } from '@/features/account/parts';
import { showToast } from '@/features/account/toast';
import { CONTACT_EMAIL } from '@/site';
import type { User } from '@/types/auth';
import type { SearchStatus } from '@/types/shared';
import accountStyles from '@/features/account/account.module.css';
import styles from './Profile.module.css';

/**
 * Profile, as the app's tab: Your search, Your plan, Account, Support, Sign out, then Delete account.
 * Every row opens its page; search status saves on click, with Undo.
 */
export function ProfilePage() {
  const { user } = useAuth();
  useTitle('Profile');
  // Back from a row's dialog or page (state.from is its path): focus that row again, once the list is drawn.
  const from = (useLocation().state as { from?: string } | null)?.from;
  const page = useRef<HTMLDivElement>(null);
  const loaded = !!user;
  useEffect(() => {
    if (from && loaded) page.current?.querySelector<HTMLElement>(`a[href="${from}"]`)?.focus();
  }, [from, loaded]);
  return (
    <div ref={page} className={`page ${styles.page}`}>
      <h1 className="page-title">Profile</h1>
      {user ? (
        <>
          <div className={styles.main}>
            <SearchSection user={user} />
            <PlanSection user={user} />
            <AccountSection user={user} />
          </div>
          {/* Beside the settings on wide screens, so the whole page fits in one screen. */}
          <div className={styles.aside}>
            <SupportSection />
            <SignOut />
            <Link to="/profile/account" className={styles.delete}>
              Delete account
            </Link>
          </div>
        </>
      ) : (
        <Skeleton height={300} />
      )}
    </div>
  );
}

function SearchSection({ user }: { user: User }) {
  const { updateMe } = useAccountApi();
  const [pending, setPending] = useState<SearchStatus | null>(null);
  const status = pending ?? statusOf(user);

  async function save(to: SearchStatus): Promise<boolean> {
    setPending(to);
    try {
      await updateMe({ search_status: to });
      return true;
    } catch (error) {
      showToast(errorMessage(error));
      return false;
    } finally {
      setPending(null);
    }
  }

  async function choose(next: SearchStatus) {
    if (next === status) return;
    const from = status;
    if (!(await save(next))) return;
    showToast(STATUS_TOAST[next], {
      label: 'Undo',
      onClick: async () => {
        if (await save(from)) showToast(STATUS_TOAST[from]);
      },
    });
  }

  return (
    <section className="section" aria-labelledby="your-search">
      <h2 id="your-search" className="label">Your search</h2>
      <div className="card">
        <div className={styles.status}>
          <div>
            <h3 className={styles.statusTitle}>Search status</h3>
            <p className={styles.statusHelp}>{STATUS_HELP[status]}</p>
          </div>
          <div className={styles.segments} role="radiogroup" aria-label="Search status" aria-busy={!!pending || undefined} onKeyDown={radioKeys}>
            {STATUSES.map((s) => (
              <button key={s} type="button" role="radio" aria-checked={s === status} tabIndex={s === status ? 0 : -1} className={styles.segment} onClick={() => choose(s)}>
                {STATUS_LABELS[s]}
              </button>
            ))}
          </div>
        </div>
        <SettingsRow
          icon={<FlagIcon />}
          title="Weekly goal"
          value={user.weekly_goal == null ? <span className={styles.todo}>{weeklyGoalLine(user)}</span> : weeklyGoalLine(user)}
          to="/profile/weekly-goal"
        />
        <SettingsRow icon={<BellIcon />} title="Reminders" value={reminderLine(user)} to="/profile/daily-reminder" />
      </div>
    </section>
  );
}

function PlanSection({ user }: { user: User }) {
  const pro = isPro(user);
  const everyone = everyoneHasPro(user);
  // Free users' open and closed applications, for "16 active · 6 closed".
  const apps = useApplications();
  if (!pro && everyone) return null;
  const summary = planSummary(user, countApps(apps.data));
  const body = (
    <>
      <span className={pro ? styles.proTile : accountStyles.rowIcon}>{pro ? <SparklesIcon size={16} /> : <BriefcaseIcon />}</span>
      <div className={styles.planText}>
        <div className={styles.planHead}>
          <div className={styles.planTitles}>
            <span className={styles.planTitle}>{summary.title}</span>
            {summary.sub && <span className="row-sub">{pro ? `${summary.sub} · Manage` : summary.sub}</span>}
          </div>
          {summary.status && <span className={styles.planStatus} data-tone={summary.status.tone}>{summary.status.text}</span>}
        </div>
        {summary.bar && (
          <div className={styles.track} data-full={summary.bar.full || undefined}>
            <div className={styles.fill} style={{ width: `${summary.bar.pct * 100}%` }} />
          </div>
        )}
      </div>
    </>
  );

  return (
    <section className="section" aria-labelledby="your-plan">
      <h2 id="your-plan" className="label">Your plan</h2>
      <div className="card">
        {pro ? (
          // Pro: the plan, its renewal and how to manage it are on the Nudj Pro page.
          <Link to="/upgrade" className={`row ${styles.planRow}`}>
            {body}
            <ChevronIcon className="chev" />
          </Link>
        ) : (
          <div className={styles.planRow}>{body}</div>
        )}
        {!pro && <SettingsRow icon={<SparklesIcon />} emphasis title="Upgrade to Nudj Pro" value={PRO_ADDS} to="/upgrade" />}
      </div>
    </section>
  );
}

function AccountSection({ user }: { user: User }) {
  const name = `${user.first_name ?? ''} ${user.last_name ?? ''}`.trim();
  // Apple and Google accounts get their email from them, and have no password.
  const hasPassword = user.sign_in_methods?.includes('password') ?? false;
  return (
    <section className="section" aria-labelledby="account">
      <h2 id="account" className="label">Account</h2>
      <div className="card">
        <SettingsRow
          icon={initials(user) ? <span className={styles.initials}>{initials(user)}</span> : <UserIcon size={22} />}
          title={name || 'Add your name'}
          emphasis={!name}
          value={user.email}
          to="/profile/personal"
        />
        {hasPassword && (
          <SettingsRow icon={<MailIcon />} title="Email" value={user.pending_email ? `Confirming ${user.pending_email}` : 'Change email'} to="/profile/email" />
        )}
        {hasPassword && <SettingsRow icon={<LockIcon />} title="Password" value="Change your password" to="/profile/password" />}
        {!hasPassword && user.sign_in_methods && (
          <SettingsRow icon={<LockIcon />} title="Add a password" value="Also log in with your email" to="/profile/add-password" />
        )}
      </div>
    </section>
  );
}

function SupportSection() {
  return (
    <section className="section" aria-labelledby="support">
      <h2 id="support" className="label">Support</h2>
      <div className="card">
        <SettingsRow icon={<HelpIcon />} title="Help & support" value="Questions, feedback, bugs" href={`mailto:${CONTACT_EMAIL}`} />
        <SettingsRow icon={<ShieldIcon />} title="Privacy policy" to="/privacy-policy" />
        <SettingsRow icon={<DocIcon />} title="Terms" to="/terms-of-use" />
      </div>
    </section>
  );
}

/** Sign out, on its own card so it's never clicked by mistake for a setting. */
function SignOut() {
  const { logOut } = useAuth();
  const [asking, setAsking] = useState(false);
  return (
    <>
      <div className="card">
        <SettingsRow icon={<LogOutIcon />} title="Sign out" chevron={false} onClick={() => setAsking(true)} />
      </div>
      {asking && (
        <ConfirmDialog
          title="Sign out of Nudj?"
          message="Your applications stay saved to your account."
          confirm="Sign out"
          destructive={false}
          onConfirm={logOut}
          onCancel={() => setAsking(false)}
        />
      )}
    </>
  );
}
