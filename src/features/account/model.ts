/**
 * Profile's copy and plan logic, ported from nudj-expo src/features/profile/model.ts,
 * services/reminder-preferences.ts and utils/profile-summary.ts.
 */
import { CLOSED_STAGES } from '@/lib/format';
import type { User } from '@/types/auth';
import type { JobApplication } from '@/types/job-application';
import type { SearchStatus } from '@/types/shared';

export const MIN_PASSWORD_LENGTH = 8;

export const STATUSES: SearchStatus[] = ['actively_looking', 'open_to_offers', 'not_looking'];
export const STATUS_LABELS: Record<SearchStatus, string> = { actively_looking: 'Looking', open_to_offers: 'Open to offers', not_looking: 'Paused' };
export const STATUS_HELP: Record<SearchStatus, string> = {
  actively_looking: 'A full daily plan and your weekly goal',
  open_to_offers: 'Fewer nudges; the weekly goal is optional',
  not_looking: 'Nudges and the weekly goal are paused',
};
export const STATUS_TOAST: Record<SearchStatus, string> = {
  actively_looking: 'Back to a full daily plan and your weekly goal',
  open_to_offers: 'Fewer nudges from now on',
  not_looking: 'Search paused. Nudges and your weekly goal are off',
};

export const statusOf = (user: User): SearchStatus => user.search_status ?? 'actively_looking';

export function weeklyGoalLine(user: User): string {
  if (user.weekly_goal == null) return 'Set a weekly goal';
  if (statusOf(user) === 'not_looking') return 'Paused with your search';
  if (user.weekly_goal_paused) return 'Paused';
  return `${user.weekly_goal} a week`;
}

/* ---------- Reminders ---------- */

export type ReminderKey = 'remind_follow_ups' | 'remind_deadlines' | 'remind_gone_quiet';
export const GONE_QUIET_DAYS = 21;
export const REMINDER_TYPES: { key: ReminderKey; title: string; description: string; short: string }[] = [
  { key: 'remind_follow_ups', title: 'Follow-ups', description: 'When an application is due a check-in', short: 'follow-ups' },
  { key: 'remind_deadlines', title: 'Interviews & deadlines', description: 'The day before, and on the day', short: 'interviews' },
  { key: 'remind_gone_quiet', title: 'Gone quiet alerts', description: `After ${GONE_QUIET_DAYS} days without news`, short: 'gone quiet' },
];
/** Hours offered: early morning to late evening. */
export const FIRST_HOUR = 6;
export const LAST_HOUR = 22;

export const reminderHour = (user: User) => user.reminder_hour ?? 9;
export const reminderOn = (user: User, key: ReminderKey) => user[key] ?? true;

export function formatHour(hour: number) {
  return new Date(2000, 0, 1, hour).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

/** "Daily at 9:00 AM · all reminders", or what's on when some are off. */
export function reminderLine(user: User): string {
  if (statusOf(user) === 'not_looking') return 'Off while your search is paused';
  const on = REMINDER_TYPES.filter((t) => reminderOn(user, t.key)).map((t) => t.short);
  const covers = on.length === REMINDER_TYPES.length ? 'all reminders' : on.length ? on.join(', ') : 'nothing chosen';
  return `Daily at ${formatHour(reminderHour(user))} · ${covers}`;
}

/* ---------- Your plan ---------- */

export const PRO_ADDS = 'Unlimited applications, notes, insights';

export function isPro(user: User) {
  return user.subscription?.plan === 'pro';
}

/**
 * Control Center's "Give everyone Pro features": nothing to sell. Assumption to check: a free limit that's
 * set means it's off. (The prototype's recording still has the flag on while its fake backend turns the
 * 50-application limit on; the app would hide Upgrade there.)
 */
export function everyoneHasPro(user: User) {
  return !!user.subscription?.pro_features_for_everyone && user.subscription.applications_limit == null;
}

export type AppCounts = { active: number; closed: number };

/** Open applications, split into active and closed (rejected, withdrawn), as Profile and Delete account count them. */
export function countApps(apps: JobApplication[] | undefined): AppCounts | null {
  if (!apps) return null;
  const live = apps.filter((a) => !a.archived_at);
  const closed = live.filter((a) => CLOSED_STAGES.includes(a.stage)).length;
  return { active: live.length - closed, closed };
}

export const proEnds = (user: User) =>
  user.subscription?.expires_at
    ? new Date(user.subscription.expires_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
    : null;

/** "Free plan" with "3 left" and the usage bar, or "Nudj Pro" with "Renews 17 Feb 2027". */
export function planSummary(user: User, counts: AppCounts | null) {
  const sub = user.subscription;
  if (isPro(user)) {
    const ends = proEnds(user);
    const ending = !!ends && !sub.will_renew;
    return {
      title: 'Nudj Pro',
      sub: ends ? (ending ? `Ends ${ends} · back to the free plan after` : `Renews ${ends}`) : null,
      status: ending ? { text: 'Ending', tone: 'warning' as const } : { text: 'Active', tone: 'primary' as const },
      bar: null,
    };
  }
  const used = sub?.applications_used ?? 0;
  const limit = sub?.applications_limit ?? null;
  // Nothing tracked yet: say what the plan gives rather than a row of zeros.
  if (counts && counts.active + counts.closed === 0 && used === 0) {
    return { title: 'Free plan', sub: limit ? `Up to ${limit} applications` : null, status: null, bar: null };
  }
  return {
    title: 'Free plan',
    sub: counts ? `${counts.active} active · ${counts.closed} closed` : null,
    status:
      limit === null
        ? null
        : used > limit
          ? { text: 'Everything stays', tone: 'warning' as const }
          : used === limit
            ? { text: 'All used', tone: 'warning' as const }
            : { text: `${limit - used} left`, tone: 'muted' as const },
    bar: limit === null || limit <= 0 ? null : { pct: Math.min(1, used / limit), full: used >= limit },
  };
}

/* ---------- Weekly goal ---------- */

export const GOAL_MIN = 1;
export const GOAL_MAX = 100;
export const clampGoal = (n: number) => (Number.isFinite(n) ? Math.min(GOAL_MAX, Math.max(GOAL_MIN, Math.round(n))) : GOAL_MIN);
export const GOAL_PRESETS = [
  { target: 2, label: 'Easing in' },
  { target: 3, label: 'Steady' },
  { target: 5, label: 'Focused' },
  { target: 8, label: 'All in' },
];

/* ---------- Delete account ---------- */

export const DELETION_REASONS = {
  found_job: 'Found a job',
  stopped_looking: 'Stopped looking',
  not_useful: 'Not useful for me',
  too_many_notifications: 'Too many notifications',
  hard_to_use: 'Hard to use',
  privacy: 'Privacy concerns',
  other: 'Other',
} as const;
export type DeletionReason = keyof typeof DELETION_REASONS;

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** "your 16 active and 2 closed applications": counted as Profile counts them. */
export function deletionWarning(counts: AppCounts | null): string {
  const total = counts ? counts.active + counts.closed : 0;
  if (!counts || total === 0) return 'This permanently deletes your account and all your job applications. You can’t undo this.';
  const what = counts.closed ? `your ${counts.active} active and ${plural(counts.closed, 'closed application')}` : `your ${plural(counts.active, 'active application')}`;
  return `This permanently deletes your account, ${what}, and any you’ve archived. You can’t undo this.`;
}

export function cancelWhere(store: string | null): string {
  if (store === 'app_store') return 'in the App Store';
  if (store === 'play_store') return 'in Google Play';
  return 'in Manage subscription';
}

/** First name's initial and last name's: "Maya-Louise Patel" → "MP". Empty without a first name. */
export const initials = (user: Pick<User, 'first_name' | 'last_name'>) =>
  [user.first_name, user.last_name].map((n) => n?.trim()[0] ?? '').join('').toUpperCase();
