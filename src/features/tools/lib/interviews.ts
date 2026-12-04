import { formatShortDay } from './dates';
import type { InterviewFormat, InterviewNudge, InterviewsResponse, PrepProgress } from '../types';
import type { JobApplicationStage } from '@/types/job-application';

/**
 * The Interviews tool's logic: what's in focus, and the words for the tile,
 * the hero and each list. Pure (ported from the design prototype's model,
 * numbers kept). Times are local Dates; `now` is passed in.
 */

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const WEEKDAYS_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const FORMATS: Record<InterviewFormat, string> = { phone: 'Phone', video: 'Video', onsite: 'Onsite', other: 'Other' };
/** An interview counts as started for this long (matches the API). */
export const STARTED_MS = 90 * 60_000;

// --- Model ------------------------------------------------------------------------

export type IvItem = {
  kind: 'interview' | 'assessment' | 'offer';
  company: string;
  role: string;
  at: Date;
  format: InterviewFormat | null;
  dateOnly: boolean;
  status: 'scheduled' | 'cancelled';
  eventSlug: string;
  applicationSlug: string;
  /** Interviews: prep progress (null before prep is opened). */
  prep: PrepProgress | null;
  /** Interviews: the video call link, if one was saved. */
  meetingUrl?: string | null;
};

export type IvNudge = {
  kind: 'thank_you' | 'follow_up';
  company: string;
  role: string;
  interviewAt: Date;
  format: InterviewFormat | null;
  /** The API's nudge, for ticking off and dismissing. */
  source: InterviewNudge;
};

export type IvPast = {
  company: string;
  role: string;
  at: Date;
  format: InterviewFormat | null;
  stage: JobApplicationStage;
  nextAt: Date | null;
  eventSlug: string;
  applicationSlug: string;
};

export type InterviewsModel = { now: Date; offline: boolean; upcoming: IvItem[]; nudges: IvNudge[]; past: IvPast[] };

/** The API's response as the model. `hidden`: nudge ids ticked off or dismissed on this screen. */
export function toInterviewsModel(
  data: InterviewsResponse,
  now: Date,
  { offline = false, hidden }: { offline?: boolean; hidden?: ReadonlySet<string> } = {},
): InterviewsModel {
  return {
    now,
    offline,
    upcoming: data.upcoming.map((item) => ({
      kind: item.kind,
      company: item.company_name,
      role: item.job_title,
      at: new Date(item.at),
      format: item.format,
      dateOnly: item.date_only,
      status: item.status,
      eventSlug: item.event_slug,
      applicationSlug: item.job_application_slug,
      prep: item.prep ?? null,
      meetingUrl: item.meeting_url ?? null,
    })),
    nudges: data.after
      .filter((nudge) => !hidden?.has(nudge.id))
      .map((nudge) => ({
        kind: nudge.kind,
        company: nudge.company_name,
        role: nudge.job_title,
        interviewAt: new Date(nudge.interview_at ?? nudge.due_at ?? now),
        format: nudge.format,
        source: nudge,
      })),
    past: data.past.map((item) => ({
      company: item.company_name,
      role: item.job_title,
      at: new Date(item.at),
      format: item.format,
      stage: item.stage,
      nextAt: item.next_at ? new Date(item.next_at) : null,
      eventSlug: item.event_slug,
      applicationSlug: item.job_application_slug,
    })),
  };
}

// --- Formatting -------------------------------------------------------------------

const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate());
/** Calendar days from `a` to `b`. */
export const daysBetween = (a: Date, b: Date) => Math.round((startOfDay(b).getTime() - startOfDay(a).getTime()) / 86_400_000);

/** "2:00 PM". */
export function ivTime(date: Date): string {
  const hours = date.getHours();
  const minutes = date.getMinutes();
  return `${hours % 12 || 12}:${String(minutes).padStart(2, '0')} ${hours >= 12 ? 'PM' : 'AM'}`;
}

/** "Thu 19 Nov". */
export const ivDate = (date: Date) => formatShortDay(date);

/** "Today", "Tomorrow", "Yesterday", "Thursday" (within 6 days, with `long`), else "Thu 19 Nov". */
export function ivDayName(date: Date, now: Date, long = false): string {
  const days = daysBetween(now, date);
  if (days === 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  if (days === -1) return 'Yesterday';
  if (days > 1 && days < 7 && long) return WEEKDAYS_LONG[date.getDay()];
  return ivDate(date);
}

/** "now", "started 10 min ago", "in 45 min", "in 3 hours", "tomorrow", "in 3 days", "in 2 weeks", "6 days ago". */
export function ivCountdown(at: Date, now: Date, dateOnly = false): string {
  const minutes = Math.round((at.getTime() - now.getTime()) / 60_000);
  const days = daysBetween(now, at);
  if (dateOnly) {
    if (days === 0) return 'today';
    if (days === 1) return 'tomorrow';
    if (days > 1) return days < 14 ? `in ${days} days` : `in ${Math.round(days / 7)} weeks`;
    return `${-days} ${days === -1 ? 'day' : 'days'} ago`;
  }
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

export const ivStarted = (item: IvItem, now: Date) =>
  item.kind === 'interview' && !item.dateOnly && item.at <= now && now.getTime() - item.at.getTime() < STARTED_MS;
const ivWhen = (item: IvItem) => (item.dateOnly ? 'All day' : ivTime(item.at));
const formatName = (format: InterviewFormat | null) => (format ? FORMATS[format] : null);
/** "Video interview", or "Interview" without a format. */
const interviewName = (format: InterviewFormat | null) => (format ? `${FORMATS[format]} interview` : 'Interview');
const kindLabel = (item: IvItem) =>
  item.kind === 'interview' ? interviewName(item.format) : item.kind === 'assessment' ? 'Assessment due' : 'Offer deadline';
const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const at = (item: IvItem) => (item.dateOnly ? '' : ` at ${ivTime(item.at)}`);

// --- Focus (the tile and the hero show the same thing) -----------------------------

export type InterviewsFocus =
  | { type: 'now' | 'today' | 'ended' | 'interview' | 'deadline'; item: IvItem }
  | { type: 'thanks' | 'followup'; nudge: IvNudge }
  | { type: 'empty' };

/**
 * Started → interview today → today's interview over but not marked done → thank-you due → deadline today/tomorrow →
 * interview within 7 days → follow-up due → interview later → any deadline →
 * nothing. Cancelled items never take focus.
 */
export function interviewsFocus(m: InterviewsModel): InterviewsFocus {
  const { now } = m;
  const live = m.upcoming
    .filter(
      (x) =>
        x.status !== 'cancelled' && (x.at >= now || ivStarted(x, now) || (x.dateOnly && daysBetween(now, x.at) >= 0)),
    )
    .sort((a, b) => a.at.getTime() - b.at.getTime());
  const interviews = live.filter((x) => x.kind === 'interview');
  const deadlines = live.filter((x) => x.kind !== 'interview');
  const thanks = m.nudges.find((n) => n.kind === 'thank_you');
  const followUp = m.nudges.find((n) => n.kind === 'follow_up');

  const started = interviews.find((x) => ivStarted(x, now));
  if (started) return { type: 'now', item: started };
  const today = interviews.find((x) => daysBetween(now, x.at) === 0);
  if (today) return { type: 'today', item: today };
  // Over, earlier today, and not marked done yet: that's the thing to do now.
  const ended = m.upcoming.find(
    (x) => x.kind === 'interview' && x.status !== 'cancelled' && !x.dateOnly && x.at <= now && !ivStarted(x, now) && daysBetween(now, x.at) === 0,
  );
  if (ended) return { type: 'ended', item: ended };
  if (thanks) return { type: 'thanks', nudge: thanks };
  const soonDue = deadlines.find((x) => daysBetween(now, x.at) <= 1);
  if (soonDue) return { type: 'deadline', item: soonDue };
  const week = interviews.find((x) => daysBetween(now, x.at) < 7);
  if (week) return { type: 'interview', item: week };
  if (followUp) return { type: 'followup', nudge: followUp };
  if (interviews[0]) return { type: 'interview', item: interviews[0] };
  if (deadlines[0]) return { type: 'deadline', item: deadlines[0] };
  return { type: 'empty' };
}

const focusItem = (f: InterviewsFocus) => ('item' in f ? f.item : null);
const focusNudge = (f: InterviewsFocus) => ('nudge' in f ? f.nudge : null);

export type InterviewsTone = 'mint' | 'amber' | 'plain';

// --- Tools tile -------------------------------------------------------------------

/** The tile's chip (uppercase, '' = hidden), title and status line, and its spoken label. */
export function interviewsTile(m: InterviewsModel) {
  const f = interviewsFocus(m);
  const { now } = m;
  let label = '';
  let title = 'No interviews yet';
  let sub = 'Nothing scheduled';
  let tone: InterviewsTone = 'plain';

  switch (f.type) {
    case 'now':
      [label, title, sub, tone] = ['Now', f.item.company, ivCountdown(f.item.at, now), 'mint'];
      break;
    case 'today':
      [label, title, sub, tone] = [`Today · ${ivWhen(f.item)}`, f.item.company, ivCountdown(f.item.at, now), 'mint'];
      break;
    case 'ended':
      [label, title, sub, tone] = ['Earlier today', f.item.company, 'How did it go?', 'mint'];
      break;
    case 'interview': {
      const days = daysBetween(now, f.item.at);
      label =
        days === 1
          ? `Tomorrow · ${ivWhen(f.item)}`
          : days < 7
            ? `${WEEKDAYS[f.item.at.getDay()]} · ${ivWhen(f.item)}`
            : ivDate(f.item.at);
      [title, sub, tone] = [f.item.company, ivCountdown(f.item.at, now, f.item.dateOnly), 'plain'];
      break;
    }
    case 'deadline': {
      const days = daysBetween(now, f.item.at);
      label = `Due ${days === 0 ? 'today' : days === 1 ? 'tomorrow' : ivDate(f.item.at)}`;
      const due = ivCountdown(f.item.at, now, f.item.dateOnly)
        .replace(/^in /, 'due in ')
        .replace(/^today$/, 'due today')
        .replace(/^tomorrow$/, 'due tomorrow');
      [title, sub, tone] = [f.item.company, `${f.item.kind === 'assessment' ? 'Assessment' : 'Offer'} ${due}`, 'amber'];
      break;
    }
    case 'thanks':
      [label, title, sub, tone] = ['Thank-you due', f.nudge.company, 'Send a note today', 'amber'];
      break;
    case 'followup':
      [label, title, sub, tone] = [
        'Follow-up due',
        f.nudge.company,
        `No reply in ${daysBetween(f.nudge.interviewAt, now)} days`,
        'amber',
      ];
      break;
  }

  const chip = m.offline ? 'OFFLINE' : label.toUpperCase();
  const spoken = ['Interviews.', label ? `${label.replace(' · ', ', ')}.` : '', `${title}, ${sub}.`, 'Opens Interviews.']
    .filter(Boolean)
    .join(' ');
  return { chip, title, sub, tone, spoken };
}

// --- Screen hero ------------------------------------------------------------------

export type HeroAction = { kind: 'prepare' | 'done' | 'sent' | 'open'; label: string };

export type InterviewsHero = {
  focus: InterviewsFocus;
  label: string;
  headline: string;
  /** The company (or, with nothing scheduled, a short line). */
  line: string;
  /** The role, on its own line under the company, so it's cut short last. */
  role?: string;
  action: HeroAction | null;
  countdown: string;
  tone: InterviewsTone;
  spoken: string;
};

export function interviewsHero(m: InterviewsModel): InterviewsHero {
  const f = interviewsFocus(m);
  const { now } = m;

  if (f.type === 'now' || f.type === 'today' || f.type === 'interview') {
    const item = f.item;
    const started = f.type === 'now';
    const day = ivDayName(item.at, now, true);
    return {
      focus: f,
      label: `${day} · ${interviewName(item.format)}`,
      headline: started
        ? 'Now'
        : daysBetween(now, item.at) <= 1 && !item.dateOnly
          ? ivTime(item.at)
          : day === 'Today' || day === 'Tomorrow'
            ? day
            : `${WEEKDAYS[item.at.getDay()]} ${item.at.getDate()}`,
      line: item.company,
      role: item.role,
      action: started ? { kind: 'done', label: 'Mark done' } : { kind: 'prepare', label: 'Prepare' },
      // Live: when it started, so the hero says how long it's been going.
      countdown: started ? `Started ${ivTime(item.at)}` : capitalize(ivCountdown(item.at, now, item.dateOnly)),
      tone: started || f.type === 'today' ? 'mint' : 'plain',
      spoken: `${item.company}, ${item.role}, ${interviewName(item.format).toLowerCase()} ${day.toLowerCase()}${at(item)}, ${ivCountdown(item.at, now, item.dateOnly)}`,
    };
  }
  if (f.type === 'ended') {
    const item = f.item;
    return {
      focus: f,
      label: `Earlier today · ${interviewName(item.format)}`,
      headline: 'How did it go?',
      line: item.company,
      role: item.role,
      action: { kind: 'done', label: 'Mark done' },
      countdown: `Was ${ivTime(item.at)}`,
      tone: 'mint',
      spoken: `${item.company}, ${item.role}, ${interviewName(item.format).toLowerCase()} earlier today at ${ivTime(item.at)}. How did it go?`,
    };
  }
  if (f.type === 'deadline') {
    const item = f.item;
    const day = ivDayName(item.at, now, true);
    const what = item.kind === 'assessment' ? 'Assessment due' : 'Offer deadline';
    return {
      focus: f,
      label: `${what} · ${day}`,
      headline:
        !item.dateOnly && daysBetween(now, item.at) <= 1 ? ivTime(item.at) : `${WEEKDAYS[item.at.getDay()]} ${item.at.getDate()}`,
      line: item.company,
      role: item.role,
      action: { kind: 'open', label: 'Open application' },
      countdown: `Due ${ivCountdown(item.at, now, item.dateOnly)}`,
      // Amber is kept for the free-plan limit and drafts.
      tone: 'plain',
      spoken: `${item.company}, ${what.toLowerCase()} ${day.toLowerCase()}${at(item)}`,
    };
  }
  if (f.type === 'thanks') {
    const n = f.nudge;
    const ago = daysBetween(n.interviewAt, now);
    return {
      focus: f,
      label: ago <= 0 ? 'After your interview today' : `Interviewed ${ivDayName(n.interviewAt, now).replace(/^Yesterday$/, 'yesterday')}`,
      headline: 'Say thanks',
      line: n.company,
      role: n.role,
      action: { kind: 'sent', label: 'Mark as sent' },
      countdown: ago <= 0 ? 'Best sent today' : 'Still worth sending today',
      tone: 'amber',
      spoken: `Thank-you note due today for ${n.company}, ${n.role}`,
    };
  }
  if (f.type === 'followup') {
    const n = f.nudge;
    const days = daysBetween(n.interviewAt, now);
    return {
      focus: f,
      label: `Interviewed ${ivDate(n.interviewAt)}`,
      headline: 'Follow up',
      line: n.company,
      role: n.role,
      action: { kind: 'sent', label: 'Mark as sent' },
      countdown: `No reply in ${days} days`,
      tone: 'amber',
      spoken: `Follow-up due for ${n.company}. No reply in ${days} days`,
    };
  }
  return {
    focus: f,
    label: 'Nothing scheduled',
    headline: 'No interviews yet',
    line: 'They’ll show up here.',
    action: null,
    countdown: '',
    tone: 'plain',
    spoken: 'No interviews yet. They’ll show up here.',
  };
}

/** The hero headline's size: 40, or smaller for longer words. */
export const heroHeadlineSize = (headline: string) => (headline.length > 14 ? 26 : headline.length > 10 ? 28 : 40);

// --- UP NEXT ----------------------------------------------------------------------

export type UpNextRow = IvItem & {
  meta: string;
  countdown: string;
  action: 'prepare' | 'done' | 'none';
  badge: '' | 'Assessment' | 'Offer' | 'Cancelled';
  spoken: string;
};
export type UpNextGroup = { title: string; date: string; rows: UpNextRow[] };

/** Everything after the hero's item, grouped by day; the date shows only next to Today / Tomorrow. */
export function interviewsUpNext(m: InterviewsModel): UpNextGroup[] {
  const { now } = m;
  const focus = focusItem(interviewsFocus(m));
  const groups: UpNextGroup[] = [];

  m.upcoming
    .filter((x) => x !== focus && x.at >= startOfDay(now))
    .sort((a, b) => a.at.getTime() - b.at.getTime())
    .forEach((item) => {
      const title = ivDayName(item.at, now);
      let group = groups.find((g) => g.title === title);
      if (!group) {
        group = { title, date: title === ivDate(item.at) ? '' : ivDate(item.at), rows: [] };
        groups.push(group);
      }
      const cancelled = item.status === 'cancelled';
      const started = ivStarted(item, now);
      // Its time has come and gone: it's ready to mark done, not to prepare for.
      const over = item.kind === 'interview' && !item.dateOnly && item.at <= now;
      const format = formatName(item.format);
      const meta = cancelled
        ? `Cancelled · was ${ivWhen(item)}`
        : item.kind === 'interview'
          ? [started ? `Started ${ivTime(item.at)}` : over ? `Was ${ivTime(item.at)}` : ivWhen(item), format].filter(Boolean).join(' · ')
          : // The badge says Assessment or Offer, so the line just says when.
            `Due${item.dateOnly ? '' : ` ${ivTime(item.at)}`}`;
      const countdown = cancelled
        ? ''
        : started
          ? ivCountdown(item.at, now).replace('started ', '')
          : ivCountdown(item.at, now, item.dateOnly);
      group.rows.push({
        ...item,
        meta,
        countdown,
        action: cancelled || item.kind !== 'interview' ? 'none' : started || over ? 'done' : 'prepare',
        badge: cancelled ? 'Cancelled' : item.kind === 'assessment' ? 'Assessment' : item.kind === 'offer' ? 'Offer' : '',
        spoken: cancelled
          ? `${item.company}, ${item.role}, cancelled ${kindLabel(item).toLowerCase()}, was ${title.toLowerCase()}${at(item)}`
          : `${item.company}, ${item.role}, ${kindLabel(item).toLowerCase()} ${title.toLowerCase()}${at(item)}, ${ivCountdown(item.at, now, item.dateOnly)}`,
      });
    });
  return groups;
}

// --- AFTER THE INTERVIEW ------------------------------------------------------------

/** The toast after ticking off a nudge: "Thank-you to Stripe logged". */
export const loggedLabel = (n: IvNudge) =>
  n.kind === 'thank_you' ? `Thank-you to ${n.company} logged` : `Follow-up to ${n.company} logged`;

export type AfterRow = { nudge: IvNudge; title: string; logged: string; spoken: string };

/** Thank-yous and follow-ups due, except the hero's. Titles are the API's, after the company. */
export function interviewsAfter(m: InterviewsModel): AfterRow[] {
  const focus = focusNudge(interviewsFocus(m));
  return m.nudges
    .filter((n) => n !== focus)
    .map((n) => ({
      nudge: n,
      title: `${n.company} · ${n.source.title}`,
      logged: loggedLabel(n),
      spoken: `${n.source.title} for ${n.company}`,
    }));
}

// --- PAST -------------------------------------------------------------------------

export type PastTone = 'primary' | 'assessment' | 'success' | 'neutral';

/** How a past interview stands now. */
export function interviewsPastStatus(p: Pick<IvPast, 'stage' | 'nextAt'>, now: Date): { label: string; tone: PastTone } {
  if (p.nextAt && p.nextAt > now) {
    // "today" or "tomorrow" when it's that close, so it reads like the hero above it.
    const days = daysBetween(now, p.nextAt);
    const when = days === 0 ? 'today' : days === 1 ? 'tomorrow' : `${WEEKDAYS[p.nextAt.getDay()]} ${p.nextAt.getDate()}`;
    return { label: `Next round ${when}`, tone: 'primary' };
  }
  switch (p.stage) {
    case 'assessment':
      return { label: 'Assessment', tone: 'assessment' };
    case 'offer':
      return { label: 'Offer', tone: 'success' };
    case 'rejected':
      return { label: 'Not moving forward', tone: 'neutral' };
    case 'withdrawn':
      return { label: 'You withdrew', tone: 'neutral' };
    default:
      return { label: 'Waiting to hear', tone: 'neutral' };
  }
}

/** Pill colours: [background, text]. */
export const PAST_TONES: Record<PastTone, [string, string]> = {
  primary: ['#EAF7F2', '#075B43'],
  // The Assessment stage's own colours (stageColors), not amber.
  assessment: ['#F3EEFA', '#5C4A7B'],
  // Light, like the Offer stage badge: no solid pill shouting over the list.
  success: ['#DCEFE5', '#0B4F3A'],
  neutral: ['#F2F5F4', '#5F6F68'],
};

export function interviewsPast(m: InterviewsModel) {
  return m.past
    .slice()
    .sort((a, b) => b.at.getTime() - a.at.getTime())
    .map((p) => {
      const status = interviewsPastStatus(p, m.now);
      // Under PAST, the date is enough: "Fri 6 Nov · Phone".
      const meta = [ivDate(p.at), formatName(p.format)].filter(Boolean).join(' · ');
      return { ...p, meta, status: status.label, tone: status.tone, spoken: `${p.company}, ${p.role}, ${meta.toLowerCase()}. ${status.label}` };
    });
}

/** Nothing at all: no dates, no prompts, no history. */
export const interviewsEmpty = (m: InterviewsModel) => m.upcoming.length === 0 && m.nudges.length === 0 && m.past.length === 0;

/**
 * Interviews marked done on this screen, shown at once: each moves to Past and, unless the API
 * already has one, a thank-you to send takes its place (the server adds it after the update).
 */
export function withMarkedDone(data: InterviewsResponse, done: ReadonlySet<string>): InterviewsResponse {
  if (!done.size) return data;
  const moved = withLocalChanges(data, done, new Set());
  const thanks: InterviewNudge[] = data.upcoming
    .filter((item) => done.has(item.event_slug) && item.kind === 'interview')
    .filter((item) => !data.after.some((n) => n.kind === 'thank_you' && n.job_application_slug === item.job_application_slug))
    .map((item) => ({
      id: `interview_thank_you-${item.job_application_slug}-${item.event_slug}`,
      type: 'interview_thank_you',
      priority: 'high',
      job_application_slug: item.job_application_slug,
      company_name: item.company_name,
      job_title: item.job_title,
      title: `Send a thank-you to ${item.company_name}`,
      detail: 'Your interview was today',
      due_at: null,
      action: 'add_update',
      kind: 'thank_you',
      interview_at: item.at,
      format: item.format,
    }));
  return { ...moved, after: [...thanks, ...moved.after] };
}

/**
 * Debug previews: the sample as the API would return it after interviews
 * marked done (`done`: event slugs, moved to past) and nudges ticked off or
 * dismissed (`hidden`: nudge ids). Nothing reaches the API during a preview.
 */
export function withLocalChanges(data: InterviewsResponse, done: ReadonlySet<string>, hidden: ReadonlySet<string>): InterviewsResponse {
  const marked = data.upcoming.filter((item) => done.has(item.event_slug));
  return {
    upcoming: data.upcoming.filter((item) => !done.has(item.event_slug)),
    after: data.after.filter((nudge) => !hidden.has(nudge.id)),
    past: [
      ...marked.map((item) => ({
        event_slug: item.event_slug,
        job_application_slug: item.job_application_slug,
        company_name: item.company_name,
        job_title: item.job_title,
        stage: item.stage,
        at: item.at,
        format: item.format,
        next_at: null,
      })),
      ...data.past,
    ],
  };
}
