import { useQuery } from '@tanstack/react-query';

import { api } from '@/api/client';
import type { User } from '@/types/auth';
import type { QuickUpdate } from './today';

// Today's own reads and writes, on the app's endpoints (nudj-expo src/services/*).

/** GET /api/v1/weekly_goal: this week's progress. */
export type WeeklyGoalProgress = {
  set: boolean;
  target: number | null;
  paused: boolean;
  paused_by_search?: boolean;
  /** Newest first. */
  sent: { slug: string; company_name: string; job_title: string; applied_at: string }[];
  last_week: { count: number; goal: number | null } | null;
};

export const useWeeklyGoalProgress = () =>
  useQuery({ queryKey: ['today', 'weekly-goal'], queryFn: () => api<WeeklyGoalProgress>('/api/v1/weekly_goal') });

/** Your search's weeks (only what Your week reads). Loaded Friday to Sunday. */
export const useSearchWeeks = (enabled: boolean) =>
  useQuery({
    queryKey: ['today', 'search-weeks'],
    queryFn: () => api<{ weeks?: { sent: number; replies: number; interviews?: number }[] }>('/api/v1/search-insights?range=all'),
    enabled,
  });

type TidyApp = { slug: string; company_name: string; job_title: string };
type TidyIssue = { id: string; type: string; apps?: TidyApp[]; keep?: string };

/** Tidy up's first possible duplicate (a row under If you have time), or null. */
export function useTidyDuplicate(): { issue: string; company: string; title: string } | null {
  const { data } = useQuery({
    queryKey: ['today', 'tidy-up'],
    queryFn: () => api<{ issues: TidyIssue[] }>('/api/v1/tidy-up'),
    staleTime: 10 * 60_000,
    retry: false,
  });
  const issue = data?.issues?.find((i) => i.type === 'duplicate' && i.apps?.length === 2);
  if (!issue?.apps) return null;
  const keep = issue.apps.find((a) => a.slug === issue.keep) ?? issue.apps[0];
  return { issue: issue.id, company: keep.company_name, title: keep.job_title };
}

export type DoneDetails = { title: string; counted: boolean };

const dismissalPath = (key?: string) => (key ? `/api/v1/nudge-dismissals/${encodeURIComponent(key)}` : '/api/v1/nudge-dismissals');

/** Marks a nudge done (a tick passes `details`; dismissing a suggestion doesn't). */
export const dismissNudge = (key: string, details?: DoneDetails) =>
  api(dismissalPath(), { method: 'POST', body: { nudge_dismissal: { nudge_key: key, kind: 'done', ...details } } });

/** Hides a nudge until `until`. */
export const snoozeNudge = (key: string, until: Date) =>
  api(dismissalPath(), { method: 'POST', body: { nudge_dismissal: { nudge_key: key, kind: 'snoozed', snoozed_until: until.toISOString() } } });

/** Undoes a tick or a snooze. */
export const undismissNudge = (key: string) => api(dismissalPath(key), { method: 'DELETE' });

/** Records an update on the application's timeline. */
export const createUpdate = (slug: string, update: QuickUpdate | { type: 'interview_completed'; notes: string | null }) =>
  api<{ application_event?: { slug: string } }>(`/api/v1/job-applications/${encodeURIComponent(slug)}/updates`, { method: 'POST', body: { update } }).then(
    (payload) => payload?.application_event?.slug ?? null,
  );

/** Takes an update off the application's timeline (Undo, or a changed answer). */
export const deleteUpdate = (slug: string, eventSlug: string) =>
  api(`/api/v1/job-applications/${encodeURIComponent(slug)}/updates/${encodeURIComponent(eventSlug)}`, { method: 'DELETE' });

/** Opens the interview's prep (creating it the first time) and returns its slug. */
export const createPrep = (eventSlug: string) =>
  api<{ prep?: { slug: string } | null }>(`/api/v1/interviews/${encodeURIComponent(eventSlug)}/prep`, { method: 'POST' }).then(
    (payload) => payload.prep?.slug ?? null,
  );

export const setPrepReady = (prepSlug: string, ready: boolean) =>
  api(`/api/v1/preps/${encodeURIComponent(prepSlug)}`, { method: 'PATCH', body: { prep: { ready } } });

/** Saves account preferences (e.g. get_started_completed). */
export const updateMe = (user: Partial<Pick<User, 'get_started_completed'>>) =>
  api<{ user: User }>('/api/v1/auth/me', { method: 'PATCH', body: { user } }).then((d) => d.user);
