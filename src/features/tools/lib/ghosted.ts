/**
 * Ghosted (Tools tab): the port of the design's reference model
 * (ghosted_model.js). The rules run on the server (GhostedInsights); these pure
 * functions turn GET /api/v1/ghosted into copy (playful and soft), spoken
 * labels, the greenhouse scene, the share card and motion. Every helper that
 * reads the clock takes `now`.
 */
import { formatShortDay } from './dates';
import type { CameBackRow, FadingRow, Ghosted, GhostedReason, GhostedRow } from '../types';

/** What the screen and tile work from. */
export type GhModel = { data: Ghosted; now: Date; offline: boolean };

/* ---------- time helpers ---------- */
const DAY = 86_400_000;
const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const startOfDay = (d: Date) => {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
};
/** Whole local days between two dates (calendar days, not 24h blocks). */
export const ghDaysBetween = (a: Date, b: Date) => Math.round((startOfDay(b).getTime() - startOfDay(a).getTime()) / DAY);
/** "17 Oct" */
export const ghDate = (d: Date) => `${d.getDate()} ${MONTHS[d.getMonth()]}`;
/** "Mon 16 Nov" */
export const ghDay = (d: Date) => formatShortDay(d);

/* ---------- rules the app needs (the rest are the server's) ---------- */
export const GH_RULES = {
  quietDays: 21,
  longSilenceDays: 60,
  comebackDays: 7,
  cap: { tile: { ghosts: 6, flowers: 11 }, hero: { ghosts: 8, flowers: 11 }, short: { ghosts: 4, flowers: 7 } },
  rowsBeforeMore: 3,
} as const;

/** What a reply was, for "Came back". */
export const GH_REPLY_LABEL: Record<string, string> = {
  recruiter_contacted: 'A recruiter got in touch',
  assessment_received: 'Assessment received',
  interview_scheduled: 'Interview scheduled',
  offer_received: 'Offer received',
  rejected: 'They replied with a no',
  stage_changed: 'Moved forward',
};
export const ghReplyLabel = (eventType: string) => GH_REPLY_LABEL[eventType] ?? 'They got back in touch';

/* ---------- copy (every playful line has a soft version) ---------- */
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export const GH_COPY = {
  heroLine: {
    play: (g: number, f: number) =>
      // "Their loss." is said once, on the GHOSTED section.
      [g ? plural(g, 'ghost', 'ghosts') : '', f ? `${f} gone quiet` : ''].filter(Boolean).join(' · ') + '.',
    soft: (g: number, f: number) => [g ? `${g} gone silent` : '', f ? `${f} quiet` : ''].filter(Boolean).join(' · ') + '.',
  },
  reviewTitle: {
    play: (n: number) => (n === 1 ? 'One loop to close' : 'Time to close some loops'),
    soft: (_n: number) => 'When you’re ready',
  },
  reviewSub: {
    play: () => 'Ghosts gonna ghost. Decide on each one, it takes a minute.',
    soft: () => 'Some applications have gone silent. Decide on each one, it takes a minute.',
  },
  ghostedSub: {
    play: () => 'No reply after your follow-up, or two months of silence. Their loss.',
    soft: () => 'No reply after your follow-up, or two months of silence.',
  },
  fadingSub: { play: () => 'Quiet for 3+ weeks. Not ghosts yet.', soft: () => 'Quiet for 3+ weeks. Still might reply.' },
  comeback: { play: (c: string) => `${c} came back from the dead 🎉`, soft: (c: string) => `${c} got back in touch` },
  liveLow: {
    play: (k: number) => `Apply to ${k} more this week to keep the greenhouse growing.`,
    soft: (k: number) => `Applying to ${k} more this week keeps things moving.`,
  },
  liveOk: { play: () => 'A healthy number to have going. Nice.', soft: () => 'A healthy number to have going.' },
  noGhosts: { play: () => 'No ghosts. Everyone’s still talking.', soft: () => 'Nothing has gone silent.' },
  early: { play: () => 'All fresh. Nothing goes quiet before 3 weeks.', soft: () => 'All fresh. Nothing goes quiet before 3 weeks.' },
  shareCta: { play: () => 'Share your ghost count 👻', soft: () => 'Share a summary' },
  shareHeadline: {
    play: (n: number, p: string) => `Ghosted by ${plural(n, 'company', 'companies')} ${p} 👻`,
    soft: (n: number, p: string) => `${plural(n, 'application', 'applications')} went silent ${p}`,
  },
  shareSub: { play: (live: number) => `Still ${live} live and going 🌱`, soft: (live: number) => `${live} still live` },
  tipFollowed: {
    play: (w: string) => `You followed up ${w} and heard nothing. Their loss. It’s fine to close it.`,
    soft: (w: string) => `You followed up ${w} and heard nothing. It’s fine to close it.`,
  },
  tipLong: {
    play: (n: number) => `No word in ${n} days. One last nudge, or let it float off.`,
    soft: (n: number) => `No word in ${n} days. You can send one last nudge, or close it.`,
  },
  tipFading: {
    play: (n: number) => `Quiet for ${n} days. Not a ghost yet. A short follow-up is fine.`,
    soft: (n: number) => `Quiet for ${n} days. A short follow-up is fine.`,
  },
  toastClose: {
    play: (c: string) => `Boo-bye, ${c}. One less thing on your mind.`,
    soft: (c: string) => `Closed ${c}. One less thing on your mind.`,
  },
  toastReplied: { play: (c: string) => `${c} is back from the dead 🎉`, soft: (c: string) => `Logged a reply from ${c}` },
  tileChip: { play: () => 'BOO', soft: () => '' },
} as const;

type CopyKey = keyof typeof GH_COPY;
/** A line in its playful or soft version. */
export function ghCopy<K extends CopyKey>(key: K, soft: boolean, ...args: Parameters<(typeof GH_COPY)[K]['play']>): string {
  const fn = GH_COPY[key][soft ? 'soft' : 'play'] as (...a: unknown[]) => string;
  return fn(...args);
}

export const GH_CALM = 'Silence is very common in hiring, and it says nothing about you.';
export const GH_FOOTNOTE =
  'Gone quiet after 3 weeks without news. Ghosted 3 weeks after an unanswered follow-up, or after 60 days of silence.';
export const GH_HOW: readonly (readonly [string, string])[] = [
  ['Gone quiet', 'After 3 weeks with no news and nothing planned, an application has gone quiet.'],
  ['Ghosted', '3 weeks after a follow-up with no reply, or after 60 days of silence.'],
  ['Came back', 'Any news brings it back to life. Nothing closes without you.'],
];
/** Fixed lines the screen shows (not in the reference's GH_COPY, but in its markup). */
export const GH_TEXT = {
  noApps: { label: 'Ghosted', headline: 'No ghosts yet', line: 'Once you apply, this keeps watch.' },
  tileNoApps: { headline: 'No ghosts yet', status: 'Add an application' },
  loadTitle: 'Couldn’t load your ghosts',
  loadMessage: 'Check your connection and try again.',
  offline: 'Offline. Showing what was saved; changes wait until you’re back.',
  shareNote: 'Company names stay hidden unless you turn them on',
  /** Over the bar: the count once (the header has it big) and the healthy range. */
  healthy: (live: number, lo: number, hi: number) => `${live} live · healthy is ${lo}–${hi}`,
} as const;

const weeksAgo = (d: number) => (d < 14 ? `${d} days ago` : `${Math.round(d / 7)} weeks ago`);
const daysAgoText = (d: number) => (d <= 0 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago`);

/* ---------- review rows ---------- */

/** A row in GHOSTED or FADING, and in the review. */
export type GhRow = {
  status: 'ghosted' | 'fading';
  slug: string;
  company_name: string;
  job_title: string;
  followed_up: boolean;
  quiet_days: number;
  reason: GhostedReason | null;
  followed_up_at: Date | null;
};

const ghostedRow = (r: GhostedRow): GhRow => ({
  status: 'ghosted',
  slug: r.slug,
  company_name: r.company_name,
  job_title: r.job_title,
  followed_up: r.followed_up,
  quiet_days: r.quiet_days,
  reason: r.reason,
  followed_up_at: r.followed_up_at ? new Date(r.followed_up_at) : null,
});
const fadingRow = (r: FadingRow): GhRow => ({
  status: 'fading',
  slug: r.slug,
  company_name: r.company_name,
  job_title: r.job_title,
  followed_up: r.followed_up,
  quiet_days: r.quiet_days,
  reason: null,
  followed_up_at: null,
});

/** GHOSTED, FADING and the review order (ghosted then fading), as the server sorted them. */
export function ghRows(data: Ghosted) {
  const ghosted = data.ghosted.map(ghostedRow);
  const fading = data.fading.map(fadingRow);
  return { ghosted, fading, review: [...ghosted, ...fading] };
}

/** Reason in plain words, for list rows and the review. */
export function ghReason(r: GhRow): string {
  if (r.status === 'ghosted' && r.reason === 'followed_up_no_reply' && r.followed_up_at)
    return `Followed up ${ghDate(r.followed_up_at)} · no reply since`;
  if (r.status === 'ghosted') return `No news for ${r.quiet_days} days`;
  return `Quiet for ${r.quiet_days} days`;
}

export function ghTip(r: GhRow, now: Date, soft: boolean): string {
  if (r.status === 'ghosted' && r.reason === 'followed_up_no_reply' && r.followed_up_at)
    return ghCopy('tipFollowed', soft, weeksAgo(ghDaysBetween(r.followed_up_at, now)));
  if (r.status === 'ghosted') return ghCopy('tipLong', soft, r.quiet_days);
  return ghCopy('tipFading', soft, r.quiet_days);
}

export type GhAction = 'close' | 'replied' | 'nudge' | 'wait';
/** Review choices. "One last nudge" only when they haven't followed up yet. */
export function ghActions(r: GhRow): { key: GhAction; label: string; hint: string }[] {
  // The softer next step leads (as in Your search's review): a last nudge, else keep waiting. Close it comes last.
  const nudge = { key: 'nudge' as const, label: 'One last nudge', hint: 'Logs a follow-up' };
  const wait = { key: 'wait' as const, label: 'Keep waiting', hint: 'Asks again in 3 weeks' };
  const replied = { key: 'replied' as const, label: 'They replied', hint: 'Logs a reply and brings it back' };
  const close = { key: 'close' as const, label: 'Close it', hint: 'Moves it to your archive. Undo any time.' };
  return r.followed_up ? [wait, replied, close] : [nudge, replied, wait, close];
}

export const ghToast = {
  close: (c: string, soft: boolean) => ghCopy('toastClose', soft, c),
  replied: (c: string, soft: boolean) => ghCopy('toastReplied', soft, c),
  nudge: (c: string) => `Nudge to ${c} logged`,
  wait: (c: string) => `Keeping ${c} for 3 more weeks`,
  reviewed: (n: number) => (n === 1 ? '1 reviewed' : `${n} reviewed`),
};

/** Live count context: below the healthy range, point to Weekly goal. */
export function ghLiveNote(live: number, healthy: readonly [number, number], soft: boolean) {
  const lo = healthy[0];
  if (live < lo) {
    const need = Math.min(3, lo - live);
    return { low: true, need, text: ghCopy('liveLow', soft, need) };
  }
  return { low: false, need: 0, text: ghCopy('liveOk', soft) };
}

/** What the screen shows below the hero. */
export type GhMode = 'nothing' | 'early' | 'noGhosts' | 'lists';
export function ghMode(data: Ghosted): GhMode {
  if (!data.has_applications) return 'nothing';
  if (data.ghosted.length || data.fading.length) return 'lists';
  return data.early ? 'early' : 'noGhosts';
}

/**
 * "Came back": what happened and when ("Interview scheduled · Stripe", "2 days ago · after 43 days of silence").
 * The header says who came back (playful or soft), so the card doesn't repeat it, in either mode.
 */
export function ghComeback(row: CameBackRow, now: Date, _soft: boolean) {
  return {
    title: `${ghReplyLabel(row.event_type)} · ${row.company_name}`,
    line: `${daysAgoText(ghDaysBetween(new Date(row.at), now))} · after ${row.silent_days} days of silence`,
  };
}

/** Hero: label 13/700, headline 40/800 built around the live count, line 15/600. */
export function ghHero({ data, now }: GhModel) {
  const label = `Ghosted · ${ghDay(now)}`;
  if (!data.has_applications) return { ...GH_TEXT.noApps };
  const headline = `${data.live_count} still live`;
  const soft = data.soft_mode;
  if (data.came_back.length) return { label, headline, line: ghCopy('comeback', soft, data.came_back[0].company_name) };
  if (!data.ghosted.length && !data.fading.length) return { label, headline, line: ghCopy(data.early ? 'early' : 'noGhosts', soft) };
  return { label, headline, line: ghCopy('heroLine', soft, data.ghosted.length, data.fading.length) };
}

export type GhTone = 'mint' | 'plain';
/** Tile: chip (optional), "Ghosted", headline 26/800, status 13/600 (one line). Never the ghost count alone. */
export function ghTile({ data, offline }: GhModel): { chip: string; headline: string; status: string; tone: GhTone } {
  const chip = (text: string) => (offline ? 'OFFLINE' : text);
  if (!data.has_applications) return { chip: chip(''), ...GH_TEXT.tileNoApps, tone: 'plain' };
  const soft = data.soft_mode;
  const status = `${data.live_count} still live`;
  if (data.came_back.length) return { chip: chip('CAME BACK'), headline: `${data.came_back[0].company_name} is back`, status, tone: 'mint' };
  if (data.ghosted.length)
    return {
      chip: chip(soft ? '' : ghCopy('tileChip', soft)),
      headline: soft ? `${data.ghosted.length} gone silent` : plural(data.ghosted.length, 'ghost', 'ghosts'),
      status,
      tone: 'mint',
    };
  if (data.fading.length) return { chip: chip(''), headline: `${data.fading.length} gone quiet`, status, tone: 'mint' };
  return { chip: chip(''), headline: 'No ghosts', status, tone: 'mint' };
}

/** 26pt, or 22 past 12 characters. */
export const ghTileHeadlineSize = (headline: string) => (headline.length > 12 ? 22 : 26);
/** 40pt, or 30 past 12 characters. */
export const ghHeroHeadlineSize = (headline: string) => (headline.length > 12 ? 30 : 40);

/* ---------- share card (opt-in; names hidden by default) ---------- */
export type GhSharePeriod = 'year' | 'month';

export const GH_SHARE = {
  /** Always the night greenhouse: ghosts glow, white text 10:1 or better. */
  background: ['#0E252E', '#163541', '#2B4A63'],
  hiddenName: 'Company hidden',
  brand: 'Tracked with Nudj',
} as const;

export function ghShare(data: Ghosted, now: Date, opts: { period?: GhSharePeriod; names?: boolean }) {
  const period = opts.period ?? 'year';
  const soft = data.soft_mode;
  const s = data.share[period];
  const live = data.live_count;
  const p = period === 'month' ? `in ${MONTHS_LONG[now.getMonth()]}` : 'this year';
  return {
    headline: ghCopy('shareHeadline', soft, s.count, p),
    sub: ghCopy('shareSub', soft, live),
    count: s.count,
    live,
    names: opts.names ? s.names.slice() : s.names.map(() => GH_SHARE.hiddenName),
    period: period === 'month' ? `${MONTHS_LONG[now.getMonth()]} ${now.getFullYear()}` : String(now.getFullYear()),
    brand: GH_SHARE.brand,
  };
}

/* ---------- review choices, applied at once ---------- */

/** A choice made in the review (see useQuietReview). */
export type GhChoice = { slug: string; action: GhAction | 'follow' };

/**
 * The response as if the review's choices were already saved. Close it moves
 * the application to Closed this month; any other choice is news, so it leaves
 * Ghosted / Fading and counts as live again, and They replied also shows it in
 * Came back. Share counts stay as they were (they count the period).
 */
export function ghWithReviewed(data: Ghosted, reviewed: ReadonlyMap<string, GhChoice>, now: Date): Ghosted {
  if (!reviewed.size) return data;
  const at = now.toISOString();
  const rows = [...data.ghosted, ...data.fading].filter((row) => reviewed.has(row.slug));
  const closed = rows.filter((row) => reviewed.get(row.slug)!.action === 'close');
  const revived = rows.filter((row) => reviewed.get(row.slug)!.action !== 'close');
  const replied = revived.filter((row) => reviewed.get(row.slug)!.action === 'replied');
  return {
    ...data,
    live_count: data.live_count + revived.length,
    ghosted: data.ghosted.filter((row) => !reviewed.has(row.slug)),
    fading: data.fading.filter((row) => !reviewed.has(row.slug)),
    came_back: [
      ...replied.map((row) => ({
        slug: row.slug,
        company_name: row.company_name,
        job_title: row.job_title,
        at,
        event_type: 'recruiter_contacted',
        silent_days: row.quiet_days,
      })),
      ...data.came_back,
    ],
    closed_this_month: [
      ...closed.map((row) => ({ slug: row.slug, company_name: row.company_name, job_title: row.job_title, archived_at: at })),
      ...data.closed_this_month,
    ],
  };
}
