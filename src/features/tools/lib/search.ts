/**
 * Your search: what to say and draw, from GET /api/v1/search-insights. Pure;
 * ported from the design prototype (search_model.js), numbers and copy kept.
 * The server applies the rules (what counts, replies, gone quiet, groups);
 * this file turns its counts into sentences, rows and the harbour's boats.
 */
import { formatShortDay } from './dates';
import type {
  NextStepKind,
  Place,
  SearchInsights,
  SearchQuietRow,
  SearchRange,
  SearchRow,
  SearchSourceCount,
} from '../types';

const DAY = 86_400_000;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "9 Sep". */
export const sDate = (d: Date) => `${d.getDate()} ${MONTHS[d.getMonth()]}`;
/** "Thu 19 Nov". */
export const sDay = (d: Date) => formatShortDay(d);
/** "10:00 AM". */
export const sTime = (d: Date) => {
  const h = d.getHours();
  return `${h % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')}${h < 12 ? ' AM' : ' PM'}`;
};
/** "4 days", "2 weeks". */
export const sWeeks = (d: number) => (d <= 10 ? `${d} ${d === 1 ? 'day' : 'days'}` : `${Math.round(d / 7)} weeks`);
const iso = (value: string) => new Date(value);
/** A yyyy-mm-dd date at local midnight. */
const localDate = (value: string) => {
  const [y, m, d] = value.split('-').map(Number);
  return new Date(y, m - 1, d);
};

export const SEARCH_MIN = {
  /** Below this: no reply rate anywhere ("early days"). */
  sentForRate: 5,
  /** Below this: no typical time to reply. */
  repliesForMedian: 3,
  /** A source needs this many sent to be ranked. */
  sentPerSource: 3,
  /** No activity for this long after applying = gone quiet. */
  quietDays: 21,
} as const;

/** What the screen and tile work from: the API response, the clock and whether it's a saved copy. */
export type SearchModel = { data: SearchInsights; now: Date; offline: boolean };

export type SearchMode = 'offer' | 'nothing' | 'early' | 'quiet' | 'noes' | 'waiting' | 'rate';

/** "1 in 4", "6 in 10", "All", "None yet": a friendly fraction; the exact counts always sit beside it. */
export function searchRatio(n: number, of: number): string {
  if (!of || !n) return 'None yet';
  const r = n / of;
  if (r >= 0.95) return 'All';
  if (r > 0.5) return `${Math.round(r * 10)} in 10`;
  return `1 in ${Math.max(2, Math.round(1 / r))}`;
}

/** Hearing back: the rate shows from 5 sent, the typical days from 3 replies. */
export function searchReplies(data: SearchInsights) {
  const { count, rejections, median_days: medianDays, each } = data.replies;
  return {
    sent: data.sent,
    replies: count,
    noes: rejections,
    showRate: data.sent >= SEARCH_MIN.sentForRate,
    ratio: searchRatio(count, data.sent),
    showMedian: count >= SEARCH_MIN.repliesForMedian && medianDays !== null,
    medianDays,
    each,
  };
}
export type SearchRepliesSummary = ReturnType<typeof searchReplies>;

/** Gone quiet, not archived, longest first. */
const quietRows = (data: SearchInsights) => data.gone_quiet;

/** Which story to tell, in priority: offer → nothing → early → quiet (3+) → all no's → waiting → rate. */
export function searchMode(m: SearchModel): SearchMode {
  const { data } = m;
  const rep = searchReplies(data);
  if (data.results.offer) return 'offer';
  if (!data.sent) return 'nothing';
  if (!rep.showRate) return 'early';
  if (quietRows(data).length >= 3) return 'quiet';
  if (rep.replies && rep.noes === rep.replies) return 'noes';
  if (!rep.replies) return 'waiting';
  return 'rate';
}

/** The first application with an offer (the tile and hero name it). */
const firstOffer = (data: SearchInsights) => data.groups.moving.find((row) => row.result === 'offer') ?? null;

export type SearchTone = 'mint' | 'amber' | 'plain';

/** The Tools tile: chip, headline figure, status, and what a screen reader says. */
export function searchTile(m: SearchModel): { chip: string; headline: string; status: string; tone: SearchTone; spoken: string } {
  const { data, offline } = m;
  const mode = searchMode(m);
  const rep = searchReplies(data);
  const chip = (text: string) => (offline ? 'OFFLINE' : text.toUpperCase());
  const offer = firstOffer(data);
  const tile = (() => {
    switch (mode) {
      case 'offer':
        return { chip: chip('Offer'), headline: offer?.company_name ?? 'An offer', status: offer?.job_title ?? 'A role you applied for', tone: 'mint' as const };
      case 'nothing':
        return { chip: offline ? 'OFFLINE' : '', headline: 'Nothing sent yet', status: 'Results show up here', tone: 'plain' as const };
      case 'early':
        return { chip: chip('Getting started'), headline: `${data.sent} sent`, status: 'Rates show from 5 sent', tone: 'plain' as const };
      case 'quiet':
        return { chip: chip(`${quietRows(data).length} gone quiet`), headline: rep.ratio, status: 'heard back', tone: 'amber' as const };
      case 'noes':
        return { chip: chip(`${data.sent} sent`), headline: `${rep.replies} replies`, status: "They're reading them", tone: 'plain' as const };
      case 'waiting':
        return { chip: chip(`${data.sent} sent`), headline: 'No replies yet', status: 'Most take 1 to 3 weeks', tone: 'plain' as const };
      default:
        return { chip: chip(`${data.sent} sent`), headline: rep.ratio, status: 'heard back', tone: 'mint' as const };
    }
  })();
  // "Your search. 24 sent. 1 in 3, heard back. Opens Your search."
  const parts = ['Your search', offline ? 'Offline, showing what was saved' : '', mode === 'rate' || mode === 'quiet' ? `${data.sent} sent` : '', tile.chip && !offline && mode !== 'rate' ? sentenceCase(tile.chip) : ''];
  const figure = tile.status === 'heard back' ? `${tile.headline}, heard back` : `${tile.headline}. ${tile.status}`;
  const spoken = [...parts.filter(Boolean), figure, 'Opens Your search'].join('. ') + '.';
  return { ...tile, spoken };
}

const sentenceCase = (text: string) => text.charAt(0) + text.slice(1).toLowerCase();

/** The hero: label 13/700, headline 40/800 (28 when long), line 15/600, and the spoken label. */
export function searchHero(m: SearchModel): { label: string; headline: string; line: string; spoken: string } {
  const { data } = m;
  const mode = searchMode(m);
  const rep = searchReplies(data);
  const first = data.first_applied_at ? iso(data.first_applied_at) : null;
  // A shorter range names itself ("Last 30 days"), so its start never reads as the first application's date.
  const ranged = SEARCH_RANGES.find((r) => r.key === data.range && r.key !== 'all');
  const since = first ? `${ranged ? ranged.label : `Since ${sDate(first)}`} · ${data.sent} sent` : 'Your search';
  const offer = firstOffer(data);
  const hero = (() => {
    switch (mode) {
      case 'offer':
        return { label: since, headline: 'An offer', line: `${offer?.company_name}, ${offer?.job_title}. You got here.` };
      case 'nothing':
        // Short enough for one line beside the harbour (the label above says "Your search").
        return { label: 'Your search', headline: 'Nothing yet', line: 'Once you apply, this fills in.' };
      case 'early':
        return {
          label: since,
          headline: `${data.sent} sent`,
          line: rep.replies ? `${rep.replies} replied so far. Rates show from 5 sent.` : 'Rates show from 5 sent.',
        };
      case 'noes':
        return { label: since, headline: `${rep.replies} replies`, line: 'All no so far, which means they’re being read.' };
      case 'waiting':
        return { label: since, headline: 'No replies yet', line: 'Common at the start. Most take 1 to 3 weeks.' };
      default: {
        const moving = data.groups.moving.length;
        return moving
          ? { label: since, headline: `${moving} in progress`, line: `${rep.ratio} heard back · ${rep.replies} of ${data.sent}` }
          : { label: since, headline: `${rep.ratio} heard back`, line: `${rep.replies} of ${data.sent} replied so far.` };
      }
    }
  })();
  const spoken = `${hero.label.replace(' · ', ', ')}. ${hero.headline}. ${hero.line.replace(' · ', ', ')}`;
  return { ...hero, spoken };
}

/** Headline sizes: hero 40 (28 past 10 characters), tile 26 (22 past 10). */
export const heroHeadlineSize = (headline: string) => (headline.length > 10 ? 28 : 40);
export const tileHeadlineSize = (headline: string) => (headline.length > 10 ? 22 : 26);

/* ---------- groups: the switch and its lists ---------- */

export type NextStep = { short: string; line: string; date: Date | null; tone: 'green' | 'plain' };

/** The next step for an application that's in progress: `short` names it, `line` is the row's third line. */
export function searchNextStep(row: SearchRow): NextStep {
  const step = row.next_step ?? { kind: 'in_touch' as NextStepKind, at: null, due: null };
  const due = step.due ? iso(step.due) : null;
  switch (step.kind) {
    case 'offer':
      return { short: 'Offer', line: due ? `Offer · reply by ${sDay(due)}` : 'Offer received', date: due, tone: 'green' };
    case 'interview':
      return due
        ? { short: 'Interview', line: `Interview ${sDay(due)}, ${sTime(due)}`, date: due, tone: 'green' }
        : { short: 'Interview', line: 'Interview stage · no date yet', date: null, tone: 'plain' };
    case 'assessment':
      return due
        ? { short: 'Assessment', line: `Assessment due ${sDay(due)}`, date: due, tone: 'green' }
        : { short: 'Assessment', line: 'Assessment to do', date: null, tone: 'plain' };
    case 'interviewed': {
      const at = step.at ? iso(step.at) : null;
      return { short: 'Interviewed', line: at ? `Interviewed ${sDate(at)} · waiting to hear` : 'Interviewed · waiting to hear', date: null, tone: 'plain' };
    }
    case 'interview_undated':
      return { short: 'Interview', line: 'Interview stage · no date yet', date: null, tone: 'plain' };
    case 'assessment_undated':
      return { short: 'Assessment', line: 'Assessment to do', date: null, tone: 'plain' };
    default:
      return { short: 'In touch', line: 'A recruiter got in touch', date: null, tone: 'plain' };
  }
}

export const SEARCH_GROUPS: { place: Place; label: string; color: string }[] = [
  { place: 'moving', label: 'In progress', color: '#2E9C74' },
  { place: 'sea', label: 'Waiting', color: '#7FB3D6' },
  { place: 'no', label: 'No', color: '#9AA7A1' },
  // A faded slate, like the far boats: gone quiet isn't a warning (amber is for the free-plan limit and drafts).
  { place: 'horizon', label: 'Gone quiet', color: '#B7C3CE' },
];

/** What each group's list says when it's empty. */
export const SEARCH_GROUP_EMPTY: Record<Place, string> = {
  moving: 'Nothing in progress yet. Replies, interviews and offers show up here.',
  sea: 'Nothing waiting. Everything you sent has had an answer or gone quiet.',
  no: 'No one has said no.',
  horizon: 'Nothing has gone quiet.',
};

export type SearchGroup = { place: Place; label: string; color: string; count: number; sub: string };

/**
 * The switch's groups. Withdrawn applications are closed, so they sit with No,
 * not Gone quiet: Gone quiet then counts the same as its card.
 */
export function searchPlaces(data: SearchInsights): SearchInsights['groups'] {
  const { groups } = data;
  const withdrawn = groups.horizon.filter((row) => row.result === 'withdrawn');
  if (!withdrawn.length) return groups;
  return { ...groups, no: [...groups.no, ...withdrawn], horizon: groups.horizon.filter((row) => row.result !== 'withdrawn') };
}

/** The switch: In progress · Waiting · No · Gone quiet, with counts and each group's sub-line. */
export function searchGroups(m: SearchModel): SearchGroup[] {
  const groups = searchPlaces(m.data);
  const steps = groups.moving.map((row) => searchNextStep(row).short);
  const n = (k: string) => steps.filter((x) => x === k).length;
  const ivs = n('Interview') + n('Interviewed');
  const parts = (
    [
      [n('Offer'), n('Offer') === 1 ? 'offer' : 'offers'],
      [ivs, ivs === 1 ? 'interview' : 'interviews'],
      [n('Assessment'), n('Assessment') === 1 ? 'assessment' : 'assessments'],
      [n('In touch'), 'in touch'],
    ] as const
  )
    .filter(([x]) => x)
    .map(([x, l]) => `${x} ${l}`);
  const withdrawn = groups.no.filter((row) => row.result === 'withdrawn').length;
  const sub: Record<Place, string> = {
    moving: parts.join(' · ') || 'Nothing in progress yet',
    sea: 'Sent in the last 3 weeks, no reply yet',
    no: withdrawn ? `${groups.no.length - withdrawn} said no · ${withdrawn} withdrawn` : 'Replied with a no. They read it.',
    horizon: 'No news in 3 weeks or more',
  };
  return SEARCH_GROUPS.map((g) => ({ ...g, count: groups[g.place].length, sub: sub[g.place] }));
}

/** The switch's first pick: Gone quiet when lots have gone quiet, else the first group with anything in it. */
export function searchDefaultPlace(m: SearchModel): Place {
  if (searchMode(m) === 'quiet') return 'horizon';
  const groups = searchPlaces(m.data);
  return SEARCH_GROUPS.find((g) => groups[g.place].length > 0)?.place ?? 'moving';
}

export type SearchListRow = {
  slug: string;
  company: string;
  role: string;
  /** The neutral tag ("No", "Sent 6d ago", "88d quiet", "Withdrawn"); none for In progress. */
  status: string | null;
  /** In progress: the next step, the row's third line. */
  line: string | null;
  tone: 'green' | 'plain' | 'amber';
  spoken: string;
};

/** One group's applications, for the list under the switch. Offers first, then the soonest date. */
export function searchGroupApps(m: SearchModel, place: Place): SearchListRow[] {
  const { now } = m;
  const days = (d: Date) => Math.round((now.getTime() - d.getTime()) / DAY);
  const rows = searchPlaces(m.data)[place].filter((row) => !row.archived);
  const built = rows.map((row) => {
    const applied = iso(row.applied_at);
    const last = iso(row.last_activity_at);
    const base = { slug: row.slug, company: row.company_name, role: row.job_title };
    let out: SearchListRow & { sort: [number, number] };
    if (place === 'moving') {
      const st = searchNextStep(row);
      out = {
        ...base,
        status: null,
        line: st.line,
        tone: st.date ? 'green' : 'plain',
        spoken: '',
        sort: st.short === 'Offer' ? [0, 0] : st.date ? [1, st.date.getTime()] : [2, -last.getTime()],
      };
    } else if (place === 'no') {
      const withdrawn = row.result === 'withdrawn';
      out = { ...base, status: withdrawn ? 'Withdrawn' : 'No', line: null, tone: 'plain', spoken: '', sort: [0, -last.getTime()] };
    } else if (place === 'sea') {
      const d = days(applied);
      out = { ...base, status: `Sent ${d === 0 ? 'today' : `${d}d ago`}`, line: null, tone: 'plain', spoken: '', sort: [0, -applied.getTime()] };
    } else {
      out = {
        ...base,
        status: `${days(last)} days quiet`,
        line: null,
        tone: 'amber',
        spoken: '',
        sort: [0, last.getTime()],
      };
    }
    const said = out.line ?? (out.status ?? '').replace(/(\d+)d /, (_, n) => `${n} days `);
    out.spoken = [out.company, out.role, said].filter(Boolean).join(', ');
    return out;
  });
  return built
    .sort((a, b) => a.sort[0] - b.sort[0] || a.sort[1] - b.sort[1])
    .map(({ sort: _sort, ...row }) => row);
}

/* ---------- gone quiet ---------- */

export type SearchQuietItem = SearchQuietRow & { meta: string; review: string; tip: string; spoken: string };

/** Gone quiet, longest first, with the card's line, the review sheet's line and its tip. */
export function searchQuiet(m: SearchModel): SearchQuietItem[] {
  return quietRows(m.data).map(searchQuietItem);
}

/** One gone-quiet application as the card and the review sheet word it (Follow-ups opens the same review). */
export function searchQuietItem(row: SearchQuietRow): SearchQuietItem {
  const applied = iso(row.applied_at);
  return {
    ...row,
    meta: `${row.followed_up ? 'Followed up · ' : `Applied ${sDate(applied)} · `}no news in ${row.days} days`,
    review: `Applied ${sDate(applied)} · no news in ${row.days} days`,
    tip: row.followed_up
      ? 'You’ve already followed up. It’s fine to close it; it stays in your archive.'
      : 'A short, friendly follow-up often gets an answer. If you’ve moved on, close it.',
    spoken: `${row.company_name}, ${row.job_title}. No news in ${row.days} days.`,
  };
}

/** The Gone quiet card: "2 have gone quiet", up to three names, and the explanation. */
export function searchQuietCard(items: SearchQuietItem[]) {
  const names = items.map((q) => q.company_name);
  const shown = names.slice(0, 3);
  const more = names.length - shown.length;
  return {
    title: `${items.length} ${items.length === 1 ? 'has' : 'have'} gone quiet`,
    names: more > 0 ? `${shown.join(', ')} and ${more} more` : listJoin(shown),
    tiles: shown,
    extra: more,
    explain: 'No news in 3 weeks or more. A follow-up, a little more time, or closing it all count as dealing with it.',
  };
}

/** "A", "A and B", "A, B and C". */
export const listJoin = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

/** Choices in the review sheet. Keep waiting logs a 'snoozed' event, so it comes back after another 21 days without news. */
export const SEARCH_QUIET_ACTIONS = [
  { key: 'follow', label: 'Follow up', hint: 'Logs a follow-up' },
  { key: 'wait', label: 'Keep waiting', hint: 'Asks again in 3 weeks' },
  { key: 'close', label: 'Close it', hint: 'Moves it to your archive' },
] as const;
export type SearchQuietAction = (typeof SEARCH_QUIET_ACTIONS)[number]['key'];

/* ---------- how it's going ---------- */

export const SEARCH_FUNNEL_COLORS = ['#BFD8EC', '#7FB3D6', '#2E9C74', '#075B43'] as const;

/** Sent → replied → interview → offer. Shows from 5 sent; `line` names the strongest step (base of 3+), kindly. */
export function searchFunnel(data: SearchInsights) {
  const { sent, replied, interview: iv, offer } = data.funnel ?? { sent: 0, replied: 0, interview: 0, offer: 0 };
  const steps = (
    [
      ['Sent', sent],
      ['Replied', replied],
      ['Interview', iv],
      ['Offer', offer],
    ] as const
  ).map(([label, count], i) => ({ label, count, share: sent ? count / sent : 0, color: SEARCH_FUNNEL_COLORS[i] }));
  const candidates = (
    [
      [replied, sent, `${replied} of ${sent} heard back. Getting replies is going well.`],
      [iv, replied, `${iv} of ${replied} replies turned into interviews, which is a strong step.`],
      [offer, iv, `${offer} of ${iv}${iv === 1 ? ' interview' : ' interviews'} led to an offer.`],
    ] as const
  )
    .filter(([x, base]) => base >= 3 && x / base >= 0.4)
    .sort((p, q) => q[0] / q[1] - p[0] / p[1]);
  return {
    show: sent >= SEARCH_MIN.sentForRate,
    steps,
    line: candidates.length ? candidates[0][2] : 'Most applications stop at the first step. That’s normal, and it changes with each reply.',
    spoken: `How far they get: ${steps.map((s) => `${s.label} ${s.count}`).join(', ')}.`,
  };
}

/** Days a range covers (null: all time). */
const RANGE_DAYS: Record<SearchRange, number | null> = { '30d': 30, '90d': 90, all: null };

/** The first day a range covers: today − 30 days ("Last 30 days" on 17 Nov starts 18 Oct). Null for all time. */
export function rangeStart(range: SearchRange, now: Date): Date | null {
  const days = RANGE_DAYS[range];
  return days === null ? null : new Date(now.getFullYear(), now.getMonth(), now.getDate() - days);
}

/**
 * The weekly chart (Monday starts): the last 8 weeks, or within a shorter range only the weeks
 * wholly inside it. A week the range cuts in half would show only part of what was sent, so it
 * isn't drawn at all. Shows from 3 weeks after the first application.
 */
export function searchWeeks(data: SearchInsights, now: Date) {
  const from = rangeStart(data.range, now)?.getTime() ?? null;
  const weeks = data.weeks
    .map((w, i) => ({
      ...w,
      label: sDate(localDate(w.start)),
      current: i === data.weeks.length - 1,
    }))
    .filter((w) => from === null || localDate(w.start).getTime() >= from);
  // Start at the first week with anything in it (All time began a week before the first send).
  const firstUsed = weeks.findIndex((w) => w.sent > 0 || w.replies > 0);
  if (firstUsed > 0) weeks.splice(0, firstUsed);
  const avg = (ws: typeof weeks, k: 'sent' | 'replies') => (ws.length ? ws.reduce((t, w) => t + w[k], 0) / ws.length : 0);
  const recent = weeks.slice(-3);
  const before = weeks.slice(0, -3);
  let line = `Steady: about ${Math.max(1, Math.round(avg(weeks, 'sent')))} sent a week.`;
  if (avg(recent, 'replies') > avg(before, 'replies') * 1.3 && recent.reduce((t, w) => t + w.replies, 0) >= 2) {
    line = 'Replies picked up in the last 3 weeks.';
  } else if (avg(recent, 'sent') < avg(before, 'sent') * 0.6) {
    line = 'Fewer sent lately. Replies usually follow sending by one to three weeks.';
  }
  const first = data.first_applied_at ? iso(data.first_applied_at) : null;
  const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
  return {
    show: !!first && (now.getTime() - first.getTime()) / DAY >= 21,
    weeks,
    line,
    max: Math.max(1, ...weeks.map((w) => w.sent)),
    title: weeks.length === 1 ? 'This week' : `Last ${weeks.length} weeks`,
    spoken: `Last ${weeks.length} weeks. ${weeks
      .map((w) => `${w.current ? 'This week' : `Week of ${w.label}`}: ${plural(w.sent, 'sent').replace('sents', 'sent')}, ${plural(w.replies, 'reply').replace('replys', 'replies')}`)
      .join('. ')}.`,
  };
}

export const SEARCH_STRIP_DAYS = 28;

/** Days to first reply on a 0–28+ axis. Dots closer than 1.5 days stack; `within`: the day by which 80% had come (3+ replies). */
export function searchReplyStrip(rep: SearchRepliesSummary) {
  const placed: { d: number; row: number }[] = [];
  const dots = rep.each
    .slice()
    .sort((a, b) => a.days - b.days)
    .map((e) => {
      const d = Math.min(e.days, SEARCH_STRIP_DAYS);
      let row = 0;
      while (placed.some((p) => p.row === row && Math.abs(p.d - d) < 1.5)) row += 1;
      placed.push({ d, row });
      return { ...e, x: d / SEARCH_STRIP_DAYS, row };
    });
  const sorted = rep.each.map((e) => e.days).sort((a, b) => a - b);
  const within = sorted.length >= SEARCH_MIN.repliesForMedian ? sorted[Math.ceil(sorted.length * 0.8) - 1] : null;
  return {
    dots,
    within,
    median: rep.showMedian ? rep.medianDays : null,
    longest: sorted.length ? sorted[sorted.length - 1] : null,
    spoken: rep.each.length ? `Days to first reply: ${rep.each.map((e) => `${e.company_name} ${e.days}`).join(', ')}.` : '',
  };
}

/** HEARING BACK's words: the lead, the sub-line and the gentle note. */
export function searchHearing(m: SearchModel) {
  const rep = searchReplies(m.data);
  const strip = searchReplyStrip(rep);
  const mode = searchMode(m);
  const lead =
    rep.showMedian && rep.medianDays !== null
      ? `Usually ${sWeeks(rep.medianDays)} to hear back`
      : `${rep.replies} ${rep.replies === 1 ? 'reply' : 'replies'} so far`;
  const sub =
    strip.within !== null ? `Most replies came within ${sWeeks(strip.within)}. After 3 weeks, a reply is rare.` : null;
  const note = !rep.showRate
    ? 'Rates show from 5 sent. Until then, each reply shows here as it comes in.'
    : mode === 'noes'
      ? 'All no so far, which means they’re being read.'
      : !rep.replies
        ? 'Common at the start. Most take 1 to 3 weeks.'
        : null;
  return { rep, strip, lead, sub, note };
}

/** General guidance shown under Hearing back. Not data; labelled as such. */
export const SEARCH_GUIDANCE =
  'General guidance, not your data: hearing back from a small share of applications is common, and referrals usually do better than cold applications.';

/* ---------- what to try ---------- */

/** Ranked sources (reply share, then interview share, then sent) with 3+ sent; the rest are "few"; "No source" apart. */
export function searchSources(data: SearchInsights) {
  const all = data.sources;
  const none = all.find((g) => g.key === 'none') ?? null;
  const named = all.filter((g) => g.key !== 'none');
  const ranked = named
    .filter((g) => g.sent >= SEARCH_MIN.sentPerSource)
    .sort(
      (x, y) =>
        y.replied / y.sent - x.replied / x.sent || y.interviews / y.sent - x.interviews / x.sent || y.sent - x.sent,
    )
    .map((g) => ({
      ...g,
      replyShare: g.replied / g.sent,
      interviewShare: g.interviews / g.sent,
      line: `${g.replied} of ${g.sent} replied · ${g.interviews === 1 ? '1 interview' : `${g.interviews} interviews`}`,
      spoken: `${g.name}: ${g.replied} of ${g.sent} replied, ${g.interviews} led to an interview`,
    }));
  const few = named
    .filter((g) => g.sent < SEARCH_MIN.sentPerSource)
    .sort((x, y) => y.sent - x.sent)
    .map((g: SearchSourceCount) => ({ ...g, line: `${g.sent} sent${g.replied ? ` · ${g.replied} replied` : ''}` }));
  return {
    ranked,
    few,
    none,
    noneShare: none && data.sent ? none.sent / data.sent : 0,
    allMissing: !named.length && !!none,
    /** Why there's nothing to rank yet, or null. */
    waitingFor: data.sent < SEARCH_MIN.sentForRate
      ? 'Shows which sources work best once you’ve sent 5.'
      : !data.replies.count
        ? 'Shows which sources work best once replies come in.'
        : null,
  };
}

export const SEARCH_FILLS_IN =
  'Each application you send becomes a boat in the harbour. Replies bring them in to the jetty. From 5 sent, this shows how many hear back, how far they get, how long replies take and which sources work best.';

export const SEARCH_FOOTNOTE =
  'Counts from the day you applied. A reply is any first answer, including a no. Quiet means 21 days without news.';

export const SEARCH_RANGES = [
  { key: '30d', label: 'Last 30 days', short: '30 days' },
  { key: '90d', label: 'Last 90 days', short: '90 days' },
  { key: 'all', label: 'All time', short: 'All time' },
] as const;



/**
 * The review's choices as already made: they leave Gone quiet; Follow up and
 * Keep waiting count as news (back to Waiting), Close it archives.
 */
export function withReviewed(data: SearchInsights, reviewed: ReadonlyMap<string, { action: string }>, now: Date): SearchInsights {
  if (!reviewed.size) return data;
  const at = now.toISOString();
  const moved = data.groups.horizon.filter((row) => reviewed.has(row.slug) && reviewed.get(row.slug)!.action !== 'close');
  const movedSlugs = new Set(moved.map((row) => row.slug));
  const horizon = data.groups.horizon
    .filter((row) => !movedSlugs.has(row.slug))
    .map((row) => (reviewed.get(row.slug)?.action === 'close' ? { ...row, archived: true } : row));
  const sea = [...moved.map((row) => ({ ...row, result: 'waiting' as const, last_activity_at: at })), ...data.groups.sea];
  return {
    ...data,
    results: { ...data.results, quiet: data.results.quiet - moved.length, waiting: data.results.waiting + moved.length },
    groups: { ...data.groups, horizon, sea },
    gone_quiet: data.gone_quiet.filter((row) => !reviewed.has(row.slug)),
  };
}
