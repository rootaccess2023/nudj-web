/**
 * Applications' pure logic, ported from the app (nudj-expo utils/application-list,
 * utils/application-detail, utils/application-events): the list's groups and counts,
 * the detail's Next card and timeline, and the Log update options. Keep in step with it.
 */
import type { ApplicationEvent } from '@/types/application-event';
import type { ApplicationContact, JobApplication, JobApplicationStage, WorkMode } from '@/types/job-application';
import type { ApplicationUpdateType, ContactChannel, InterviewFormat } from '@/types/job-application-update';
import type { PrepProgress } from '@/types/shared';

/** The application with fields from newer APIs (Keep the whole job post). */
export type Application = JobApplication & { has_job_post?: boolean; job_post_captured_at?: string | null };

// --- Dates ----------------------------------------------------------------------

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function parseDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
/** Calendar days from `a` to `b`. */
export const daysBetween = (a: Date, b: Date) => Math.round((startOfDay(b) - startOfDay(a)) / DAY);
const daysFromToday = (date: Date, now: Date) => daysBetween(now, date);

/** "Thu 5 Nov". */
export const formatShortDay = (d: Date) => `${DAYS[d.getDay()].slice(0, 3)} ${d.getDate()} ${MONTHS[d.getMonth()]}`;
/** "Thu 19". */
export const formatWeekdayDay = (d: Date) => `${DAYS[d.getDay()].slice(0, 3)} ${d.getDate()}`;
/** "2:00 PM". */
export function ivTime(date: Date): string {
  const h = date.getHours();
  return `${h % 12 || 12}:${String(date.getMinutes()).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`;
}
/** "26 Oct", with the year only when it isn't this year. */
export function formatShortDate(date: Date, now = new Date()): string {
  return `${date.getDate()} ${MONTHS[date.getMonth()]}${date.getFullYear() !== now.getFullYear() ? ` ${date.getFullYear()}` : ''}`;
}
/** "6 Nov 2026". */
export const formatDate = (d: Date) => `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
/** "Tue 6 Oct, 2:00 PM". */
export const formatDateTime = (d: Date) => `${formatShortDay(d)}, ${ivTime(d)}`;
/** "Today · 2:00 PM", "Tomorrow · …", "Thu 19 Nov · …". */
export function dayAndTime(at: Date, now = new Date()): string {
  const n = daysBetween(now, at);
  return `${n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : n === -1 ? 'Yesterday' : formatShortDay(at)} · ${ivTime(at)}`;
}
/** A time at local midnight: the step only has a date. */
export const isDateOnly = (date: Date) => date.getHours() === 0 && date.getMinutes() === 0 && date.getSeconds() === 0;

/** "in 45 min", "in 3 hours", "tomorrow", "in 3 days"… */
export function ivCountdown(at: Date, now: Date): string {
  const minutes = Math.round((at.getTime() - now.getTime()) / MINUTE);
  const days = daysBetween(now, at);
  if (minutes <= 0 && minutes > -90) return minutes > -2 ? 'now' : `started ${-minutes} min ago`;
  if (minutes <= -90) return days === 0 ? 'earlier today' : -days === 1 ? 'yesterday' : `${-days} days ago`;
  if (minutes < 60) return `in ${minutes} min`;
  if (days === 0) {
    const hours = Math.round(minutes / 60);
    return `in ${hours} ${hours === 1 ? 'hour' : 'hours'}`;
  }
  if (days === 1) return 'tomorrow';
  if (days < 14) return `in ${days} days`;
  return `in ${Math.round(days / 7)} weeks`;
}

/** "today", "yesterday", "5 days ago", "3 weeks ago", "2 months ago". */
export function agoPhrase(days: number): string {
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  if (days < 14) return `${days} days ago`;
  if (days < 60) return `${Math.floor(days / 7)} weeks ago`;
  return `${Math.floor(days / 30)} months ago`;
}

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
const capitalise = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

// --- Stages and events ----------------------------------------------------------

export const STAGE_LABELS: Record<JobApplicationStage, string> = {
  draft: 'Not applied yet',
  applied: 'Applied',
  assessment: 'Assessment',
  interview: 'Interview',
  offer: 'Offer',
  rejected: 'Rejected',
  withdrawn: 'Withdrawn',
};
export const stageLabel = (stage: JobApplicationStage) => STAGE_LABELS[stage] ?? stage;
export const isClosedStage = (stage: JobApplicationStage) => stage === 'rejected' || stage === 'withdrawn';
const OPEN_STAGES: JobApplicationStage[] = ['draft', 'applied', 'assessment', 'interview', 'offer'];

export const STATUS_DESCRIPTIONS: Record<JobApplicationStage, string> = {
  draft: 'Saved, not applied yet',
  applied: 'Application sent',
  assessment: 'Working on a test or task',
  interview: 'Interviewing',
  offer: 'Offer received',
  rejected: 'Not moving forward',
  withdrawn: 'You stepped back',
};

/** Whether an update implying `implied` should move it there by default: only forward, never out of closed. */
export function suggestStageMove(current: JobApplicationStage, implied: JobApplicationStage): boolean {
  const from = OPEN_STAGES.indexOf(current);
  const to = OPEN_STAGES.indexOf(implied);
  return from !== -1 && to !== -1 && to > from;
}

export const EVENT_LABELS: Record<string, string> = {
  application_created: 'Application created',
  application_submitted: 'Application submitted',
  stage_changed: 'Stage changed',
  assessment_received: 'Assessment received',
  interview_scheduled: 'Interview scheduled',
  interview_completed: 'Interview completed',
  interview_cancelled: 'Interview cancelled',
  follow_up_sent: 'Follow-up sent',
  thank_you_sent: 'Thank-you note sent',
  recruiter_contacted: 'Recruiter got in touch',
  offer_received: 'Offer received',
  rejected: 'Application rejected',
  note_added: 'Note added',
  withdrawn: 'Application withdrawn',
  snoozed: 'Kept waiting',
  message_sent: 'Message sent',
  assessment_completed: 'Assessment completed',
  offer_reviewed: 'Offer reviewed',
  next_action_done: 'Next step done',
  interview_prep_done: 'Interview prep done',
};
export const eventTitle = (event: Pick<ApplicationEvent, 'title' | 'event_type'>) =>
  event.title?.trim() || EVENT_LABELS[event.event_type] || 'Update';
/** When it happened, else when it was recorded. */
export const eventDate = (event: Pick<ApplicationEvent, 'occurred_at' | 'created_at'>) => event.occurred_at ?? event.created_at;

const SCHEDULED_LABELS: Record<string, string> = { assessment_received: 'Due', interview_scheduled: 'Interview', offer_received: 'Respond by' };
export const scheduledLabel = (type: string) => SCHEDULED_LABELS[type] ?? 'Scheduled';

// The API records `to`/`from` and `format`; the prototype backend `to_stage`/`from_stage` and `interview_format`.
const meta = (event: ApplicationEvent) => event.metadata as Record<string, unknown>;
const metaTo = (e: ApplicationEvent) => (meta(e).to ?? meta(e).to_stage) as JobApplicationStage | undefined;
const metaFrom = (e: ApplicationEvent) => (meta(e).from ?? meta(e).from_stage) as JobApplicationStage | undefined;
export const metaFormat = (e: ApplicationEvent) => (meta(e).format ?? meta(e).interview_format) as InterviewFormat | undefined;

const CHANNEL_DETAIL: Record<ContactChannel, string> = {
  email: 'By email', phone: 'By phone', video: 'On a video call', linkedin: 'On LinkedIn', in_person: 'In person', other: 'Other',
};
export const INTERVIEW_FORMAT_LABELS: Record<InterviewFormat, string> = { phone: 'Phone call', video: 'Video call', onsite: 'On-site', other: 'Other' };
const IMPLIED_STAGE: Record<string, JobApplicationStage> = {
  assessment_received: 'assessment', interview_scheduled: 'interview', interview_completed: 'interview',
  offer_received: 'offer', rejected: 'rejected', withdrawn: 'withdrawn',
};

/** One line of extra context for an event: how, and the note. */
function activityDetail(event: ApplicationEvent): string | null {
  const channel = meta(event).channel as ContactChannel | undefined;
  const format = metaFormat(event);
  const to = metaTo(event);
  const parts: string[] = [];
  if (channel && CHANNEL_DETAIL[channel]) parts.push(CHANNEL_DETAIL[channel]);
  if (format && INTERVIEW_FORMAT_LABELS[format]) parts.push(INTERVIEW_FORMAT_LABELS[format]);
  if (to && event.event_type !== 'stage_changed' && IMPLIED_STAGE[event.event_type] !== to) parts.push(`Moved to ${stageLabel(to)}`);
  const note = event.notes?.trim().split('\n')[0];
  if (note) parts.push(note);
  return parts.length ? parts.join(' · ') : null;
}

/** Events in the order they were recorded (oldest first). */
const recorded = (events: ApplicationEvent[]) => [...events].sort((a, b) => a.created_at.localeCompare(b.created_at));

// --- List (the Applications tab) ------------------------------------------------

export type ApplicationGroup = 'offer' | 'interview' | 'assessment' | 'applied' | 'draft' | 'closed';
export type ApplicationTab = 'all' | 'offer' | 'interview' | 'assessment' | 'applied' | 'draft';
/** "Not applied" shows only while something is in it. */
export const TABS: ApplicationTab[] = ['all', 'offer', 'interview', 'assessment', 'applied', 'draft'];
export const TAB_LABELS: Record<ApplicationTab, string> = {
  all: 'All', offer: 'Offer', interview: 'Interview', assessment: 'Assessment', applied: 'Applied', draft: 'Not applied',
};
const ALL_GROUPS: ApplicationGroup[] = ['offer', 'interview', 'assessment', 'applied', 'draft'];
export const GROUP_HEADINGS: Record<ApplicationGroup, string> = {
  offer: 'Offer', interview: 'Interview', assessment: 'Assessment', applied: 'Applied', draft: 'Not applied yet', closed: 'Closed',
};
const GROUP_OF: Record<JobApplicationStage, ApplicationGroup> = {
  offer: 'offer', interview: 'interview', assessment: 'assessment', applied: 'applied', draft: 'draft', rejected: 'closed', withdrawn: 'closed',
};

export type Listed = Application & {
  group: ApplicationGroup;
  isOverdue: boolean;
  isDueToday: boolean;
  isQuiet: boolean;
  isWaiting: boolean;
  appliedDaysAgo: number | null;
  lastNewsDaysAgo: number | null;
  savedDaysAgo: number | null;
  rank: number;
};

const INTERVIEW_STEP = /interview|prep/i;
const REPLY_STEP = /offer|reply|respond|decide|deadline/i;

/**
 * The application's next step and when it's due: what the list row and the Next card both show.
 * A closed application has none, and an interview's prep left over once there's an offer doesn't count.
 */
export function currentStep(a: Pick<JobApplication, 'stage' | 'next_action' | 'next_action_at'>): { text: string; at: Date | null } | null {
  const text = a.next_action?.trim();
  if (!text || isClosedStage(a.stage)) return null;
  if (a.stage === 'offer' && INTERVIEW_STEP.test(text)) return null;
  return { text, at: parseDate(a.next_action_at) };
}

/**
 * When to reply to an offer: the reminder about replying (where a changed deadline goes), else the date
 * recorded with the offer. Never a date from an earlier stage, so an offer can have no deadline yet.
 */
export function offerDeadline(application: Application, events: ApplicationEvent[]): Date | null {
  const offerEvent = recorded(events).reverse().find((e) => e.event_type === 'offer_received');
  const step = currentStep(application);
  return (step?.at && REPLY_STEP.test(step.text) ? step.at : null) ?? parseDate(offerEvent?.scheduled_at);
}

export function toListed(application: Application, now = new Date()): Listed {
  const group = GROUP_OF[application.stage];
  const open = group !== 'closed';
  const nextAt = currentStep(application)?.at ?? null;
  const day = nextAt ? daysFromToday(nextAt, now) : null;
  // A date-only step is due all day; a timed one is overdue once its time passes.
  const isOverdue = open && !!nextAt && day !== null && (day < 0 || (day === 0 && !isDateOnly(nextAt) && nextAt < now));
  const isDueToday = open && !!nextAt && day === 0 && !isOverdue;
  const isQuiet = open && !!application.gone_quiet && !isOverdue && !isDueToday;
  const isWaiting = open && !nextAt && !isQuiet;
  const ago = (value: string | null | undefined) => {
    const d = parseDate(value);
    return d ? Math.max(0, -daysFromToday(d, now)) : null;
  };
  const rank = group === 'closed' ? 5 : isOverdue ? 0 : isDueToday ? 1 : isQuiet ? 4 : isWaiting ? 3 : 2;
  return {
    ...application, group, isOverdue, isDueToday, isQuiet, isWaiting, rank,
    appliedDaysAgo: ago(application.applied_at), lastNewsDaysAgo: ago(application.last_news_at), savedDaysAgo: ago(application.created_at),
  };
}

const timeOf = (value: string | null) => parseDate(value)?.getTime() ?? null;

/** Same rank: soonest next step first, then most recently applied. */
export function compareImportance(a: Listed, b: Listed): number {
  if (a.rank !== b.rank) return a.rank - b.rank;
  const nextA = currentStep(a)?.at?.getTime() ?? Infinity;
  const nextB = currentStep(b)?.at?.getTime() ?? Infinity;
  if (nextA !== nextB) return nextA - nextB;
  return (timeOf(b.applied_at) ?? -Infinity) - (timeOf(a.applied_at) ?? -Infinity);
}

export const matchesQuery = (a: JobApplication, query: string) =>
  `${a.company_name}\n${a.job_title}`.toLowerCase().includes(query.trim().toLowerCase());

/** A group with more than this many rows hides its waiting ones behind "+{n} waiting to hear". */
const COLLAPSE_AFTER = 5;

export type GroupModel = { group: ApplicationGroup; count: number; rows: Listed[]; visible: Listed[]; hiddenWaiting: Listed[]; quiet: Listed[] };
export type ListModel = {
  counts: Record<ApplicationTab, number>;
  groups: GroupModel[];
  urgent: { overdue: number; dueToday: number; items: Listed[] };
  closed: Listed[];
};

export function listModel(applications: Listed[]): ListModel {
  const sorted = [...applications].sort(compareImportance);
  const groups = ALL_GROUPS.flatMap((group): GroupModel[] => {
    const members = sorted.filter((a) => a.group === group);
    if (!members.length) return [];
    const rows = members.filter((a) => !a.isQuiet);
    const waiting = rows.filter((a) => a.isWaiting);
    const collapse = rows.length > COLLAPSE_AFTER && waiting.length > 0;
    return [{
      group, count: members.length, rows, quiet: members.filter((a) => a.isQuiet),
      visible: collapse ? rows.filter((a) => !a.isWaiting) : rows, hiddenWaiting: collapse ? waiting : [],
    }];
  });
  const countOf = (group: ApplicationGroup) => groups.find((g) => g.group === group)?.count ?? 0;
  const items = groups.flatMap((g) => g.rows).filter((a) => a.isOverdue || a.isDueToday).sort(compareImportance);
  return {
    counts: {
      all: groups.reduce((n, g) => n + g.count, 0),
      offer: countOf('offer'), interview: countOf('interview'), assessment: countOf('assessment'), applied: countOf('applied'), draft: countOf('draft'),
    },
    groups,
    urgent: { overdue: items.filter((a) => a.isOverdue).length, dueToday: items.filter((a) => a.isDueToday).length, items },
    closed: sorted.filter((a) => a.group === 'closed'),
  };
}

export type RightLabel = { text: string; tone: 'overdue' | 'today' | 'later' };

/** The row's right-hand label: "Overdue 3d", "Today 2:00 PM", "Due today", "Thu 19 · 10:00 AM", "Reply by Fri 20". */
export function rightLabel(a: Listed, now = new Date()): RightLabel | null {
  if (a.isQuiet) return null;
  const at = currentStep(a)?.at;
  if (!at) return null;
  if (a.isOverdue) {
    const days = Math.max(0, -daysFromToday(at, now));
    return { text: days === 0 ? 'Overdue today' : `Overdue ${days}d`, tone: 'overdue' };
  }
  if (a.isDueToday) return { text: isDateOnly(at) ? 'Due today' : `Today ${ivTime(at)}`, tone: 'today' };
  const day = shortDay(at, now);
  if (!isDateOnly(at)) return { text: `${day} · ${ivTime(at)}`, tone: 'later' };
  return { text: a.stage === 'offer' ? `Reply by ${day}` : `Due ${day}`, tone: 'later' };
}

const PAST_APPLYING = new Set<JobApplicationStage>(['interview', 'assessment', 'offer']);

/** The row's last line: the next step, else "Waiting to hear" and how long it's been. */
export function nextStepLine(a: Listed): string {
  if (a.group === 'closed') return a.lastNewsDaysAgo == null ? 'Closed' : `Closed ${agoPhrase(a.lastNewsDaysAgo)}`;
  const step = currentStep(a);
  if (step) return step.text;
  // As the Next card says it (nextCardState): an offer to review, with or without a reply date.
  if (a.stage === 'offer') return 'Review offer · No deadline yet';
  if (a.stage === 'draft') return a.savedDaysAgo == null ? 'Not applied yet' : `Saved ${agoPhrase(a.savedDaysAgo)}`;
  const sinceNews = PAST_APPLYING.has(a.stage) ? a.lastNewsDaysAgo : null;
  if (sinceNews != null) return sinceNews === 0 ? 'Waiting to hear · last update today' : `Waiting to hear · last update ${plural(sinceNews, 'day')} ago`;
  const days = a.appliedDaysAgo;
  if (days == null) return 'Waiting to hear';
  return days === 0 ? 'Waiting to hear · applied today' : `Waiting to hear · applied ${plural(days, 'day')} ago`;
}

/** "Spotify, Duolingo and Revolut", or "Spotify, Duolingo and 3 more". */
export function quietNames(quiet: Pick<JobApplication, 'company_name'>[]): string {
  const names = quiet.map((a) => a.company_name);
  if (names.length <= 3) return names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
  return `${names.slice(0, 2).join(', ')} and ${names.length - 2} more`;
}

type StageTab = Exclude<ApplicationTab, 'all'>;
const TAB_NOUNS: Record<StageTab, [string, string]> = {
  offer: ['offer', 'offers'], interview: ['interview', 'interviews'], assessment: ['assessment', 'assessments'],
  applied: ['application waiting to hear', 'applications waiting to hear'],
  draft: ['application not sent yet', 'applications not sent yet'],
};
const NEXT_BEST: Record<StageTab, StageTab[]> = {
  offer: ['interview', 'assessment', 'applied'], interview: ['assessment', 'applied', 'offer'],
  assessment: ['interview', 'applied', 'offer'], applied: ['interview', 'assessment', 'offer'], draft: ['applied', 'interview', 'assessment', 'offer'],
};
const EMPTY_COPY: Record<StageTab, { title: string; tail: string }> = {
  offer: { title: 'No offers yet', tail: 'Offers show up here once you log one.' },
  interview: { title: 'No interviews yet', tail: 'Interviews show up here once you log one.' },
  assessment: { title: 'No assessments yet', tail: 'Tests and take-home tasks show up here once you log one.' },
  applied: { title: 'Nothing waiting to hear', tail: 'Applications you’ve sent show up here.' },
  draft: { title: 'Nothing waiting to send', tail: 'Jobs you’ve saved but not applied to show up here.' },
};

/** An empty tab's card: title, one helpful line, and the next-best tab to see. */
export function emptyTabCopy(tab: StageTab, counts: Record<ApplicationTab, number>) {
  const { title, tail } = EMPTY_COPY[tab];
  const next = NEXT_BEST[tab].find((other) => counts[other] > 0) ?? null;
  if (!next) return { title, line: tail, next: null };
  const n = counts[next];
  const [one, many] = TAB_NOUNS[next];
  const what = next === 'applied' ? `${n} ${n === 1 ? one : many}.` : `${n} ${n === 1 ? one : many} in progress.`;
  return { title, line: `${what} ${tail}`, next: { tab: next, label: `See ${next === 'applied' ? 'applied' : TAB_NOUNS[next][1]}` } };
}

/** "Last applied 3 days ago", from the most recent applied date. */
export function lastAppliedLine(applications: Listed[]): string | null {
  const days = applications.reduce<number | null>((min, a) => (a.appliedDaysAgo !== null && (min === null || a.appliedDaysAgo < min) ? a.appliedDaysAgo : min), null);
  if (days === null) return null;
  const when = days === 0 ? 'today' : days === 1 ? 'yesterday' : days < 14 ? `${days} days ago` : days < 60 ? `${Math.floor(days / 7)} weeks ago` : 'over 2 months ago';
  return `Last applied ${when}`;
}

// --- Usage meter (Free plan) -----------------------------------------------------

/** Control Center's default copy (app-config); %{x} are filled in. */
export function usageMeter({ used, limit, active, closed }: { used: number; limit: number; active: number; closed: number }) {
  const state = used > limit ? 'over' : used === limit ? 'at' : 'near';
  const fill = (t: string) =>
    t.replace(/%\{(\w+)\}/g, (_, k: string) => String({ used, limit, active, closed, to_archive: Math.max(0, used - limit + 1) }[k] ?? ''));
  const label = {
    near: '**%{used} of %{limit}** free applications',
    at: '**All %{limit} used** · free applications',
    over: '**%{used} applications** · free plan holds %{limit}',
  }[state];
  const [, before, bold, after] = /^(.*?)\*\*(.+?)\*\*(.*)$/.exec(fill(label)) ?? ['', fill(label), '', ''];
  const detail = state === 'at' ? 'Archive some to add more.' : state === 'over' ? fill('Everything stays; archive %{to_archive} to add new ones.') : '';
  return {
    full: state !== 'near',
    line: { before, bold, after },
    progress: state === 'near' && limit > 0 ? Math.min(1, used / limit) : 1,
    breakdown: [fill('%{active} active · %{closed} closed · both count toward the limit'), detail].filter(Boolean).join('. '),
    archive: closed > 0
      ? { title: fill('Archive %{closed} closed'), sub: closed === 1 ? 'Frees 1 slot · nothing is deleted' : fill('Frees %{closed} slots · nothing is deleted') }
      : null,
    upgrade: { title: 'Upgrade to Nudj Pro', sub: 'Unlimited applications, notes and insights' },
  };
}

// --- Detail: interviews and the Next card ----------------------------------------

/** An interview counts as over this long after it starts. */
const INTERVIEW_LENGTH_MS = 90 * MINUTE;
const SOON_MS = 60 * MINUTE;
export const QUIET_SNOOZE_DAYS = 21;

export type BookedInterview = { event: ApplicationEvent; at: Date; status: 'scheduled' | 'cancelled' | 'completed' };

/**
 * Booked interviews. A booking made with Reschedule (metadata.reschedules) replaces the one it moves;
 * any other booking is another round, so two can be on the calendar at once. Cancelled and
 * completed apply to the earliest one still scheduled.
 */
export function bookedInterviews(events: ApplicationEvent[]): BookedInterview[] {
  const booked: BookedInterview[] = [];
  const earliestScheduled = () => booked.filter((b) => b.status === 'scheduled').sort((a, b) => a.at.getTime() - b.at.getTime())[0];
  for (const event of recorded(events)) {
    if (event.event_type === 'interview_scheduled') {
      const at = parseDate(event.scheduled_at);
      if (!at) continue;
      const moves = meta(event).reschedules;
      const found = typeof moves === 'string' ? booked.findIndex((b) => b.event.slug === moves && b.status === 'scheduled') : -1;
      if (found >= 0) booked[found] = { event, at, status: 'scheduled' };
      else booked.push({ event, at, status: 'scheduled' });
    } else if (event.event_type === 'interview_cancelled' || event.event_type === 'interview_completed') {
      const target = earliestScheduled();
      if (target) target.status = event.event_type === 'interview_cancelled' ? 'cancelled' : 'completed';
    }
  }
  return booked;
}

/** The next interview that hasn't ended, or null. */
export function currentInterview(events: ApplicationEvent[], now = new Date()): BookedInterview | null {
  return (
    bookedInterviews(events)
      .filter((i) => i.status === 'scheduled' && i.at.getTime() + INTERVIEW_LENGTH_MS > now.getTime())
      .sort((a, b) => a.at.getTime() - b.at.getTime())[0] ?? null
  );
}

function interviewWith(event: ApplicationEvent): string | null {
  const name = typeof meta(event).name === 'string' ? (meta(event).name as string).trim() : '';
  const f = metaFormat(event);
  const format = f && INTERVIEW_FORMAT_LABELS[f] ? INTERVIEW_FORMAT_LABELS[f] : null;
  if (format && name) return `${format} with ${name}`;
  return format ?? (name ? `With ${name}` : null);
}

/** Join call shows from 30 minutes before the start until an hour after. */
export function inJoinWindow(at: Date, now: Date): boolean {
  const minutes = (at.getTime() - now.getTime()) / MINUTE;
  return minutes <= 30 && minutes >= -60;
}

export function meetingUrl(event: ApplicationEvent | null | undefined): string | null {
  const url = event && meta(event).meeting_url;
  return typeof url === 'string' && /^https?:\/\//i.test(url) ? url : null;
}

export function safeWebUrl(url: string | null | undefined): string | null {
  return url && /^https?:\/\/\S+$/i.test(url.trim()) ? url.trim() : null;
}

function eyebrowWhen(at: Date, now: Date): string {
  const days = daysBetween(now, at);
  if (days === 0) return `TODAY ${ivTime(at)}`;
  if (days === 1) return `TOMORROW ${ivTime(at)}`;
  return `${formatShortDay(at).toUpperCase()} · ${ivTime(at)}`;
}

export function quietDays(application: Application, now = new Date()): number {
  const since = parseDate(application.last_news_at) ?? parseDate(application.applied_at) ?? parseDate(application.created_at);
  return since ? Math.max(0, daysBetween(since, now)) : 0;
}

export function furthestStage(application: Application, events: ApplicationEvent[]): JobApplicationStage {
  const reached = [application.stage, ...events.flatMap((e) => [metaFrom(e), metaTo(e)])].filter(
    (stage): stage is JobApplicationStage => OPEN_STAGES.includes(stage as JobApplicationStage),
  );
  return reached.sort((a, b) => OPEN_STAGES.indexOf(b) - OPEN_STAGES.indexOf(a))[0] ?? 'applied';
}

/** Where Reopen goes: the stage before it closed, else the furthest it reached. */
export function reopenStage(application: Application, events: ApplicationEvent[]): JobApplicationStage {
  const closing = recorded(events).reverse().find((e) => e.event_type === 'stage_changed' && isClosedStage(metaTo(e) as JobApplicationStage));
  const from = closing && metaFrom(closing);
  return from && OPEN_STAGES.includes(from) ? from : furthestStage(application, events);
}

function closedAt(application: Application, events: ApplicationEvent[]): Date | null {
  const closing = recorded(events)
    .reverse()
    .find((e) => e.event_type === 'rejected' || e.event_type === 'withdrawn' || (e.event_type === 'stage_changed' && isClosedStage(metaTo(e) as JobApplicationStage)));
  return parseDate(closing ? eventDate(closing) : application.updated_at);
}

export const DETAIL_DEBRIEF = [
  { key: 'well', label: 'Went well', note: 'Went well', advice: 'Saved. Mention something specific in your thank-you.' },
  { key: 'unsure', label: 'Not sure', note: 'Not sure how it went', advice: 'Saved. Write down the question that stuck.' },
  { key: 'not_great', label: 'Not great', note: 'Didn’t go great', advice: 'Saved. One rough round rarely decides it.' },
] as const;
export type DetailDebrief = (typeof DETAIL_DEBRIEF)[number]['key'];

type CardBase = { eyebrow: string; title: string; sub: string };
export type NextCard =
  | (CardBase & { kind: 'soon'; interview: BookedInterview; prep: PrepProgress | null })
  | (CardBase & { kind: 'prep'; interview: BookedInterview; prep: PrepProgress | null })
  | (CardBase & { kind: 'after'; interview: BookedInterview })
  | (CardBase & { kind: 'offer'; offerEvent: ApplicationEvent | null; deadline: Date | null })
  | (CardBase & { kind: 'step'; due: Date; overdue: boolean; draft: boolean; action: StepAction })
  | (CardBase & { kind: 'quiet'; snoozeUntil: Date; followedUp: boolean })
  | (CardBase & { kind: 'early'; reminder: Date | null; suggest: Date })
  | (CardBase & { kind: 'draft' })
  | (CardBase & { kind: 'waiting'; ask: 'thank_you' | 'check_in' | null; reminder: Date | null; suggest: Date | null })
  | (CardBase & { kind: 'closed'; stage: 'rejected' | 'withdrawn'; body: string });

export type StepAction = 'follow_up' | 'submit' | 'done';
export function stepAction(step: string, stage: JobApplicationStage): StepAction {
  if (/follow|check in|chase|reply/i.test(step)) return 'follow_up';
  if (stage === 'assessment' || /assessment|take-home/i.test(step)) return 'submit';
  return 'done';
}
export const STEP_BUTTON: Record<StepAction, string> = { follow_up: 'I’ve followed up', submit: 'I’ve submitted it', done: 'Mark done' };

function at9(date: Date): Date {
  const d = new Date(date);
  d.setHours(9, 0, 0, 0);
  return d;
}
/** "Wed 18" within 5 days either way, else with the month: "Mon 23 Nov". */
export function shortDay(date: Date, now = new Date()): string {
  return Math.abs(daysBetween(now, date)) <= 5 ? formatWeekdayDay(date) : formatShortDay(date);
}

function dueEyebrow(at: Date, overdue: boolean, now: Date): string {
  if (overdue) return `OVERDUE · WAS DUE ${formatShortDay(at).toUpperCase()}`;
  const days = daysBetween(now, at);
  const day = days === 0 ? 'TODAY' : days === 1 ? 'TOMORROW' : formatShortDay(at).toUpperCase();
  return isDateOnly(at) ? `DUE ${day}` : `DUE ${day} · ${ivTime(at)}`;
}

const CLOSED_AFTER: Partial<Record<JobApplicationStage, string>> = {
  draft: 'before you applied', applied: 'after you applied', assessment: 'at the assessment stage', interview: 'after interviewing', offer: 'at the offer stage',
};
const daysSince = (then: Date, now: Date) => Math.max(0, daysBetween(then, now));
const INTERVIEW_REPLY_DAYS = 5;
const THANK_YOU_DAYS = 2;
const APPLIED_REPLY_DAYS = 14;

/** The Next card: the one thing to do next. Checked in order: closed, soon, prep, after, offer, step, quiet, early, draft, waiting. */
export function nextCardState(application: Application, events: ApplicationEvent[], now = new Date(), prep: PrepProgress | null = null): NextCard | null {
  if (application.archived_at) return null;

  if (isClosedStage(application.stage)) {
    const at = closedAt(application, events);
    const rejected = application.stage === 'rejected';
    const reached = CLOSED_AFTER[furthestStage(application, events)] ?? 'after you applied';
    return {
      kind: 'closed',
      eyebrow: 'CLOSED',
      stage: rejected ? 'rejected' : 'withdrawn',
      title: rejected ? 'They went with someone else' : 'You withdrew',
      sub: `Closed ${at ? `${formatShortDate(at, now)} ` : ''}${reached}.`,
      body: rejected ? 'Reopen it if they get back in touch.' : 'Reopen it if you change your mind.',
    };
  }

  // An offer outranks any interview still on the calendar.
  if (application.stage === 'offer') {
    const offerEvent = recorded(events).reverse().find((e) => e.event_type === 'offer_received') ?? null;
    const replyBy = offerDeadline(application, events);
    const daysLeft = replyBy ? daysBetween(now, replyBy) : null;
    const terms = offerEvent?.notes?.trim().split('\n')[0] || null;
    const when =
      daysLeft === null ? 'OFFER · NO DEADLINE YET'
        : daysLeft < 0 ? 'OFFER · REPLY DATE PASSED'
          : daysLeft === 0 ? 'OFFER · REPLY TODAY'
            : daysLeft === 1 ? 'OFFER · REPLY BY TOMORROW'
              : `OFFER · REPLY BY ${formatShortDay(replyBy!).toUpperCase()}`;
    return { kind: 'offer', eyebrow: when, title: `Review the offer from ${application.company_name}`, sub: terms || 'Take your time to look it over.', offerEvent, deadline: replyBy };
  }

  const next = currentInterview(events, now);
  if (next) {
    const until = next.at.getTime() - now.getTime();
    if (until <= SOON_MS) {
      return {
        kind: 'soon',
        eyebrow: until > 0 ? `STARTS IN ${Math.max(0, Math.ceil(until / MINUTE))} MIN · ${ivTime(next.at)}` : `STARTED · ${ivTime(next.at)}`,
        title: meetingUrl(next.event) ? 'Get ready to join' : 'Get ready',
        sub: interviewWith(next.event) ?? capitalise(ivCountdown(next.at, now)),
        interview: next,
        prep,
      };
    }
    return {
      kind: 'prep',
      eyebrow: eyebrowWhen(next.at, now),
      title: prep?.ready ? 'You’re ready for this one' : 'Prep for your interview',
      sub: [interviewWith(next.event), ivCountdown(next.at, now)].filter(Boolean).join(' · '),
      interview: next,
      prep,
    };
  }

  const finished = bookedInterviews(events)
    .filter((i) => i.status === 'scheduled')
    .find((i) => {
      const since = now.getTime() - i.at.getTime();
      return since >= INTERVIEW_LENGTH_MS && since < DAY + INTERVIEW_LENGTH_MS;
    });
  if (finished) {
    return { kind: 'after', eyebrow: 'JUST FINISHED', title: 'How did it go?', sub: 'A quick note now makes the next round easier.', interview: finished };
  }

  const listed = toListed(application, now);
  const step = currentStep(application);
  const due = step?.at;
  if (step && due) {
    const assessment = recorded(events).reverse().find((e) => e.event_type === 'assessment_received');
    const action = stepAction(step.text, application.stage);
    const context =
      application.stage === 'assessment'
        ? assessment?.notes?.trim().split('\n')[0] || null
        : application.stage === 'draft'
          ? `Saved ${agoPhrase(daysSince(parseDate(application.created_at) ?? now, now))}`
          : null;
    return {
      kind: 'step',
      action,
      eyebrow: dueEyebrow(due, listed.isOverdue, now),
      title: capitalise(step.text),
      sub:
        context ?? (action === 'follow_up' ? 'A short note asking for an update is fine.' : listed.isOverdue ? 'Still worth doing. Mark it done when it’s done.' : 'Mark it done when it’s done.'),
      due,
      overdue: listed.isOverdue,
      draft: application.stage === 'draft',
    };
  }

  if (application.gone_quiet) {
    const days = quietDays(application, now);
    const since = parseDate(application.last_news_at) ?? parseDate(application.applied_at);
    const followedUp = events.some((e) => e.event_type === 'follow_up_sent');
    return {
      kind: 'quiet',
      eyebrow: `QUIET FOR ${days} ${days === 1 ? 'DAY' : 'DAYS'}`,
      title: followedUp ? 'Follow up once more, or let it go' : 'Send a short follow-up',
      sub: since ? `No reply since ${formatShortDate(since, now)}.${followedUp ? '' : ' One polite check-in is normal.'}` : 'One polite check-in is normal.',
      snoozeUntil: new Date(now.getTime() + QUIET_SNOOZE_DAYS * DAY),
      followedUp,
    };
  }

  const applied = parseDate(application.applied_at);
  const scheduledAhead = events.some((e) => (parseDate(e.scheduled_at)?.getTime() ?? 0) > now.getTime());
  if (application.stage === 'applied' && applied && now.getTime() - applied.getTime() < 7 * DAY && !scheduledAhead) {
    const reminder = parseDate(application.next_action_at);
    const checkIn = reminder ?? at9(new Date(applied.getTime() + 7 * DAY));
    return {
      kind: 'early',
      eyebrow: 'JUST APPLIED',
      title: `Check in on ${shortDay(checkIn, now)}`,
      sub: `Applied ${agoPhrase(daysSince(applied, now))}. If there’s no reply by then, a short note is fine.`,
      reminder,
      suggest: checkIn,
    };
  }

  if (application.stage === 'draft') {
    const saved = parseDate(application.created_at);
    return {
      kind: 'draft',
      eyebrow: 'NOT APPLIED YET',
      title: `Apply to ${application.company_name}`,
      sub: saved ? `Saved ${agoPhrase(daysSince(saved, now))}. Mark it applied once it’s sent.` : 'Mark it applied once it’s sent.',
    };
  }

  const reminder = parseDate(application.next_action_at);
  const lastInterview = bookedInterviews(events).filter((i) => i.status !== 'cancelled' && i.at.getTime() < now.getTime()).pop();
  if (application.stage === 'interview' && lastInterview) {
    const days = daysSince(lastInterview.at, now);
    const thanked = events.some((e) => e.event_type === 'thank_you_sent' && new Date(eventDate(e)) >= lastInterview.at);
    const since = days === 0 ? 'Your interview was today' : `${plural(days, 'day')} since your interview`;
    if (!thanked && days <= THANK_YOU_DAYS) {
      return { kind: 'waiting', ask: 'thank_you', eyebrow: 'WAITING TO HEAR', title: 'Send a thank-you', sub: `${since}. A short note while it’s fresh.`, reminder, suggest: null };
    }
    if (days >= INTERVIEW_REPLY_DAYS) {
      return { kind: 'waiting', ask: 'check_in', eyebrow: 'WAITING TO HEAR', title: 'Ask about next steps', sub: `${since}. A short check-in is normal.`, reminder, suggest: null };
    }
    const checkIn = new Date(lastInterview.at.getTime() + INTERVIEW_REPLY_DAYS * DAY);
    return {
      kind: 'waiting', ask: null, eyebrow: 'WAITING TO HEAR', title: `Check in on ${shortDay(checkIn, now)}`,
      sub: `${since}. If there’s no reply by then, a short note is fine.`, reminder, suggest: at9(checkIn),
    };
  }
  if (application.stage === 'applied' || application.stage === 'assessment') {
    const followUp = recorded(events).reverse().find((e) => e.event_type === 'follow_up_sent');
    const from = parseDate(followUp ? eventDate(followUp) : null) ?? parseDate(application.last_news_at) ?? applied;
    if (from) {
      const days = daysSince(from, now);
      const what = followUp ? 'your follow-up' : application.stage === 'assessment' ? 'your last update' : 'you applied';
      if (days >= APPLIED_REPLY_DAYS) {
        return {
          kind: 'waiting', ask: 'check_in', eyebrow: 'WAITING TO HEAR', title: followUp ? 'Follow up once more' : 'Send a short follow-up',
          sub: `${plural(days, 'day')} since ${what}. If it stays quiet, it’s fine to close it.`, reminder, suggest: null,
        };
      }
      const checkIn = new Date(from.getTime() + APPLIED_REPLY_DAYS * DAY);
      return {
        kind: 'waiting', ask: null, eyebrow: 'WAITING TO HEAR', title: `Check in on ${shortDay(checkIn, now)}`,
        sub: `${days === 0 ? (followUp ? 'You followed up today' : 'Updated today') : `${plural(days, 'day')} since ${what}`}. No reply yet is normal.`,
        reminder, suggest: at9(checkIn),
      };
    }
  }
  return null;
}

/** A second due thing the card isn't showing: the step when overdue or due today. */
export function alsoDue(application: Application, card: NextCard | null, now = new Date()): { text: string; overdue: boolean } | null {
  if (!card || card.kind === 'step' || card.kind === 'closed' || card.kind === 'offer') return null;
  const current = currentStep(application);
  const step = current?.text;
  const due = current?.at;
  if (!step || !due) return null;
  const listed = toListed(application, now);
  if (!listed.isOverdue && !listed.isDueToday) return null;
  if ((card.kind === 'prep' || card.kind === 'soon' || card.kind === 'after') && daysBetween(card.interview.at, due) === 0) return null;
  return { text: `Also: ${capitalise(step)} · ${listed.isOverdue ? `overdue since ${shortDay(due, now)}` : 'due today'}`, overdue: listed.isOverdue };
}

/** "Wed 18, 9 AM" ("Mon 23 Nov, 9 AM" further out). */
export function reminderLabel(at: Date, now = new Date()): string {
  const h = at.getHours();
  const m = at.getMinutes();
  return `${shortDay(at, now)}, ${h % 12 || 12}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h >= 12 ? 'PM' : 'AM'}`;
}

/** The prep button's label, as everywhere in the app. */
export function prepButton(p: PrepProgress | null, ready: boolean): string {
  if (ready || p?.ready) return 'Review prep';
  if (p?.started) return 'Continue prep';
  return 'Start prep';
}

// --- Timeline -----------------------------------------------------------------------

/** A note's title and sub-line: before a ':' in the first 32 characters, else its first four words. */
export function noteTitle(text: string): { title: string; sub: string | null } {
  const clean = text.trim().replace(/\s+/g, ' ');
  const colon = clean.indexOf(':');
  if (colon > 0 && colon < 32) {
    const rest = clean.slice(colon + 1).trim();
    return { title: clean.slice(0, colon).trim(), sub: rest ? capitalise(rest) : null };
  }
  const words = clean.split(' ');
  if (words.length <= 4) return { title: clean, sub: null };
  return { title: `${words.slice(0, 4).join(' ')}…`, sub: clean };
}

export type TimelineIcon = 'interview' | 'followup' | 'goal' | 'search' | 'ghosted' | 'assessment' | 'offer' | 'note' | 'closed' | 'withdrawn';
export const TIMELINE_ICONS: Record<string, TimelineIcon> = {
  application_created: 'search', application_submitted: 'search', stage_changed: 'goal', assessment_received: 'assessment',
  interview_scheduled: 'interview', interview_completed: 'interview', interview_cancelled: 'interview', follow_up_sent: 'followup',
  thank_you_sent: 'followup', recruiter_contacted: 'followup', offer_received: 'offer', rejected: 'closed', note_added: 'note',
  withdrawn: 'withdrawn', snoozed: 'ghosted', message_sent: 'followup', assessment_completed: 'assessment', offer_reviewed: 'offer',
  next_action_done: 'goal', interview_prep_done: 'interview',
};

export type TimelineRow = {
  slug: string; icon: TimelineIcon; title: string; sub: string | null; isNote: boolean; reply: boolean; routine: boolean; date: string | null;
  /** The event can be opened (an interview, offer or assessment). */
  openable: boolean;
};

function happenedAt(event: ApplicationEvent): Date | null {
  return (event.event_type === 'interview_scheduled' ? parseDate(event.scheduled_at) : null) ?? parseDate(eventDate(event));
}

function timelineDate(date: Date, now: Date): string {
  const days = daysBetween(now, date);
  if (days === 0) return 'Today';
  if (days === -1) return 'Yesterday';
  if (days === 1) return 'Tomorrow';
  return formatShortDate(date, now);
}

const OPENABLE = new Set(['interview_scheduled', 'offer_received', 'assessment_received']);

/** The timeline, newest first by when things happened, down to where it started. */
export function timelineRows(events: ApplicationEvent[], now: Date, application: Application): TimelineRow[] {
  const created = (e: ApplicationEvent) => e.event_type === 'application_created';
  const ordered = [...events].reverse().sort((a, b) => {
    if (created(a) !== created(b)) return created(a) ? 1 : -1;
    return (happenedAt(b)?.getTime() ?? 0) - (happenedAt(a)?.getTime() ?? 0);
  });
  const fate = new Map(bookedInterviews(events).map((b) => [b.event.slug, b.status]));
  // A completed interview is one row, with the booking's how and the debrief.
  const completedBy = new Map<string, ApplicationEvent>();
  let lastBooking: ApplicationEvent | null = null;
  for (const e of recorded(events)) {
    if (e.event_type === 'interview_scheduled' && parseDate(e.scheduled_at)) lastBooking = e;
    else if (e.event_type === 'interview_completed' && lastBooking) {
      completedBy.set(e.slug, lastBooking);
      lastBooking = null;
    }
  }
  const merged = new Set([...completedBy.values()].map((e) => e.slug));
  return ordered.filter((event) => !merged.has(event.slug)).map((event): TimelineRow => {
    if (event.event_type === 'application_created') {
      const applied = parseDate(application.applied_at);
      const source = application.source?.trim();
      const when = applied ?? parseDate(eventDate(event));
      return {
        slug: event.slug, icon: 'search', isNote: false, reply: false, routine: false, openable: false,
        title: applied ? `Applied${source ? ` via ${source}` : ''}` : `Saved${source ? ` from ${source}` : ''}`,
        sub: activityDetail(event), date: when ? timelineDate(when, now) : null,
      };
    }
    const date = happenedAt(event);
    const isNote = event.event_type === 'note_added';
    const fromNote = isNote && event.notes?.trim() ? noteTitle(event.notes) : null;
    const status = fate.get(event.slug);
    const interviewTitle =
      event.event_type !== 'interview_scheduled' || !parseDate(event.scheduled_at) || !date ? null
        : !status ? 'Interview (rescheduled)'
          : status === 'cancelled' ? 'Interview (cancelled)'
            : date.getTime() > now.getTime() ? 'Upcoming interview' : 'Interview';
    const booking = completedBy.get(event.slug);
    let sub: string | null;
    if (fromNote) sub = fromNote.sub;
    else if (booking) {
      const f = metaFormat(booking);
      const note = event.notes?.trim().split('\n')[0] || booking.notes?.trim().split('\n')[0] || null;
      sub = [f ? INTERVIEW_FORMAT_LABELS[f] : null, note].filter(Boolean).join(' · ') || null;
    } else sub = activityDetail(event);
    return {
      slug: booking?.slug ?? event.slug,
      icon: TIMELINE_ICONS[event.event_type] ?? 'note',
      title: fromNote?.title ?? interviewTitle ?? eventTitle(event),
      sub, isNote,
      reply: event.event_type === 'recruiter_contacted',
      routine: event.event_type === 'stage_changed' || event.event_type === 'snoozed',
      date: date ? timelineDate(date, now) : null,
      openable: !!booking || OPENABLE.has(event.event_type),
    };
  });
}

/** A long timeline, folded: up to four rows that matter, and where it started. */
export function timelineFolded(rows: TimelineRow[]): TimelineRow[] {
  if (rows.length <= 5) return rows;
  const start = rows[rows.length - 1];
  return [...rows.slice(0, -1).filter((row) => !row.routine).slice(0, 4), start];
}

// --- About the role and People ------------------------------------------------------

export type AboutMode = 'lead' | 'open' | 'collapsed';
export function aboutMode(application: Application, card: NextCard | null): AboutMode {
  if (application.archived_at || isClosedStage(application.stage)) return 'collapsed';
  if (application.stage === 'draft') return 'lead';
  if (card?.kind === 'after') return 'collapsed';
  if (application.stage === 'assessment' || application.stage === 'offer') return 'open';
  if (application.stage === 'interview') return card?.kind === 'prep' || card?.kind === 'soon' ? 'open' : 'collapsed';
  return 'collapsed';
}

export const WORK_MODE_LABELS: Record<WorkMode, string> = { remote: 'Remote', hybrid: 'Hybrid', onsite: 'On-site' };
export const roleFacts = (a: Application) =>
  [a.salary?.trim(), a.location?.trim(), a.work_mode ? WORK_MODE_LABELS[a.work_mode] : null].filter((p): p is string => !!p);
export const hasAbout = (a: Application) => roleFacts(a).length > 0 || !!a.job_summary?.trim() || !!a.notes?.trim();

/** The people on it: those saved, then anyone named in a reply (as the recruiter). */
export function applicationPeople(application: Application, events: ApplicationEvent[]): ApplicationContact[] {
  const people = [...(application.contacts ?? [])];
  const named = new Set(people.map((p) => p.name.trim().toLowerCase()));
  for (const e of recorded(events).reverse()) {
    const name = e.event_type === 'recruiter_contacted' && typeof meta(e).name === 'string' ? (meta(e).name as string).trim() : '';
    if (name && !named.has(name.toLowerCase())) {
      people.push({ name, role: 'Recruiter' });
      named.add(name.toLowerCase());
    }
  }
  return people;
}

/** "Saved 12 Nov · linkedin.com". */
export function savedLine(capturedAt: string, sourceUrl: string | null | undefined): string {
  const date = formatShortDate(new Date(capturedAt));
  let host: string | null = null;
  try {
    host = sourceUrl ? new URL(sourceUrl).host.replace(/^www\./, '') : null;
  } catch {
    // not a URL: no host
  }
  return host ? `Saved ${date} · ${host}` : `Saved ${date}`;
}

// --- Log update -----------------------------------------------------------------------

export type UpdateHintContext = { company: string; moveTo: string | null; hasDate: boolean };
const moves = (c: UpdateHintContext, then: string) => (c.moveTo ? `Moves ${c.company} to ${c.moveTo} and ${then}` : capitalise(then));

export type UpdateOption = {
  type: ApplicationUpdateType;
  label: string;
  description: string;
  hint: (c: UpdateHintContext) => string;
  group: 'common' | 'more';
  fields: {
    stage?: true;
    scheduledAt?: { label: string; required: boolean };
    occurredAt?: { label: string };
    channel?: true;
    interviewFormat?: true;
    meetingUrl?: true;
    notes: { label: string; required: boolean; placeholder: string };
  };
  impliedStage?: JobApplicationStage;
  submitLabel: string;
  destructive?: boolean;
};

export const UPDATE_OPTIONS: UpdateOption[] = [
  {
    type: 'note_added', label: 'Add a note', description: 'Anything worth remembering.', group: 'common',
    hint: (c) => `Adds it to ${c.company}’s timeline.`,
    fields: { notes: { label: 'Note', required: true, placeholder: 'What happened?' }, occurredAt: { label: 'When' } },
    submitLabel: 'Log update',
  },
  {
    type: 'interview_scheduled', label: 'Interview scheduled', description: 'Adds the interview and a reminder to prepare.', group: 'common',
    hint: (c) => moves(c, 'adds it to Today, with prep the day before.'),
    fields: {
      scheduledAt: { label: 'Interview date and time', required: true }, interviewFormat: true, meetingUrl: true,
      notes: { label: 'Notes', required: false, placeholder: 'e.g. Technical interview with the engineering manager' },
    },
    impliedStage: 'interview', submitLabel: 'Schedule interview',
  },
  {
    type: 'recruiter_contacted', label: 'Recruiter contacted me', description: 'They got in touch: an email, a call, a message.', group: 'common',
    hint: (c) => `Adds it to ${c.company}’s timeline and ends any “Heard back?” question.`,
    fields: { occurredAt: { label: 'When' }, channel: true, notes: { label: 'What did they say?', required: false, placeholder: 'e.g. Wants to set up a call next week' } },
    submitLabel: 'Log contact',
  },
  {
    type: 'follow_up_sent', label: 'I sent a follow-up', description: 'Records that you followed up.', group: 'common',
    hint: (c) => `Clears ${c.company}’s follow-up from Today. In 7 days, Today asks if you heard back.`,
    fields: { occurredAt: { label: 'When you sent it' }, notes: { label: 'Notes', required: false, placeholder: 'Who you contacted and how' } },
    submitLabel: 'Log follow-up',
  },
  {
    type: 'thank_you_sent', label: 'I sent a thank-you note', description: 'Records a thank-you after an interview.', group: 'more',
    hint: (c) => `Clears the thank-you note for ${c.company} from Today.`,
    fields: { occurredAt: { label: 'When you sent it' }, notes: { label: 'Notes', required: false, placeholder: 'Who you thanked and how' } },
    submitLabel: 'Log thank-you',
  },
  {
    type: 'stage_changed', label: 'Application status changed', description: 'Move it to a new hiring status.', group: 'common',
    hint: (c) => (c.moveTo ? `Moves ${c.company} to ${c.moveTo}.` : `Moves ${c.company} to the status you pick.`),
    fields: { stage: true, notes: { label: 'Notes', required: false, placeholder: 'Why it moved' } },
    submitLabel: 'Change status',
  },
  {
    type: 'interview_completed', label: 'Interview completed', description: 'Records the interview on the timeline.', group: 'more',
    hint: (c) => `Records the ${c.company} interview. In 5 days, Today asks if you heard back.`,
    fields: { notes: { label: 'How did it go?', required: false, placeholder: 'Questions, people you met, next steps…' } },
    submitLabel: 'Record interview',
  },
  {
    type: 'interview_cancelled', label: 'Interview cancelled', description: 'The interview was called off. Schedule it again if it moves.', group: 'more',
    hint: (c) => `Takes the ${c.company} interview off Today and This week.`,
    fields: { notes: { label: 'Notes', required: false, placeholder: 'e.g. Recruiter will send new times' } },
    submitLabel: 'Record cancellation',
  },
  {
    type: 'assessment_received', label: 'Assessment received', description: 'A test or task to complete. A deadline becomes a reminder.', group: 'more',
    hint: (c) => moves(c, c.hasDate ? 'adds the deadline to This week.' : 'adds it to the timeline.'),
    fields: { scheduledAt: { label: 'Deadline', required: false }, notes: { label: 'Notes', required: false, placeholder: 'e.g. Take-home design exercise' } },
    impliedStage: 'assessment', submitLabel: 'Record assessment',
  },
  {
    type: 'offer_received', label: 'Offer received', description: 'Adds the offer and a reminder to review it.', group: 'more',
    hint: (c) => moves(c, c.hasDate ? 'adds the response deadline to This week.' : 'adds it to the timeline.'),
    fields: { scheduledAt: { label: 'Response deadline', required: false }, notes: { label: 'Notes', required: false, placeholder: 'Salary, start date, anything to weigh up' } },
    impliedStage: 'offer', submitLabel: 'Record offer',
  },
  {
    type: 'rejected', label: 'Rejected', description: 'Moves to Rejected and clears the reminder.', group: 'more',
    hint: (c) => `Moves ${c.company} to Rejected and clears its reminders.`,
    fields: { notes: { label: 'Notes', required: false, placeholder: 'Any feedback you received' } },
    submitLabel: 'Mark as rejected', destructive: true,
  },
  {
    type: 'withdrawn', label: 'Withdraw application', description: 'Moves to Withdrawn and clears the reminder.', group: 'more',
    hint: (c) => `Moves ${c.company} to Withdrawn and clears its reminders.`,
    fields: { notes: { label: 'Notes', required: false, placeholder: 'Why you withdrew' } },
    submitLabel: 'Withdraw application', destructive: true,
  },
];

const AFTER_INTERVIEW = new Set<ApplicationUpdateType>(['interview_completed', 'interview_cancelled', 'thank_you_sent']);

/** The updates that fit an application at `stage`. */
export function updateOptionsFor(stage: JobApplicationStage): UpdateOption[] {
  return UPDATE_OPTIONS.filter((o) => {
    if (AFTER_INTERVIEW.has(o.type)) return stage === 'interview' || stage === 'offer';
    if (o.type === 'follow_up_sent') return stage !== 'draft';
    if (o.type === 'rejected' || o.type === 'withdrawn') return o.type !== stage;
    return true;
  });
}
export const updateOption = (type: string) => UPDATE_OPTIONS.find((o) => o.type === type);

/** Updates the API can undo (DELETE …/updates/:event). */
export const UNDOABLE_UPDATES = new Set<string>([
  'note_added', 'interview_scheduled', 'interview_cancelled', 'assessment_received', 'offer_received', 'rejected', 'stage_changed', 'interview_completed', 'follow_up_sent', 'snoozed', 'recruiter_contacted', 'assessment_completed',
  'offer_reviewed', 'next_action_done', 'interview_prep_done', 'thank_you_sent', 'message_sent', 'withdrawn',
]);

const SAVED_MESSAGES: Record<string, string> = {
  note_added: 'Note added', interview_scheduled: 'Interview added', recruiter_contacted: 'Contact logged', follow_up_sent: 'Follow-up logged',
  thank_you_sent: 'Thank-you logged', interview_completed: 'Interview recorded', interview_cancelled: 'Interview cancelled',
  assessment_received: 'Assessment added', offer_received: 'Offer added', rejected: 'Marked as rejected', withdrawn: 'Withdrawn',
};
/** The toast after saving an update, short and past tense: "Interview added", "Moved to Offer". */
export function savedUpdateMessage(type: string, stage: JobApplicationStage | null = null): string {
  if (type === 'stage_changed' && stage) return `Moved to ${stageLabel(stage)}`;
  return SAVED_MESSAGES[type] ?? 'Update saved';
}

export const CHANNEL_LABELS: Record<ContactChannel, string> = {
  email: 'Email', phone: 'Phone', video: 'Video call', linkedin: 'LinkedIn', in_person: 'In person', other: 'Other',
};
