/**
 * Messages' rules and copy, from the app's features/followups/model.ts and
 * features/messages/suggestions.ts (numbers and copy kept). Pure: every date
 * helper takes `now`.
 */
import type { JobApplication } from '@/types/job-application';
import type { Nudge } from '@/types/nudge';
import type { DraftAllowance, StartedKind } from './kinds';

export type FollowUpType = 'interview_thank_you' | 'post_interview_follow_up' | 'follow_up_suggestion';
export type FollowUpNudge = Omit<Nudge, 'type'> & { type: FollowUpType; interview_at?: string | null };
export type SnoozedFollowUp = FollowUpNudge & { snoozed_until: string };
export type SentFollowUp = FollowUpNudge & { done_at: string };
export type GoneQuiet = {
  job_application_slug: string;
  company_name: string;
  job_title: string;
  applied_at: string | null;
  last_activity_at: string | null;
  followed_up: boolean;
};
/** GET /api/v1/nudges?scope=follow_ups. */
export type FollowUpsData = {
  nudges: FollowUpNudge[];
  snoozed: SnoozedFollowUp[];
  done_this_week: SentFollowUp[];
  gone_quiet: GoneQuiet[];
  has_applications: boolean;
};

/* ---------- time ---------- */

export const DAY = 86_400_000;
const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const ms = (v: string | null | undefined) => (v ? new Date(v).getTime() : 0);

/** `days` from now's day at h:m local. */
export function at(now: Date, days: number, h = 0, m = 0) {
  const d = new Date(now);
  d.setDate(d.getDate() + days);
  d.setHours(h, m, 0, 0);
  return d;
}
/** "Mon 16 Nov". */
export const shortDay = (d: Date) => `${WD[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`;
/** "Fri 20". */
export const weekdayDay = (d: Date) => `${WD[d.getDay()]} ${d.getDate()}`;
/** "10:00 AM". */
export function clock(d: Date) {
  const h = d.getHours();
  return `${h % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')}${h < 12 ? ' AM' : ' PM'}`;
}
export const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();
export const endOfDay = (d: Date) => at(d, 0, 23, 59);
/** Whole days from now's day to d's (negative in the past). */
export const daysFrom = (d: Date, now: Date) => Math.round((at(d, 0).getTime() - at(now, 0).getTime()) / DAY);

/** When a snoozed reminder is back, kept on one line: "at 11:10 AM" today (today goes without saying), else "tomorrow at 9:00 AM", "Thu 19 Nov, 9:00 AM". */
const backWhen = (d: Date, now: Date) => (sameDay(d, now) ? `at ${clock(d)}` : when(d, now, true)).replace(/ /g, '\u00a0');

/** "today", "tomorrow", "Thu 19 Nov" (with the time: "today at 3:00 PM", "Thu 19 Nov, 9:00 AM"). */
export function when(d: Date, now: Date, withTime = false) {
  if (sameDay(d, now)) return `today${withTime ? ` at ${clock(d)}` : ''}`;
  if (sameDay(d, new Date(now.getTime() + DAY))) return `tomorrow${withTime ? ` at ${clock(d)}` : ''}`;
  return shortDay(d) + (withTime ? `, ${clock(d)}` : '');
}

/* ---------- types and grouping ---------- */

export const FU_TYPES: Record<FollowUpType, { noun: string; log: 'thank_you_sent' | 'follow_up_sent'; tip: string }> = {
  interview_thank_you: {
    noun: 'Thank-you',
    log: 'thank_you_sent',
    tip: 'Send it today. Three or four lines: thank them, mention one thing you enjoyed talking about, and say you’re looking forward to next steps.',
  },
  post_interview_follow_up: {
    noun: 'Follow-up',
    log: 'follow_up_sent',
    tip: 'A short check-in within 3 days is enough. Ask about next steps and timing, then let it rest.',
  },
  follow_up_suggestion: {
    noun: 'Follow-up',
    log: 'follow_up_sent',
    tip: 'After a week, one friendly line asking about timing is fine. If two follow-ups get no answer, it’s fine to stop.',
  },
};

type Named = Pick<FollowUpNudge, 'type' | 'company_name'>;
/** "Thank-you to Stripe". */
export const fuNoun = (n: Named) => `${FU_TYPES[n.type].noun} to ${n.company_name}`;

export type FuGroups = { today: FollowUpNudge[]; week: FollowUpNudge[]; quiet: GoneQuiet[]; snoozed: SnoozedFollowUp[]; sent: SentFollowUp[] };

/** Today: thank-yous, then anything due by the end of today. This week: later follow-ups (soonest first), then suggestions. */
export function fuGroups(d: FollowUpsData, now: Date): FuGroups {
  const eod = endOfDay(now).getTime();
  const isThanks = (n: FollowUpNudge) => (n.type === 'interview_thank_you' ? 0 : 1);
  const today = d.nudges
    .filter((n) => n.type === 'interview_thank_you' || (n.due_at && ms(n.due_at) <= eod))
    .sort((a, b) => isThanks(a) - isThanks(b) || ms(a.interview_at) - ms(b.interview_at));
  const isSuggestion = (n: FollowUpNudge) => (n.type === 'follow_up_suggestion' ? 1 : 0);
  const dueOrLast = (n: FollowUpNudge) => (n.due_at ? ms(n.due_at) : Infinity);
  const week = d.nudges
    .filter((n) => !today.includes(n))
    .sort((a, b) => isSuggestion(a) - isSuggestion(b) || dueOrLast(a) - dueOrLast(b) || 0);
  return {
    today,
    week,
    quiet: d.gone_quiet.slice().sort((a, b) => ms(a.last_activity_at) - ms(b.last_activity_at)),
    snoozed: d.snoozed.slice().sort((a, b) => ms(a.snoozed_until) - ms(b.snoozed_until)),
    sent: d.done_this_week.slice().sort((a, b) => ms(b.done_at) - ms(a.done_at)),
  };
}

export type FuDue = { text: string; warn: boolean };

export function fuDue(n: FollowUpNudge, now: Date): FuDue {
  if (n.type === 'interview_thank_you') return { text: 'Send today', warn: true };
  if (n.type === 'follow_up_suggestion') return { text: 'Any time this week', warn: false };
  const d = n.due_at ? new Date(n.due_at) : null;
  if (!d || d <= endOfDay(now)) return { text: 'Send today', warn: true };
  return { text: `Send by ${shortDay(d)}`, warn: false };
}

export const fuNextUp = (g: FuGroups) => g.today[0] ?? g.week[0] ?? null;

export type FuChecklistGroup = { key: string; title: string; warn: boolean; items: FollowUpNudge[] };

/** STILL TO SEND: everything after NEXT UP under "Today", "By Wed 18 Nov" (soonest first), "Any time this week". */
export function fuChecklist(g: FuGroups, now: Date): FuChecklistGroup[] {
  const next = fuNextUp(g);
  const groups = new Map<string, FuChecklistGroup & { order: number }>();
  for (const n of [...g.today, ...g.week].filter((x) => x !== next)) {
    const due = fuDue(n, now);
    const by = due.text.startsWith('Send by ');
    const key = due.warn ? 'today' : by ? due.text : 'any';
    if (!groups.has(key)) {
      const title = key === 'today' ? 'Today' : by ? `By ${due.text.slice(8)}` : 'Any time this week';
      const order = key === 'today' ? 0 : by ? 1 + ms(n.due_at) / DAY : Infinity;
      groups.set(key, { key, title, warn: key === 'today', items: [], order });
    }
    groups.get(key)!.items.push(n);
  }
  return [...groups.values()].sort((a, b) => a.order - b.order).map(({ order: _order, ...group }) => group);
}

/* ---------- copy ---------- */

/** What Messages has beyond the reminders, for the header. */
export type FuMessageExtras = {
  due: { count: number; first: string; when: string } | null;
  written: { count: number; first: string } | null;
  optional: { count: number; first: string } | null;
};

/** The header: in the order the page has them (today, offers to answer, this week, not sent, to reply, then the rest). */
export function fuHero(d: FollowUpsData, now: Date, extras: FuMessageExtras) {
  const g = fuGroups(d, now);
  const label = `Today · ${shortDay(now)}`;
  if (!d.has_applications) return { label, headline: 'Your messages', line: 'Thank-yous, follow-ups and replies, when you need them.', more: null };
  // The whole week at a glance (Next up, below, says which one is first). The count matches the Messages badge.
  const open = g.today.length + g.week.length;
  const offers = extras.due ? `${extras.due.count} ${extras.due.count === 1 ? 'offer' : 'offers'} to answer` : null;
  if (open) {
    const allSuggest = g.week.every((n) => n.type === 'follow_up_suggestion');
    const parts = [
      g.today.length ? `${g.today.length} today` : null,
      g.week.length ? `${g.week.length} ${allSuggest ? 'any time this week' : 'later this week'}` : null,
    ].filter(Boolean);
    // Offers aren't part of the "to send" count, so they get their own line.
    return { label, headline: `${open} to send`, line: parts.join(' · '), more: offers && `Plus ${offers}` };
  }
  return { ...fuHeroQuiet(g, label, offers, extras), more: null };
}

function fuHeroQuiet(g: FuGroups, label: string, offers: string | null, extras: FuMessageExtras) {
  if (extras.due) return { label, headline: offers!, line: `${extras.due.first} · reply by ${extras.due.when}` };
  if (extras.written) return { label, headline: `${extras.written.count} not sent`, line: extras.written.first };
  if (extras.optional) {
    const more = extras.optional.count - 1;
    return { label, headline: `${extras.optional.count} to reply`, line: `${extras.optional.first}${more ? ` +${more}` : ''} · optional` };
  }
  if (g.quiet.length) return { label, headline: 'Nothing due now', line: `${g.quiet.length} gone quiet, when you have a minute` };
  if (g.snoozed.length) return { label, headline: 'Nothing due now', line: `${g.snoozed.length} snoozed for later` };
  return { label, headline: 'All caught up', line: g.sent.length ? `${g.sent.length} sent this week` : 'Nothing to send' };
}

export const FU_CAUGHT_UP = 'New ones show up after interviews, and when an application has waited a week.';
export const FU_HOW: [string, string][] = [
  ['Thank-you', 'On the day of an interview, once it has started.'],
  ['Follow-up', 'For 3 days after an interview you marked as done.'],
  ['Nudge', 'When an application has waited a week with no news.'],
  ['Replies', 'To offers, rejections and recruiters, whenever you need them.'],
];
export const FU_FOOTNOTE =
  'Thank-yous on interview day, follow-ups after interviews, nudges after a week without news. Replies are up to you.';

export const fuToast = {
  // Short enough for one line on a phone: the card it came from names the company.
  sent: (n: Named) => `${FU_TYPES[n.type].noun} marked sent`,
  snoozed: (until: Date, now: Date) => `Snoozed until ${sameDay(until, now) ? clock(until) : when(until, now, true)}`,
  notThis: (n: Named) => `Follow-up to ${n.company_name} removed`,
  wake: (n: Named) => `${n.company_name} is back in ${n.type === 'follow_up_suggestion' ? 'This week' : 'Today'}`,
};

export type FuSentRow = { id: string; title: string; at: string };

/** Sent this week: reminders ticked off (the server's) and replies marked sent in this browser, newest first. */
export const fuSentRows = (g: FuGroups, replies: FuSentRow[]): FuSentRow[] =>
  [...g.sent.map((n) => ({ id: n.id, title: fuNoun(n), at: n.done_at })), ...replies].sort((a, b) => b.at.localeCompare(a.at));

/** Title "2 sent this week" ("Sent this week" when the header already counts them); line: the last one and when. */
export function fuSentSummary(rows: FuSentRow[], now: Date, countInHeader: boolean) {
  const last = rows[0];
  if (!last) return null;
  return { title: countInHeader ? 'Sent this week' : `${rows.length} sent this week`, last: last.title, line: `Last: ${last.title}, ${when(new Date(last.at), now)}` };
}

/** Title "1 snoozed"; line: the first back and when, "Thank-you to Stripe · back at 12:00 PM". */
export function fuSnoozedSummary(g: FuGroups, now: Date) {
  const next = g.snoozed[0];
  if (!next) return null;
  const more = g.snoozed.length - 1;
  return {
    title: `${g.snoozed.length} snoozed`,
    line: `${fuNoun(next)}${more ? ` and ${more} more` : ''} · back\u00a0${backWhen(new Date(next.snoozed_until), now)}`,
  };
}

export function fuQuietSummary(g: FuGroups) {
  const names = g.quiet.map((q) => q.company_name);
  const shown = names.slice(0, 3);
  const more = names.length - shown.length;
  const list = more > 0 ? `${shown.join(', ')} and ${more} more` : shown.length > 1 ? `${shown.slice(0, -1).join(', ')} and ${shown.at(-1)}` : shown[0];
  return { title: `${g.quiet.length} gone quiet`, line: `${list} · no news in 3+ weeks` };
}

/* ---------- snooze ---------- */

export type FuSnoozeOption = { label: string; sub: string; until: Date };

/** Thank-yous snooze within today; post-interview follow-ups never past their due date. Presets wake at 9:00 AM. */
export function fuSnoozeOptions(n: FollowUpNudge, now: Date) {
  const out: FuSnoozeOption[] = [];
  if (n.type === 'interview_thank_you') {
    const presets: [Date, string][] = [
      [new Date(now.getTime() + 2 * 3_600_000), 'In 2 hours'],
      [at(now, 0, 15), 'This afternoon'],
      [at(now, 0, 18), 'This evening'],
    ];
    presets.forEach(([d, label]) => {
      if (d.getTime() - now.getTime() >= 30 * 60_000 && sameDay(d, now) && !out.some((o) => +o.until === +d)) out.push({ label, sub: clock(d), until: d });
    });
    return { options: out, canPick: false, limit: null, note: 'Thank-yous are best sent today, so snoozing stays within today.' };
  }
  const nextMon = (8 - now.getDay()) % 7 || 7;
  const presets: [Date, string][] = [
    [at(now, 1, 9), 'Tomorrow morning'],
    [at(now, 3, 9), 'In 3 days'],
    [at(now, nextMon, 9), 'Next Monday'],
  ];
  presets.forEach(([d, label]) => out.push({ label, sub: `${shortDay(d)}, ${clock(d)}`, until: d }));
  const limit = n.type === 'post_interview_follow_up' && n.due_at ? new Date(n.due_at) : null;
  return {
    options: limit ? out.filter((o) => o.until <= limit) : out,
    canPick: true,
    limit,
    note: limit ? `This follow-up is best sent by ${shortDay(limit)}, so later dates are hidden.` : '',
  };
}

export const PICK_TIMES: [number, number][] = [[9, 0], [12, 0], [15, 0], [18, 0]];
export const pickDays = (now: Date, limit: Date | null) =>
  Array.from({ length: 14 }, (_, i) => at(now, i + 1, 9)).filter((d) => !limit || d <= limit);
export function picked(day: Date, [h, m]: [number, number], limit: Date | null) {
  const d = new Date(day);
  d.setHours(h, m, 0, 0);
  return limit && d > limit ? null : d;
}

/** The Write it button: Open message when written; Pro's sparkle when a new one needs Pro. */
export function fuDraftButton({ allowed, written, allowance }: { allowed: boolean; written: boolean; allowance: DraftAllowance | null }) {
  if (written && allowed) return { label: 'Open message', pro: false };
  if (!allowed || allowance?.out) return { label: 'Write it', pro: true };
  return { label: 'Write it', pro: false };
}

/** Ticking a reminder off: what Today lists it as (a thank-you, else its title) and whether it counts. */
export function doneDetails(n: FollowUpNudge, now: Date) {
  const thanks = n.type === 'interview_thank_you';
  return {
    title: thanks ? `Send a thank-you note to ${n.company_name}` : n.title,
    counted: thanks || (!!n.due_at && new Date(n.due_at) <= endOfDay(now)),
  };
}

/* ---------- replies worth writing (suggestions) ---------- */

export type MessageSuggestion = {
  slug: string;
  company: string;
  kind: StartedKind;
  title: string;
  line: string;
  /** An offer with a reply-by date is due ("Fri 20"); else optional (null). */
  replyBy: string | null;
  soon: boolean;
  overdue: boolean;
};

const ABOUT_THE_OFFER = /offer|decid|decision|repl|respond|answer|accept|deadline/i;

/** An offer's reply-by date, when its next step is about answering it. */
export function offerReplyBy(app: JobApplication, now: Date) {
  if (app.stage !== 'offer' || !app.next_action || !app.next_action_at || !ABOUT_THE_OFFER.test(app.next_action)) return null;
  const by = new Date(app.next_action_at);
  const days = daysFrom(by, now);
  return { replyBy: days < 7 && days >= -6 ? weekdayDay(by) : shortDay(by), soon: days >= 0 && days <= 1, overdue: days < 0 };
}

const REJECTED_DAYS = 14;

/** Replies that fit an application now: an offer, or a rejection in the last two weeks. Not once written, sent or hidden. */
export function messageSuggestions(apps: JobApplication[], taken: (slug: string, kind: StartedKind) => boolean, now: Date) {
  const out: MessageSuggestion[] = [];
  for (const app of apps) {
    if (app.archived_at) continue;
    const base = { slug: app.slug, company: app.company_name };
    if (app.stage === 'offer' && !taken(app.slug, 'offer_reply')) {
      const due = offerReplyBy(app, now);
      out.push({
        ...base,
        kind: 'offer_reply',
        title: `Reply to ${app.company_name}’s offer`,
        line: 'Accept, decline, ask for time or discuss it',
        replyBy: due?.replyBy ?? null,
        soon: due?.soon ?? false,
        overdue: due?.overdue ?? false,
      });
    }
    const news = app.last_news_at ?? app.updated_at;
    const days = Math.floor((now.getTime() - new Date(news).getTime()) / DAY);
    if (app.stage === 'rejected' && days <= REJECTED_DAYS && !taken(app.slug, 'rejection_reply') && !taken(app.slug, 'feedback_request')) {
      out.push({
        ...base,
        kind: 'rejection_reply',
        title: `Reply to ${app.company_name}’s rejection`,
        line: `Rejected ${days <= 0 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`}`,
        replyBy: null,
        soon: false,
        overdue: false,
      });
    }
  }
  return out.sort((a, b) => Number(b.kind === 'offer_reply') - Number(a.kind === 'offer_reply'));
}

/** "Reply by Fri 20", or "Was due Mon 16" once it's passed. */
export const replyLine = (replyBy: string, overdue: boolean) => (overdue ? `Was due ${replyBy}` : `Reply by ${replyBy}`);
