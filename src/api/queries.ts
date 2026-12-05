import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api } from '@/api/client';
import type { ApplicationEvent } from '@/types/application-event';
import type { User } from '@/types/auth';
import type { Briefing, UpNext } from '@/types/briefing';
import type { Dashboard } from '@/types/dashboard';
import type { JobApplication, JobApplicationInput } from '@/types/job-application';
import type { Nudge } from '@/types/nudge';

export type GoneQuiet = {
  job_application_slug: string;
  company_name: string;
  job_title: string;
  applied_at: string | null;
  last_activity_at: string | null;
  followed_up: boolean;
};

export type FollowUps = {
  nudges: Nudge[];
  snoozed: Nudge[];
  done_this_week: Nudge[];
  gone_quiet: GoneQuiet[];
  has_applications: boolean;
};

export type ApplicationDetail = { job_application: JobApplication; briefing: Briefing | null; up_next: UpNext | null };

export const keys = {
  me: ['me'] as const,
  dashboard: ['dashboard'] as const,
  applications: ['applications'] as const,
  application: (slug: string) => ['applications', slug] as const,
  events: (slug: string) => ['applications', slug, 'events'] as const,
  followUps: ['follow-ups'] as const,
};

export const useMe = (enabled = true) =>
  useQuery({ queryKey: keys.me, queryFn: () => api<{ user: User }>('/api/v1/auth/me').then((d) => d.user), enabled });

export const useDashboard = () =>
  useQuery({ queryKey: keys.dashboard, queryFn: () => api<Dashboard>('/api/v1/dashboard') });

export const useApplications = () =>
  useQuery({
    queryKey: keys.applications,
    queryFn: () => api<{ job_applications: JobApplication[] }>('/api/v1/job-applications').then((d) => d.job_applications),
  });

export const useApplication = (slug: string) =>
  useQuery({
    queryKey: keys.application(slug),
    queryFn: () => api<ApplicationDetail>(`/api/v1/job-applications/${encodeURIComponent(slug)}`),
  });

export const useEvents = (slug: string) =>
  useQuery({
    queryKey: keys.events(slug),
    queryFn: () =>
      api<{ application_events: ApplicationEvent[] }>(`/api/v1/job-applications/${encodeURIComponent(slug)}/events`).then(
        (d) => d.application_events,
      ),
  });

export const useFollowUps = () =>
  useQuery({ queryKey: keys.followUps, queryFn: () => api<FollowUps>('/api/v1/nudges?scope=follow_ups') });

/** New application. Everything that lists applications reloads afterwards. */
export function useCreateApplication() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: JobApplicationInput) =>
      api<{ job_application: JobApplication }>('/api/v1/job-applications', {
        method: 'POST',
        body: { job_application: input },
      }).then((d) => d.job_application),
    onSuccess: () => client.invalidateQueries(),
  });
}
