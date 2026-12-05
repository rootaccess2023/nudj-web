// Today's nudges and the week, as the app builds them (nudj-expo src/utils/today.ts).
import type { Dashboard, UpcomingEvent } from '@/types/dashboard';
import type { JobApplication } from '@/types/job-application';
import type { Nudge } from '@/types/nudge';
import { daysFromToday, formatTime, formatWeekdayDay, parseDate, relativeDay } from './dates';

/** Prep nudges appear this long before an interview and stay until it starts. */
export const PREP_WINDOW_MS = 2 * 86_400_000;

/** The update POST /job-applications/:slug/updates records for a tick (wider than the web's form types). */
export type QuickUpdate = { type: string; action?: string; notes?: string; interview_slug?: string };

/** What ticking a nudge records: the toast's label and the update. */
export type QuickLog = { label: string; update: QuickUpdate };

/** A nudge on Today. Every one can be ticked off with `log`. */
export type TodayNudge = {
  id: string;
  /** The API's nudge type, or `interview_prep`. */
  type: Nudge['type'] | 'interview_prep';
  applicationSlug: string;
  company: string;
  jobTitle: string;
  /** When the application was sent, for ordering suggestions. */
  appliedAt: string | null;
  priority: Nudge['priority'];
  title: string;
  detail: string;
  dueAt: string | null;
  overdue: boolean;
  log: QuickLog;
};

const PREPARE_FOR_INTERVIEW = 'Prepare for interview';
const FOLLOW_UP = /follow[\s-]?up/i;
export const NEXT_ACTION_TYPES = new Set<string>(['next_action_overdue', 'next_action_due', 'next_action_upcoming']);

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** Each "done" update clears what it means on the server (a follow-up, the assessment, the next step). */
function quickLog(nudge: Nudge): QuickLog {
  const isNextAction = NEXT_ACTION_TYPES.has(nudge.type);
  if (nudge.type === 'follow_up_suggestion' || nudge.type === 'post_interview_follow_up' || (isNextAction && FOLLOW_UP.test(nudge.title)))
    return { label: 'Follow-up logged', update: { type: 'follow_up_sent' } };
  switch (nudge.type) {
    case 'interview_thank_you':
      return { label: 'Thank-you note logged', update: { type: 'thank_you_sent' } };
    case 'assessment_due':
      return { label: 'Assessment logged', update: { type: 'assessment_completed' } };
    case 'offer_deadline':
      return { label: 'Offer review logged', update: { type: 'offer_reviewed' } };
    default:
      return isNextAction
        ? { label: 'Marked done', update: { type: 'next_action_done', action: nudge.title } }
        : { label: 'Marked done', update: { type: 'note_added', notes: `Done: ${nudge.title}` } };
  }
}

/** The API's own interview-prep nudges: replaced by prepNudges when an interview is booked. */
const isInterviewPrep = (nudge: Nudge) =>
  nudge.type === 'interview_soon' || (NEXT_ACTION_TYPES.has(nudge.type) && nudge.title.trim() === PREPARE_FOR_INTERVIEW);

function nudgeDetail(nudge: Nudge, now: Date): string {
  const due = parseDate(nudge.due_at);
  if (!due) return nudge.detail;
  const at = `${relativeDay(due, now)} at ${formatTime(due)}`;
  switch (nudge.type) {
    case 'next_action_overdue': {
      const days = -daysFromToday(due, now);
      if (days <= 0) return `Was due today at ${formatTime(due)}`;
      return days === 1 ? 'Was due yesterday' : `Was due ${days} days ago`;
    }
    case 'next_action_due':
    case 'next_action_upcoming':
      return capitalize(at);
    case 'interview_soon':
      return `Interview ${at}`;
    case 'assessment_due':
      return `Due ${at}`;
    case 'offer_deadline':
      return `Respond by ${at}`;
    default:
      return nudge.detail;
  }
}

function fromServer(nudge: Nudge, now: Date): TodayNudge {
  return {
    appliedAt: null,
    id: nudge.id,
    type: nudge.type,
    applicationSlug: nudge.job_application_slug,
    company: nudge.company_name,
    jobTitle: nudge.job_title,
    priority: nudge.priority,
    title: nudge.title,
    detail: nudgeDetail(nudge, now),
    dueAt: nudge.due_at,
    overdue: nudge.type === 'next_action_overdue',
    log: quickLog(nudge),
  };
}

/** "Prepare for interview" for each interview starting within two days; ticking it logs interview_prep_done. */
function prepNudges(upcoming: UpcomingEvent[], now: Date): TodayNudge[] {
  return upcoming.flatMap((event) => {
    const at = parseDate(event.scheduled_at);
    if (event.type !== 'interview_scheduled' || !at) return [];
    const until = at.getTime() - now.getTime();
    if (until <= 0 || until > PREP_WINDOW_MS) return [];
    return [
      {
        appliedAt: null,
        id: `prep-${event.slug}`,
        type: 'interview_prep' as const,
        applicationSlug: event.job_application_slug,
        company: event.company_name,
        jobTitle: event.job_title,
        priority: until <= 86_400_000 ? ('high' as const) : ('medium' as const),
        title: PREPARE_FOR_INTERVIEW,
        detail: `${capitalize(relativeDay(at, now))}, ${formatTime(at)}`,
        dueAt: event.scheduled_at,
        overdue: false,
        log: { label: 'Interview prep done', update: { type: 'interview_prep_done', interview_slug: event.slug } },
      },
    ];
  });
}

/** Today's open nudges, overdue first, then by due time, with interview prep for booked interviews. */
export function todayNudges(
  nudges: Nudge[],
  upcoming: UpcomingEvent[],
  dismissedKeys: string[],
  now: Date,
  applications: JobApplication[],
): TodayNudge[] {
  const dismissed = new Set(dismissedKeys);
  const appliedAt = new Map(applications.map((a) => [a.slug, a.applied_at]));
  const interviewBooked = new Set(upcoming.filter((e) => e.type === 'interview_scheduled').map((e) => e.job_application_slug));
  const open = [
    ...nudges.filter((n) => !(isInterviewPrep(n) && interviewBooked.has(n.job_application_slug))).map((n) => fromServer(n, now)),
    ...prepNudges(upcoming, now).filter((n) => !dismissed.has(n.id)),
  ].map((n) => ({ ...n, appliedAt: appliedAt.get(n.applicationSlug) ?? null }));
  const dueTime = (nudge: TodayNudge) => parseDate(nudge.dueAt)?.getTime() ?? Infinity;
  return [...open.filter((n) => n.overdue), ...open.filter((n) => !n.overdue).sort((a, b) => dueTime(a) - dueTime(b))];
}

/** Today's events and later ones. */
export function dashboardEvents(dashboard: Dashboard | undefined, now: Date): { today: UpcomingEvent[]; later: UpcomingEvent[] } {
  if (!dashboard) return { today: [], later: [] };
  if (dashboard.schedule) return { today: dashboard.schedule.today, later: dashboard.schedule.upcoming };
  const today: UpcomingEvent[] = [];
  const later: UpcomingEvent[] = [];
  for (const event of dashboard.upcoming) {
    const at = parseDate(event.scheduled_at);
    if (at && daysFromToday(at, now) === 0) today.push(event);
    else later.push(event);
  }
  return { today, later };
}

/** Days left in the Monday–Sunday week, today included. */
const daysLeftInWeek = (now: Date) => 7 - ((now.getDay() + 6) % 7);

/** Friday, Saturday or Sunday. */
export const isWeekEnding = (now: Date) => [5, 6, 0].includes(now.getDay());

const plural = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;

/** This week's goal row: "3 of 5 sent this week", "2 to go · 4 days left". */
export function weekGoalLine({
  set,
  paused,
  pausedBySearch,
  sent,
  target,
  now,
}: {
  set: boolean;
  paused: boolean;
  pausedBySearch: boolean;
  sent: number;
  target: number | null;
  now: Date;
}): { title: string; detail: string } {
  if (pausedBySearch) return { title: `${sent} sent this week`, detail: 'Search paused' };
  if (!set || !target) return { title: `${sent} sent this week`, detail: 'Set a weekly goal' };
  if (paused) return { title: `${sent} sent this week`, detail: 'Goal paused' };
  const days = plural(daysLeftInWeek(now), 'day');
  const left = target - sent;
  // Friday to Sunday: what's left to do, more than how far it got.
  if (left > 0 && isWeekEnding(now)) return { title: `${left} more to hit your goal`, detail: `${days} left this week` };
  return { title: `${sent} of ${target} sent this week`, detail: left > 0 ? `${left} to go · ${days} left` : `Goal reached · ${days} left` };
}

export type WeekEventRow = { key: string; event: UpcomingEvent; title: string; when: string };

const WEEK_EVENT_TITLES: Record<UpcomingEvent['type'], (company: string) => string> = {
  interview_scheduled: (company) => `${company} interview`,
  assessment_received: (company) => `${company} take-home due`,
  offer_received: (company) => `${company} offer deadline`,
};

/** The next `count` events after today (after tomorrow when the Tomorrow card shows), soonest first. */
export function weekEvents(later: UpcomingEvent[], now: Date, count = 2, skipTomorrow = false): WeekEventRow[] {
  const after = skipTomorrow ? 1 : 0;
  return later
    .flatMap((event) => {
      const at = parseDate(event.scheduled_at);
      return at && daysFromToday(at, now) > after ? [{ event, at }] : [];
    })
    .sort((a, b) => a.at.getTime() - b.at.getTime())
    .slice(0, count)
    .map(({ event, at }) => {
      const dateOnly = at.getHours() === 0 && at.getMinutes() === 0;
      return {
        key: event.slug,
        event,
        title: WEEK_EVENT_TITLES[event.type](event.company_name),
        when: dateOnly ? formatWeekdayDay(at) : `${formatWeekdayDay(at)} · ${formatTime(at)}`,
      };
    });
}

export type WeekNumber = { key: 'sent' | 'replies' | 'interviews'; label: string; value: number; change: string; up: boolean };

/** Your week: this week's numbers and the change since last week. Null without two weeks of data. */
export function weekNumbers(weeks: { sent: number; replies: number; interviews?: number }[] | undefined): WeekNumber[] | null {
  if (!weeks || weeks.length < 2) return null;
  const [last, current] = weeks.slice(-2);
  if (current.interviews === undefined || last.interviews === undefined) return null;
  const labels = { sent: 'Sent', replies: 'Replies', interviews: 'Interviews' } as const;
  return (['sent', 'replies', 'interviews'] as const).map((key) => {
    const value = current[key] ?? 0;
    const delta = value - (last[key] ?? 0);
    const change = delta === 0 ? 'Same as last week' : `${delta > 0 ? '+' : '−'}${Math.abs(delta)} on last week`;
    return { key, label: labels[key], value, change, up: delta > 0 };
  });
}
