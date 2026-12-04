import { STAGE_LABELS } from '@/lib/format';
import type { JobApplicationStage } from '@/types/job-application';
import type { DuplicateIssue, MissingField, TidyApp, TidyIssue, TidyIssueType, TidyUp } from '../types';

/**
 * Tidy up's rules and copy: which issues a plan sees, the tile's lines, the
 * duplicate check for Add application, and the review's wording. Pure; the
 * screens pass in the API's data (services/tidy-up) and the plan.
 */

/** Stage mismatches and interview outcomes are Pro. Duplicates and missing details are free. */
export function isProType(type: TidyIssueType): boolean {
  return type === 'stage' || type === 'outcome';
}

/** What the plan can fix now (`open`) and what's waiting behind Pro (`pro`, always empty on Pro). */
export function splitByPlan(data: TidyUp, isPro: boolean): { open: TidyIssue[]; pro: TidyIssue[] } {
  if (isPro) return { open: data.issues, pro: [] };
  return { open: data.issues.filter((issue) => !isProType(issue.type)), pro: data.issues.filter((issue) => isProType(issue.type)) };
}

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

/** "1 duplicate · 3 checks" (anything that isn't a duplicate is a check); '' when there's nothing. */
export function breakdown(issues: TidyIssue[]): string {
  const duplicates = issues.filter((issue) => issue.type === 'duplicate').length;
  const checks = issues.length - duplicates;
  return [duplicates && plural(duplicates, 'duplicate'), checks && plural(checks, 'check')].filter(Boolean).join(' · ');
}

/** The Tools tile: "4 to tidy" / "All tidy ✓", one line under it, and what VoiceOver reads. */
export function tidyTile(data: TidyUp, isPro: boolean): { headline: string; line: string; spoken: string } {
  const { open, pro } = splitByPlan(data, isPro);
  const headline = open.length ? `${open.length} to tidy` : 'All tidy ✓';
  const line = !isPro && pro.length ? `+${pro.length} more with Pro` : open.length ? breakdown(open) : 'Every application counted once';
  const spokenHeadline = open.length ? `${open.length} to tidy` : 'All tidy';
  const spokenLine = line.replace(' · ', ', ');
  return { headline, line, spoken: `Tidy up. ${spokenHeadline}: ${spokenLine}.` };
}

// The same rules as TidyUpIssues (nudj-rails), so Add application agrees with Tidy up.
const ABBREVIATIONS: Record<string, string> = {
  sr: 'senior',
  snr: 'senior',
  jr: 'junior',
  jnr: 'junior',
  eng: 'engineer',
  engr: 'engineer',
  dev: 'developer',
  mgr: 'manager',
  pm: 'product manager',
};

/** Query parameters that only say where a click came from, never which job (as Rails' TidyUpIssues). */
const TRACKING_PARAMS =
  /^(utm_.*|ref|refid|referrer|trk|trkinfo|trackingid|tracking_id|src|source|gh_src|lever-source|lever-origin|fbclid|gclid|msclkid|mc_[ce]id|_hs.*|share_id|sharetoken|origin|from|ebp|lipi|eid)$/;

/**
 * The job link as Tidy up compares it, or '': lowercase, without the scheme,
 * www., trailing slash or tracking parameters. The rest of the query stays,
 * sorted, since many sites name the job there (Indeed's ?jk=, Greenhouse's
 * ?gh_jid=); so do #/ and #! routes. Must match Rails' TidyUpIssues.link_key.
 */
export function linkKey(url: string | null | undefined): string {
  const rest = (url ?? '').trim().toLowerCase().replace(/^[a-z][a-z0-9+.-]*:\/\//, '').replace(/^www\./, '');
  const hashAt = rest.indexOf('#');
  const beforeHash = hashAt < 0 ? rest : rest.slice(0, hashAt);
  const fragment = hashAt < 0 ? null : rest.slice(hashAt + 1);
  const queryAt = beforeHash.indexOf('?');
  const path = queryAt < 0 ? beforeHash : beforeHash.slice(0, queryAt);
  const params = (queryAt < 0 ? '' : beforeHash.slice(queryAt + 1))
    .split('&')
    .filter((pair) => pair && !TRACKING_PARAMS.test(pair.split('=')[0]))
    .sort();
  let key = path.replace(/\/+$/, '');
  if (params.length) key += `?${params.join('&')}`;
  if (fragment !== null && /^[/!]/.test(fragment)) key += `#${fragment.replace(/\/+$/, '')}`;
  return key;
}

/** The title as Tidy up compares it: lowercase words, abbreviations spelled out. */
export function titleKey(title: string | null | undefined): string {
  return (title ?? '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => ABBREVIATIONS[word] ?? word)
    .join(' ');
}

const companyKey = (company: string | null | undefined) => (company ?? '').trim().toLowerCase().replace(/\s+/g, ' ');

type DuplicateInput = { company_name: string; job_title: string; job_url: string | null };

/**
 * An application already tracked for the same job: the same link first, then
 * the same company and title. Archived ones don't count. null if none.
 */
export function findDuplicate<T extends DuplicateInput & { archived_at?: string | null }>(
  input: DuplicateInput,
  apps: readonly T[],
): { match: 'link' | 'similar'; app: T } | null {
  const live = apps.filter((app) => !app.archived_at);
  const link = linkKey(input.job_url);
  const byLink = link ? live.find((app) => linkKey(app.job_url) === link) : undefined;
  if (byLink) return { match: 'link', app: byLink };
  const company = companyKey(input.company_name);
  const title = titleKey(input.job_title);
  if (!company || !title) return null;
  const similar = live.find((app) => companyKey(app.company_name) === company && titleKey(app.job_title) === title);
  return similar ? { match: 'similar', app: similar } : null;
}

/** "12 Oct" (day and short month), or '' without a date. */
export function shortDate(iso: string | null | undefined): string {
  const date = iso ? new Date(iso) : null;
  return date && !Number.isNaN(date.getTime()) ? date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '';
}

/** The stage as one word in a sentence ("Applied", "Interview", "Not applied yet"). */
export function stageWord(stage: JobApplicationStage): string {
  return STAGE_LABELS[stage];
}

/** "Applied 12 Oct", else the stage. */
export function appliedLine(app: TidyApp): string {
  return app.applied_at ? `Applied ${shortDate(app.applied_at)}` : stageWord(app.stage);
}

/** What's different between two copies, on one line: "LinkedIn vs SEEK · Applied 12 Oct vs 3 Nov". */
export function differences(a: TidyApp, b: TidyApp): string {
  const parts: string[] = [];
  if ((a.source ?? '') !== (b.source ?? '')) parts.push(`${a.source || 'No source'} vs ${b.source || 'No source'}`);
  if (shortDate(a.applied_at) !== shortDate(b.applied_at)) {
    parts.push(`Applied ${shortDate(a.applied_at) || 'no date'} vs ${shortDate(b.applied_at) || 'no date'}`);
  }
  if (a.stage !== b.stage) parts.push(`${stageWord(a.stage)} vs ${stageWord(b.stage)}`);
  if (a.job_title !== b.job_title) parts.push(`“${a.job_title}” vs “${b.job_title}”`);
  if (linkKey(a.job_url) !== linkKey(b.job_url)) parts.push(a.job_url && b.job_url ? 'Different job links' : 'Only one has a job link');
  return parts.length ? parts.join(' · ') : 'Nothing: the details match';
}

const RANK: Record<JobApplicationStage, number> = { draft: 0, applied: 1, assessment: 2, interview: 3, offer: 4, rejected: 5, withdrawn: 5 };

/** Why the suggested copy is the one to keep (the merge sheet's mark). */
export function keepReason(issue: DuplicateIssue): 'Further along' | 'More history' | 'Added first' {
  const [a, b] = issue.apps;
  if (RANK[a.stage] !== RANK[b.stage]) return 'Further along';
  if (a.events_count !== b.events_count) return 'More history';
  return 'Added first';
}

/** The kept copy and the other one. */
export function keepAndMerge(issue: DuplicateIssue, keep = issue.keep): { keep: TidyApp; merge: TidyApp } {
  const [a, b] = issue.apps;
  return a.slug === keep ? { keep: a, merge: b } : { keep: b, merge: a };
}

/** The application an issue is about (a duplicate's suggested keep). */
export function issueApp(issue: TidyIssue): TidyApp {
  return issue.type === 'duplicate' ? keepAndMerge(issue).keep : issue.app;
}

export const GROUPS = [
  { type: 'duplicate', title: 'Duplicates' },
  { type: 'stage', title: 'Stage mismatches' },
  { type: 'outcome', title: 'Interview outcomes' },
  { type: 'missing', title: 'Missing details' },
] as const satisfies readonly { type: TidyIssueType; title: string }[];

/** Each group with its issues, in the screen's order (empty groups left out). */
export function groupsOf(issues: TidyIssue[]): { type: TidyIssueType; title: string; count: number }[] {
  return GROUPS.map((group) => ({ ...group, count: issues.filter((issue) => issue.type === group.type).length })).filter(
    (group) => group.count > 0,
  );
}

/** Missing details' question. */
export function missingTitle(missing: MissingField[]): string {
  if (missing.includes('applied_at') && missing.includes('job_url')) return 'Add when you applied and the job link?';
  return missing.includes('applied_at') ? 'When did you apply?' : 'Add the job link?';
}

/** What the logged event was, in a sentence ("an interview", "an assessment", "an offer"). */
export function loggedWhat(eventType: string): string {
  if (eventType === 'assessment_received') return 'an assessment';
  if (eventType === 'offer_received') return 'an offer';
  return 'an interview';
}

/** "You logged an interview on 12 Nov, but this still says Applied." */
export function stageSentence(issue: Extract<TidyIssue, { type: 'stage' }>): string {
  return `You logged ${loggedWhat(issue.event.type)} on ${shortDate(issue.event.logged_at)}, but this still says ${stageWord(issue.app.stage)}.`;
}

/** Fix N automatically (Pro): what it can do alone. Missing details and outcomes need the user. */
export function autoFixable(issues: TidyIssue[]): TidyIssue[] {
  return issues.filter((issue) => issue.type === 'duplicate' || issue.type === 'stage');
}

/**
 * Whether an issue is about an application merged away (archived) in this
 * review or Fix N automatically. The server refuses those ("Archived
 * applications can't be merged.") and they're moot anyway: with A merged into
 * B, the A/C pair and A's missing details go. If C is still a copy of B, its
 * own B/C issue (Tidy up lists every pair) or the next check asks about it.
 */
export function touchesMerged(issue: TidyIssue, mergedAway: ReadonlySet<string>): boolean {
  if (!mergedAway.size) return false;
  return issue.type === 'duplicate' ? issue.apps.some((app) => mergedAway.has(app.slug)) : mergedAway.has(issue.app.slug);
}

/** The review's next card after `at`, passing over issues about a merged-away copy: its index, or queue.length when there's none. */
export function nextOpen(queue: readonly TidyIssue[], at: number, mergedAway: ReadonlySet<string>): number {
  let next = at + 1;
  while (next < queue.length && touchesMerged(queue[next], mergedAway)) next += 1;
  return next;
}

/**
 * The review's "of N": the cards up to the one on screen (`at`) plus those
 * still worth asking after it. Ones passed over for a merge count as done.
 */
export function reviewTotal(queue: readonly TidyIssue[], at: number, mergedAway: ReadonlySet<string>): number {
  return at + 1 + queue.slice(at + 1).filter((issue) => !touchesMerged(issue, mergedAway)).length;
}

/**
 * The toast after Fix N automatically: what it fixed, what still needs the
 * user (missing details, outcomes) and what didn't save (an error: those are
 * left for the review). `tone` is 'error' when something didn't save.
 */
export function autoFixToast({ fixed, failed, needYou }: { fixed: number; failed: number; needYou: number }): {
  message: string;
  tone?: 'error';
} {
  if (failed) {
    if (!fixed) return { message: 'Couldn’t fix them · try again', tone: 'error' };
    return { message: `Fixed ${fixed} · ${failed} didn’t save, try again`, tone: 'error' };
  }
  if (needYou) return { message: `Fixed ${fixed} · ${needYou} still need${needYou === 1 ? 's' : ''} you` };
  return { message: `Fixed ${fixed} · all tidy` };
}


/** The first duplicate (Today's row), or null. */
export function firstDuplicate(data: TidyUp | null): DuplicateIssue | null {
  if (!Array.isArray(data?.issues)) return null;
  return (data.issues.find((issue) => issue.type === 'duplicate') as DuplicateIssue | undefined) ?? null;
}
/**
 * Tidy up's review queue, as pure steps (the screen's useTidyReview holds the
 * state). The queue is fixed when the review starts; the state says which card
 * is on screen, what was handled and which copies were merged away. Every step
 * names its issue by id, never by a remembered position, so a late callback
 * (a merge's animation ending, an Undo from a toast after moving on) can't
 * land on the wrong card.
 */


export type ReviewState = {
  /** The card on screen; queue.length once finished. */
  index: number;
  /** Issues fixed or dismissed in this review (not skipped), for what's left at the end. */
  handled: ReadonlySet<string>;
  /** Merges done in this review: the duplicate's issue id → the slug merged away (archived). */
  merges: ReadonlyMap<string, string>;
};

export type ReviewStep =
  | { type: 'skip'; id: string }
  | { type: 'done'; id: string }
  | { type: 'merged'; id: string; slug: string }
  | { type: 'undone'; id: string };

export const REVIEW_START: ReviewState = { index: 0, handled: new Set(), merges: new Map() };

/** The review's queue: every issue the plan allows, one group (`group`) or one issue (`issue`, from Today). */
export function reviewQueue(data: TidyUp, isPro: boolean, { group, issue }: { group?: string; issue?: string }): TidyIssue[] {
  const { open } = splitByPlan(data, isPro);
  if (issue) return open.filter((i) => i.id === issue);
  if (group) return open.filter((i) => i.type === group);
  return open;
}

export const mergedAwayOf = (state: ReviewState): ReadonlySet<string> => new Set(state.merges.values());

export function reviewStep(queue: readonly TidyIssue[], state: ReviewState, step: ReviewStep): ReviewState {
  const at = queue.findIndex((issue) => issue.id === step.id);
  if (at < 0) return state;
  const onScreen = queue[state.index]?.id === step.id;

  switch (step.type) {
    case 'skip':
      // Only the card on screen can be skipped (a second tap lands on the next card's id).
      return onScreen ? { ...state, index: nextOpen(queue, state.index, mergedAwayOf(state)) } : state;
    case 'done': {
      const handled = new Set(state.handled).add(step.id);
      return { ...state, handled, index: onScreen ? nextOpen(queue, state.index, mergedAwayOf(state)) : state.index };
    }
    case 'merged': {
      const merges = new Map(state.merges).set(step.id, step.slug);
      const mergedAway = new Set(merges.values());
      const handled = new Set(state.handled).add(step.id);
      // Moves on from this card, or from one on screen that's now about the copy that went.
      const current = queue[state.index];
      const move = onScreen || (!!current && touchesMerged(current, mergedAway));
      return { index: move ? nextOpen(queue, state.index, mergedAway) : state.index, handled, merges };
    }
    case 'undone': {
      // Its copy is back, and so are the issues about it: show this card again.
      const handled = new Set(state.handled);
      handled.delete(step.id);
      const merges = new Map(state.merges);
      merges.delete(step.id);
      return { index: at, handled, merges };
    }
  }
}
