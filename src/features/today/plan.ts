// Today's task list and suggestions (nudj-expo src/utils/today-plan.ts).
import type { UpcomingEvent } from '@/types/dashboard';
import { daysFromToday, formatTime, localDayKey, parseDate } from './dates';
import { NEXT_ACTION_TYPES, type TodayNudge } from './today';
import type { ToolIconKind } from './ToolIcon';

/** Due today, these are commitments, not suggestions. */
const REQUIRED_WHEN_DUE_TODAY = new Set<TodayNudge['type']>(['next_action_overdue', 'next_action_due', 'assessment_due', 'offer_deadline']);
const PRIORITY_ORDER: Record<TodayNudge['priority'], number> = { high: 0, medium: 1, low: 2 };
const FOLLOW_UP_TYPES = new Set<TodayNudge['type']>(['follow_up_suggestion', 'post_interview_follow_up']);
const BARE_FOLLOW_UP = /^\s*follow[\s-]?up\s*$/i;

/** A next action due after today: it joins the plan on its day. */
export function isForLater(nudge: TodayNudge, now: Date): boolean {
  if (!NEXT_ACTION_TYPES.has(nudge.type) || nudge.overdue) return false;
  const due = parseDate(nudge.dueAt);
  return !!due && daysFromToday(due, now) > 0;
}

/** Overdue, or a deadline-type action due today. */
export function isRequired(nudge: TodayNudge, now: Date): boolean {
  if (nudge.overdue) return true;
  const due = parseDate(nudge.dueAt);
  return REQUIRED_WHEN_DUE_TODAY.has(nudge.type) && !!due && daysFromToday(due, now) === 0;
}

const dueTime = (nudge: TodayNudge) => parseDate(nudge.dueAt)?.getTime() ?? Infinity;
const appliedTime = (nudge: TodayNudge) => parseDate(nudge.appliedAt)?.getTime() ?? -Infinity;

/** High, medium, low; then the soonest due; then the most recently applied. */
function bySuggestionOrder(a: TodayNudge, b: TodayNudge): number {
  return (
    PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority] ||
    dueTime(a) - dueTime(b) ||
    (appliedTime(b) > appliedTime(a) ? 1 : appliedTime(b) < appliedTime(a) ? -1 : 0)
  );
}

export type TodayPlan = { visible: TodayNudge[]; hidden: TodayNudge[] };

/** Required actions, then suggestions up to `target` (or exactly the `chosen` ones). */
export function buildTodayPlan(nudges: TodayNudge[], now: Date, target: number, chosen?: ReadonlySet<string> | null): TodayPlan {
  const forToday = nudges.filter((n) => !isForLater(n, now));
  const required = forToday.filter((n) => isRequired(n, now));
  const suggestions = forToday.filter((n) => !isRequired(n, now)).sort(bySuggestionOrder);
  const picked = chosen ? suggestions.filter((n) => chosen.has(n.id)) : suggestions.slice(0, Math.max(0, target - required.length));
  const pickedIds = new Set(picked.map((n) => n.id));
  return { visible: [...required, ...picked], hidden: suggestions.filter((n) => !pickedIds.has(n.id)) };
}

export type PlanChoice = { day: string; seen: ReadonlySet<string>; ids: ReadonlySet<string> };

/**
 * Keeps the day's pick of visible suggestions while they only shrink, so
 * clearing one never pulls a hidden one into view. Returns `previous` when nothing changed.
 */
export function choosePlan(previous: PlanChoice | null, nudges: TodayNudge[], now: Date, target: number): PlanChoice {
  const day = localDayKey(now);
  const sameDay = previous?.day === day ? previous : null;
  const current = new Set(nudges.map((n) => n.id));
  if (sameDay && [...current].every((id) => sameDay.seen.has(id))) return sameDay;
  const cleared = sameDay ? [...sameDay.seen].filter((id) => !current.has(id)).length : 0;
  const plan = buildTodayPlan(nudges, now, Math.max(0, target - cleared));
  return {
    day,
    seen: new Set([...(sameDay?.seen ?? []), ...current]),
    ids: new Set(plan.visible.filter((n) => !isRequired(n, now)).map((n) => n.id)),
  };
}

const includesCompany = (text: string, company: string) => !!company && text.toLowerCase().includes(company.toLowerCase());

/** The row's verb title, with the company, e.g. "Follow up with Linear". */
export function planTitle(nudge: TodayNudge): string {
  const { company, title } = nudge;
  if (nudge.type === 'interview_prep') return `Prepare for your ${company} interview`;
  if (FOLLOW_UP_TYPES.has(nudge.type) || BARE_FOLLOW_UP.test(title)) return `Follow up with ${company}`;
  if (includesCompany(title, company)) return title;
  if (nudge.type === 'assessment_due') return `Complete your ${company} assessment`;
  if (nudge.type === 'offer_deadline') return `Review your ${company} offer`;
  return `${title} · ${company}`;
}

/** The tick's label, named after what it records. */
export function planButtonLabel(nudge: TodayNudge): string {
  if (nudge.log.update.type === 'follow_up_sent') return 'Log follow-up';
  if (nudge.log.update.type === 'thank_you_sent') return 'Log thank-you';
  switch (nudge.type) {
    case 'interview_prep':
      return 'Mark prepared';
    case 'assessment_due':
      return 'Mark submitted';
    case 'offer_deadline':
      return 'Mark reviewed';
    default:
      return 'Mark done';
  }
}

export const startOfTomorrow = (now: Date) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);

/** Task list rows shown before "+{n} more today". */
export const PLAN_ROWS_SHOWN = 3;

type PlanRow = { kind: string; nudge: Pick<TodayNudge, 'dueAt' | 'overdue'> };
const hasTime = (date: Date) => date.getHours() !== 0 || date.getMinutes() !== 0 || date.getSeconds() !== 0;

/** 0 overdue, 1 timed today, 2 due today, 3 everything else, 4 check-ins. */
function planRowRank(row: PlanRow, now: Date): number {
  if (row.kind === 'check_in') return 4;
  if (row.kind === 'overdue' || row.nudge.overdue) return 0;
  const due = parseDate(row.nudge.dueAt);
  const today = !!due && daysFromToday(due, now) === 0;
  if (row.kind === 'prep' && today) return 1;
  if (row.kind === 'due_today') return today && due && hasTime(due) ? 1 : 2;
  if (row.kind === 'thank_you') return 2;
  return 3;
}

/** Overdue, timed today, due today, the rest, check-ins last. Stable for ties. */
export function sortPlanRows<T extends PlanRow>(rows: T[], now: Date): T[] {
  const due = (row: T) => parseDate(row.nudge.dueAt)?.getTime() ?? Infinity;
  return rows
    .map((row, index) => ({ row, index, rank: planRowRank(row, now) }))
    .sort((a, b) => a.rank - b.rank || due(a.row) - due(b.row) || a.index - b.index)
    .map(({ row }) => row);
}

export const moreTodayLabel = (hidden: number, expanded: boolean) => (hidden === 0 ? null : expanded ? 'Show less' : `+${hidden} more today`);

export type TomorrowItem = { key: string; title: string; time: string | null; icon: ToolIconKind; applicationSlug: string };

const EVENT_TITLES: Record<UpcomingEvent['type'], (company: string) => string> = {
  interview_scheduled: (company) => `${company} interview`,
  assessment_received: (company) => `${company} take-home due`,
  offer_received: (company) => `Respond to ${company}'s offer`,
};
export const EVENT_ICONS: Record<UpcomingEvent['type'], ToolIconKind> = {
  interview_scheduled: 'interview',
  assessment_received: 'assessment',
  offer_received: 'offer',
};

/** Tomorrow's events and next actions due tomorrow, date-only ones first, then by time. */
export function tomorrowItems(nudges: TodayNudge[], later: UpcomingEvent[], now: Date): TomorrowItem[] {
  const tomorrow = (value: string | null) => {
    const at = parseDate(value);
    return at && daysFromToday(at, now) === 1 ? at : null;
  };
  const events = later.flatMap((event) => {
    const at = tomorrow(event.scheduled_at);
    if (!at) return [];
    const item: TomorrowItem = {
      key: `event-${event.slug}`,
      title: EVENT_TITLES[event.type](event.company_name),
      time: hasTime(at) ? formatTime(at) : null,
      icon: EVENT_ICONS[event.type],
      applicationSlug: event.job_application_slug,
    };
    return [{ at, item }];
  });
  // An event's own next action ("Prepare for interview", "Complete assessment") is the event, already listed.
  const withEvent = new Map(later.filter((event) => tomorrow(event.scheduled_at)).map((event) => [event.job_application_slug, event.type]));
  const SAME_AS_EVENT: Record<UpcomingEvent['type'], RegExp> = { interview_scheduled: /interview/i, assessment_received: /assessment|take-home|take home/i, offer_received: /offer/i };
  const actions = nudges.flatMap((nudge) => {
    const at = tomorrow(nudge.dueAt);
    if (!at || !NEXT_ACTION_TYPES.has(nudge.type)) return [];
    const eventType = withEvent.get(nudge.applicationSlug);
    if (eventType && SAME_AS_EVENT[eventType].test(nudge.title)) return [];
    const item: TomorrowItem = {
      key: nudge.id,
      title: planTitle(nudge),
      time: hasTime(at) ? formatTime(at) : null,
      icon: 'note',
      applicationSlug: nudge.applicationSlug,
    };
    return [{ at, item }];
  });
  const order = ({ at, item }: { at: Date; item: TomorrowItem }) => (item.time ? at.getTime() : -Infinity);
  return [...events, ...actions].sort((a, b) => order(a) - order(b)).map(({ item }) => item);
}
