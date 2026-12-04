import { useQuery } from '@tanstack/react-query';

import { api } from '@/api/client';
import { STAGE_LABELS } from '@/lib/format';
import { useAuth } from '@/auth/auth';
import type { ApplicationEvent } from '@/types/application-event';
import type { User } from '@/types/auth';
import type { JobApplication } from '@/types/job-application';
import type { ApplicationUpdateInput } from '@/types/job-application-update';
import { autoFixable, keepAndMerge, touchesMerged } from './lib/tidy';
import type { Ghosted, GoalWeek, InterviewsResponse, PrepChange, PrepPayload, SearchInsights, SearchRange, TidyIssue, TidyUp, WeeklyGoalProgress } from './types';

/** The tools' reads, the same endpoints as the app's services. */
export const useInterviews = () => useQuery({ queryKey: ['tools', 'interviews'], queryFn: () => api<InterviewsResponse>('/api/v1/interviews') });
export const useGhosted = () => useQuery({ queryKey: ['tools', 'ghosted'], queryFn: () => api<Ghosted>('/api/v1/ghosted') });
export const useWeeklyGoal = () =>
  useQuery({ queryKey: ['tools', 'weekly-goal'], queryFn: () => api<WeeklyGoalProgress>('/api/v1/weekly_goal') });
export const useGoalWeek = (week: string) =>
  useQuery({
    queryKey: ['tools', 'weekly-goal', week],
    queryFn: () => api<GoalWeek>(`/api/v1/weekly_goal/weeks/${encodeURIComponent(week)}`),
  });
export const useSearchInsights = (range: SearchRange) =>
  useQuery({
    queryKey: ['tools', 'search', range],
    queryFn: () => api<SearchInsights>(`/api/v1/search-insights?range=${range}`),
    placeholderData: (previous) => previous,
  });
export const useTidyUp = () => useQuery({ queryKey: ['tools', 'tidy-up'], queryFn: () => api<TidyUp>('/api/v1/tidy-up') });
export const usePrep = (eventSlug: string) =>
  useQuery({
    queryKey: ['tools', 'prep', eventSlug],
    queryFn: () => api<PrepPayload>(`/api/v1/interviews/${encodeURIComponent(eventSlug)}/prep`),
  });

const appPath = (slug: string) => `/api/v1/job-applications/${encodeURIComponent(slug)}`;

/** Logs an update (What happened?). Resolves with the logged event, for Undo. */
export const logUpdate = (slug: string, update: ApplicationUpdateInput) =>
  api<{ job_application: JobApplication; application_event: ApplicationEvent }>(`${appPath(slug)}/updates`, {
    method: 'POST',
    body: { update },
  }).then((d) => d.application_event);

/** Takes back a logged update (and the stage change it made). */
export const undoUpdate = (slug: string, eventSlug: string) =>
  api(`${appPath(slug)}/updates/${encodeURIComponent(eventSlug)}`, { method: 'DELETE' });

export const archiveApplication = (slug: string) => api(appPath(slug), { method: 'DELETE' });
export const restoreApplication = (slug: string) => api(`${appPath(slug)}/restore`, { method: 'POST' });
export const updateApplication = (slug: string, input: { applied_at?: string | null; job_url?: string | null }) =>
  api(appPath(slug), { method: 'PATCH', body: { job_application: input } });

/** Weekly goal and other preferences live on the user. */
export const saveUser = (changes: Partial<Pick<User, 'weekly_goal' | 'weekly_goal_paused'>>) =>
  api<{ user: User }>('/api/v1/auth/me', { method: 'PATCH', body: { user: changes } });

export const mergeApplications = (keep: string, merge: string) =>
  api<{ merge: { id: string } }>('/api/v1/tidy-up/merges', { method: 'POST', body: { merge: { keep, merge } } }).then((d) => d.merge.id);
export const undoMerge = (id: string) => api(`/api/v1/tidy-up/merges/${encodeURIComponent(id)}`, { method: 'DELETE' });
export const dismissIssue = (issueId: string) =>
  api('/api/v1/tidy-up/dismissals', { method: 'POST', body: { dismissal: { issue_id: issueId } } });
/** Takes back a dismissal (Undo): the issue shows in Tidy up again. */
export const undoDismissIssue = (issueId: string) => api(`/api/v1/tidy-up/dismissals/${encodeURIComponent(issueId)}`, { method: 'DELETE' });

export const updatePrep = (prepSlug: string, change: PrepChange) =>
  api<PrepPayload>(`/api/v1/preps/${encodeURIComponent(prepSlug)}`, { method: 'PATCH', body: { prep: change } });
export const createPrep = (eventSlug: string) =>
  api<PrepPayload>(`/api/v1/interviews/${encodeURIComponent(eventSlug)}/prep`, { method: 'POST' });

/** Pro, or Pro features made free for everyone. */
export function useIsPro(): boolean {
  const sub = useAuth().user?.subscription;
  return sub?.plan === 'pro' || (!!sub?.pro_features_for_everyone && sub.applications_limit == null);
}

export type AutoFixResult = {
  fixed: number;
  failed: number;
  skipped: number;
  mergedAway: ReadonlySet<string>;
  /** Takes back everything this run saved (newest first). */
  undo: () => Promise<void>;
};

/** What Fix N automatically will do, one line per issue ("Merge the two Acme · Designer copies"). */
export function autoFixPlan(issues: readonly TidyIssue[]): string[] {
  return autoFixable([...issues]).map((issue) => {
    if (issue.type === 'duplicate') {
      const { keep } = keepAndMerge(issue);
      return `Merge the two ${keep.company_name} · ${keep.job_title} copies`;
    }
    if (issue.type === 'stage') return `Move ${issue.app.company_name} to ${STAGE_LABELS[issue.suggested]}`;
    return '';
  });
}

/**
 * Fix N automatically (Pro, Tidy up): merges each duplicate into its suggested copy and applies
 * each stage suggestion, one at a time. Issues about a copy just merged away are passed over.
 * Never throws: what fails is left for the review. `undo` takes the saved changes back.
 */
export async function autoFix(issues: readonly TidyIssue[]): Promise<AutoFixResult> {
  const mergedAway = new Set<string>();
  const undos: (() => Promise<unknown>)[] = [];
  let fixed = 0;
  let failed = 0;
  let skipped = 0;
  for (const issue of autoFixable([...issues])) {
    if (touchesMerged(issue, mergedAway)) {
      skipped += 1;
      continue;
    }
    try {
      if (issue.type === 'duplicate') {
        const { keep, merge } = keepAndMerge(issue);
        const mergeId = await mergeApplications(keep.slug, merge.slug);
        mergedAway.add(merge.slug);
        undos.push(() => undoMerge(mergeId));
      } else if (issue.type === 'stage') {
        const event = await logUpdate(issue.app.slug, { type: 'stage_changed', stage: issue.suggested });
        undos.push(() => undoUpdate(issue.app.slug, event.slug));
      }
      fixed += 1;
    } catch {
      failed += 1;
    }
  }
  const undo = async () => {
    for (const step of undos.reverse()) await step().catch(() => {});
  };
  return { fixed, failed, skipped, mergedAway, undo };
}

/** What still needs the user after Fix N automatically: the issues it can't fix, less those about a copy it merged away. */
export function needYouAfter(open: readonly TidyIssue[], mergedAway: ReadonlySet<string>): number {
  const fixable = new Set(autoFixable([...open]));
  return open.filter((issue) => !fixable.has(issue) && !touchesMerged(issue, mergedAway)).length;
}
