// Today as one focus, a short checklist and suggestions (nudj-expo src/utils/today-focus.ts).
import type { DashboardSummary, UpcomingEvent } from '@/types/dashboard';
import type { JobApplication } from '@/types/job-application';
import type { PrepProgress } from '@/types/shared';
import { daysFromToday, formatTime, isDateOnly, parseDate, relativeDay } from './dates';
import { isForLater, isRequired, planTitle } from './plan';
import { NEXT_ACTION_TYPES, type TodayNudge } from './today';
import type { ToolIconKind } from './ToolIcon';

export type TodayItemKind = 'prep' | 'thank_you' | 'overdue' | 'due_today' | 'check_in' | 'suggestion';

export type TodayItem = {
  nudge: TodayNudge;
  kind: TodayItemKind;
  /** Counts towards "1 of 3 done" (not check-ins or suggestions). */
  counted: boolean;
  title: string;
  /** The row's second line. */
  reason: string;
  interviewAt: Date | null;
  /** For prep and thank-you items: the interview event. */
  eventSlug: string | null;
  tool: 'prep' | 'draft' | null;
};

/** Prep counts (and can take the focus card) for an interview today or within this long. */
const PREP_COUNTS_WITHIN_MS = 48 * 60 * 60_000;
const KIND_ORDER: Record<TodayItemKind, number> = { prep: 0, thank_you: 1, overdue: 2, due_today: 3, check_in: 4, suggestion: 5 };
const isThankYou = (nudge: TodayNudge) => nudge.type === 'interview_thank_you';

function kindOf(nudge: TodayNudge, now: Date): TodayItemKind {
  const due = parseDate(nudge.dueAt);
  if (nudge.type === 'interview_prep' && due && (daysFromToday(due, now) === 0 || (due > now && due.getTime() - now.getTime() <= PREP_COUNTS_WITHIN_MS)))
    return 'prep';
  if (isThankYou(nudge)) return 'thank_you';
  if (nudge.type === 'check_in') return 'check_in';
  if (nudge.overdue) return 'overdue';
  if (isRequired(nudge, now)) return 'due_today';
  return 'suggestion';
}

function eventSlugOf(nudge: TodayNudge): string | null {
  if (nudge.id.startsWith('prep-')) return nudge.id.slice('prep-'.length);
  // The server's id ends with the interview event's slug: "interview_thank_you-{application}-{event}".
  if (isThankYou(nudge)) return nudge.id.split('-').at(-1) ?? null;
  return null;
}

export function todayItem(nudge: TodayNudge, now: Date): TodayItem {
  const kind = kindOf(nudge, now);
  const interview = nudge.type === 'interview_prep' || isThankYou(nudge) ? parseDate(nudge.dueAt) : null;
  return {
    nudge,
    kind,
    counted: kind !== 'suggestion' && kind !== 'check_in',
    title: isThankYou(nudge) ? `Send a thank-you note to ${nudge.company}` : planTitle(nudge),
    reason: nudge.type === 'interview_prep' && interview ? `Interview ${relativeDay(interview, now)} at ${formatTime(interview)}` : nudge.detail,
    interviewAt: interview,
    eventSlug: eventSlugOf(nudge),
    tool: nudge.type === 'interview_prep' ? 'prep' : isThankYou(nudge) || nudge.log.update.type === 'follow_up_sent' ? 'draft' : null,
  };
}

const dueTime = (item: TodayItem) => parseDate(item.nudge.dueAt)?.getTime() ?? Infinity;

export type TodayFocus = {
  focus: TodayItem | null;
  alsoToday: TodayItem[];
  /** Interview prep that's ready: counted, and done. */
  readyPrep: TodayItem[];
  checkIns: TodayItem[];
  suggestions: TodayNudge[];
};

/** Splits today's open nudges into the focus, the other counted items, check-ins and suggestions. */
export function buildTodayFocus(nudges: TodayNudge[], now: Date, isPrepReady: (item: TodayItem) => boolean): TodayFocus {
  const items = nudges.filter((nudge) => !isForLater(nudge, now)).map((nudge) => todayItem(nudge, now));
  const counted = items
    .filter((item) => item.counted)
    .sort((a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || dueTime(a) - dueTime(b));
  const ready = (item: TodayItem) => item.kind === 'prep' && isPrepReady(item);
  const open = counted.filter((item) => !ready(item));
  return {
    focus: open[0] ?? null,
    alsoToday: open.slice(1),
    readyPrep: counted.filter(ready),
    checkIns: items.filter((item) => item.kind === 'check_in'),
    suggestions: items.filter((item) => item.kind === 'suggestion').map((item) => item.nudge),
  };
}

/** "3 to do", "1 of 3 done", "Nothing due"; check-ins (not counted as to-dos) are named after it: "2 to do · 1 check-in". */
export function planCountLabel(total: number, done: number, checkIns = 0): string {
  const base = total === 0 ? (checkIns > 0 ? null : 'Nothing due') : done === 0 ? `${total} to do` : `${done} of ${total} done`;
  const extra = checkIns > 0 ? `${checkIns} check-in${checkIns === 1 ? '' : 's'}` : null;
  return [base, extra].filter(Boolean).join(' · ');
}

/** The pill on the focus card. */
export function focusBadge(item: TodayItem): string {
  switch (item.kind) {
    case 'prep':
      return item.interviewAt ? `Today · ${formatTime(item.interviewAt)}` : 'Today';
    case 'thank_you':
      return 'Best sent today';
    case 'overdue':
      return 'Overdue';
    default:
      return 'Due today';
  }
}

export function focusMeta(item: TodayItem): string {
  if (item.kind === 'prep' && item.interviewAt)
    return [`Interview today at ${formatTime(item.interviewAt)}`, item.nudge.jobTitle].filter(Boolean).join(' · ');
  if (item.kind === 'thank_you') return [item.nudge.detail, item.nudge.jobTitle].filter(Boolean).join(' · ');
  return item.nudge.detail;
}

export type FocusTarget = 'interview_prep' | 'write_message' | 'application';

const DRAFT_KINDS = ['interview_thank_you', 'post_interview_follow_up', 'follow_up_suggestion'];

/** Where the focus card's main button goes. */
export function focusPrimary(item: TodayItem): { label: string; target: FocusTarget } {
  if (item.tool === 'prep' && item.eventSlug) return { label: 'Continue prep', target: 'interview_prep' };
  // Only the reminders the server writes drafts for (not a "Send follow-up" next step set by hand).
  if (item.tool === 'draft' && DRAFT_KINDS.includes(item.nudge.type)) return { label: 'Write it', target: 'write_message' };
  return { label: 'Open application', target: 'application' };
}

/** "Start prep", "Continue prep" or "Review prep". */
export function prepButton(progress: PrepProgress | null): string {
  if (progress?.ready) return 'Review prep';
  if (progress?.started) return 'Continue prep';
  return 'Start prep';
}

/** The done strip's line, or null when nothing was done. */
export function doneStripLine(count: number, company: string | null): string | null {
  if (count === 0) return null;
  const things = `${count} ${count === 1 ? 'thing' : 'things'} moved forward`;
  return company ? `${things}, including your ${company} interview.` : `${things}.`;
}

const SEND_TYPES = new Set(['interview_thank_you', 'post_interview_follow_up', 'follow_up_suggestion']);
const APPLY = /\b(apply|application|submit)\b/i;
const INTERVIEW = /\binterview/i;
const ASSESSMENT = /\b(assessment|take-home|take home|case study|task)\b/i;

/** The icon for a task. */
export function focusIconKind(item: TodayItem): ToolIconKind {
  const { nudge } = item;
  if (item.tool === 'prep' || nudge.type === 'interview_prep' || nudge.type === 'interview_soon') return 'interview';
  if (SEND_TYPES.has(nudge.type) || nudge.log.update.type === 'follow_up_sent') return 'followup';
  if (nudge.type === 'assessment_due') return 'assessment';
  if (nudge.type === 'offer_deadline') return 'offer';
  const nextAction = NEXT_ACTION_TYPES.has(nudge.type);
  if (nextAction && (!nudge.appliedAt || APPLY.test(nudge.title))) return 'goal';
  if (nextAction && INTERVIEW.test(nudge.title)) return 'interview';
  if (nextAction && ASSESSMENT.test(nudge.title)) return 'assessment';
  return 'note';
}

/** An interview starting within this long takes the focus card. */
const STARTS_SOON_MS = 60 * 60_000;
/** An interview is taken to have ended this long after its start. */
const STARTED_MS = 90 * 60_000;
/** "How did it go?" stays this long after the interview ended. */
const DEBRIEF_WINDOW_MS = 3 * 60 * 60_000;

export type RestReason =
  | { why: 'sent'; count: number; moment: SentMoment; weekEnding: boolean }
  | { why: 'goal_reached' }
  | { why: 'search_paused' }
  | { why: 'goal_paused' };

export type SentMoment = { kind: 'first' } | { kind: 'goal' } | { kind: 'milestone'; count: number } | { kind: 'back' } | null;

export type FocusVariant =
  | { kind: 'starts_soon'; event: UpcomingEvent; at: Date; minutes: number }
  | { kind: 'debrief'; event: UpcomingEvent; at: Date }
  | { kind: 'prep'; item: TodayItem; event: UpcomingEvent | null }
  | { kind: 'task'; item: TodayItem }
  | { kind: 'done'; rest?: RestReason }
  | { kind: 'quiet' };

const MILESTONES = [10, 25, 50, 100];

/** Applications sent today, from the weekly goal's list of this week's. */
export const sentTodayCount = (sent: { applied_at: string }[], now: Date) =>
  sent.filter((application) => {
    const at = parseDate(application.applied_at);
    return !!at && daysFromToday(at, now) === 0;
  }).length;

/** Applications ever sent, archived ones included. */
export const sentEverCount = (summary: DashboardSummary & { sent_ever?: number }) => summary.sent_ever ?? summary.total + (summary.archived ?? 0);

type GoalFacts = { set: boolean; paused: boolean; paused_by_search?: boolean; sent: number; target: number | null; lastWeek: number | null };

/** Why a day with nothing due doesn't ask for an application, or null when "Send one application" is right. */
export function restReason({ sentToday, sentEver, goal, now }: { sentToday: number; sentEver: number; goal: GoalFacts | null; now: Date }): RestReason | null {
  if (sentToday > 0) return { why: 'sent', count: sentToday, moment: sentMoment(sentToday, sentEver, goal), weekEnding: [5, 6, 0].includes(now.getDay()) };
  if (!goal) return null;
  if (goal.paused_by_search) return { why: 'search_paused' };
  if (goal.set && goal.paused) return { why: 'goal_paused' };
  if (goal.set && goal.target && goal.sent >= goal.target) return { why: 'goal_reached' };
  return null;
}

function sentMoment(sentToday: number, total: number, goal: GoalFacts | null): SentMoment {
  if (total === sentToday) return { kind: 'first' };
  if (goal?.set && !goal.paused && goal.target && goal.sent >= goal.target && goal.sent - sentToday < goal.target) return { kind: 'goal' };
  const milestone = MILESTONES.find((count) => total - sentToday < count && count <= total);
  if (milestone) return { kind: 'milestone', count: milestone };
  if (goal && goal.sent === sentToday && goal.lastWeek === 0) return { kind: 'back' };
  return null;
}

/** The done card's line for a rest day, or null when another part of Today says it already. */
export function restLine(rest: RestReason): string | null {
  switch (rest.why) {
    case 'sent': {
      const { moment, count } = rest;
      if (moment?.kind === 'first') return 'You sent your first application. That’s the hardest one.';
      if (moment?.kind === 'goal') return 'That one hit your goal for the week.';
      if (moment?.kind === 'milestone') return `Your ${moment.count}th application. That’s real momentum.`;
      if (moment?.kind === 'back') return 'Your first in a while. Good to have you back.';
      return rest.weekEnding ? null : `You sent ${count} ${count === 1 ? 'application' : 'applications'} today.`;
    }
    case 'search_paused':
      return 'Your search is paused.';
    case 'goal_reached':
      return 'Anything more this week is a bonus.';
    case 'goal_paused':
      return 'Taking it easy this week.';
  }
}

/**
 * Picks the focus card: an interview within the hour, then a debrief, then
 * the first counted item, then done, a rest day or a quiet day.
 */
export function chooseFocus({
  focus,
  events,
  later,
  now,
  doneCounted,
  debriefed,
  rest,
}: {
  focus: TodayItem | null;
  events: UpcomingEvent[];
  later: UpcomingEvent[];
  now: Date;
  doneCounted: number;
  debriefed: ReadonlySet<string>;
  rest: RestReason | null;
}): FocusVariant {
  const interviews = events
    .flatMap((event) => {
      const at = parseDate(event.scheduled_at);
      return event.type === 'interview_scheduled' && at && !isDateOnly(at) ? [{ event, at }] : [];
    })
    .sort((a, b) => a.at.getTime() - b.at.getTime());
  const soon = interviews.find(({ at }) => at > now && at.getTime() - now.getTime() <= STARTS_SOON_MS);
  if (soon) return { kind: 'starts_soon', ...soon, minutes: Math.max(1, Math.ceil((soon.at.getTime() - now.getTime()) / 60_000)) };

  const debrief = interviews.find(({ event, at }) => {
    const ended = at.getTime() + STARTED_MS;
    return event.completed === false && !debriefed.has(event.slug) && now.getTime() >= ended && now.getTime() < ended + DEBRIEF_WINDOW_MS;
  });
  if (debrief) return { kind: 'debrief', ...debrief };

  if (focus?.kind === 'prep') return { kind: 'prep', item: focus, event: [...events, ...later].find((e) => e.slug === focus.eventSlug) ?? null };
  if (focus) return { kind: 'task', item: focus };
  if (doneCounted > 0) return { kind: 'done' };
  return rest ? { kind: 'done', rest } : { kind: 'quiet' };
}

/** Join a call from 30 minutes before to an hour after the start. */
export const inJoinWindow = (at: Date, now: Date) => {
  const minutes = (at.getTime() - now.getTime()) / 60_000;
  return minutes <= 30 && minutes >= -60;
};

function inHours(at: Date, now: Date): string {
  const minutes = Math.max(0, Math.round((at.getTime() - now.getTime()) / 60_000));
  if (minutes < 60) return `in ${minutes} min`;
  const hours = Math.round(minutes / 60);
  return `in ${hours} hour${hours === 1 ? '' : 's'}`;
}

export const FORMAT_LABELS: Record<NonNullable<UpcomingEvent['format']>, string> = { phone: 'Phone', video: 'Video', onsite: 'On-site', other: 'Interview' };
export const FORMAT_SUBS: Record<NonNullable<UpcomingEvent['format']>, string> = { phone: 'Phone call', video: 'Video call', onsite: 'On-site', other: 'Other' };

/** "Video · 2:00 PM · in 5 hours" today, "Video · Tomorrow at 9:00 AM" later. */
export function prepMeta(event: UpcomingEvent | null, at: Date | null, now: Date): string {
  if (!at) return '';
  const format = event?.format ? FORMAT_LABELS[event.format] : 'Interview';
  if (daysFromToday(at, now) !== 0) {
    const day = relativeDay(at, now);
    return [format, `${day.charAt(0).toUpperCase()}${day.slice(1)} at ${formatTime(at)}`].join(' · ');
  }
  return [format, formatTime(at), inHours(at, now)].join(' · ');
}

export function prepBarLabel(progress: PrepProgress | null): string {
  if (progress?.ready) return 'Ready';
  if (!progress || progress.total === 0) return 'Not started';
  return `${progress.done} of ${progress.total} steps`;
}

/** One segment per step (7 before prep is opened), filled up to `done` (all when ready). */
export function prepSegments(progress: PrepProgress | null): boolean[] {
  const total = progress && progress.total > 0 ? progress.total : 7;
  const done = progress?.ready ? total : (progress?.done ?? 0);
  return Array.from({ length: total }, (_, index) => index < done);
}

export const DEBRIEF_ANSWERS = [
  { key: 'well', label: 'Went well', note: 'Went well', tip: 'Mention something specific in your thank-you.' },
  { key: 'unsure', label: 'Not sure', note: 'Not sure how it went', tip: 'Most people feel this way. Write down the question that stuck.' },
  { key: 'not_great', label: 'Not great', note: 'Didn’t go great', tip: 'One rough round rarely decides it. Note what to change.' },
] as const;
export type DebriefAnswer = (typeof DEBRIEF_ANSWERS)[number]['key'];

/** Drafts, most recently updated first. */
export const savedRoles = (applications: JobApplication[]) =>
  applications.filter((a) => a.stage === 'draft' && !a.archived_at).sort((a, b) => b.updated_at.localeCompare(a.updated_at));
