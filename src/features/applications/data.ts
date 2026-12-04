import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useState } from 'react';
import { useNavigate } from 'react-router';

import { api, ApiError, MESSAGES } from '@/api/client';
import { keys, type ApplicationDetail } from '@/api/queries';
import { useAuth } from '@/auth/auth';
import type { ApplicationEvent } from '@/types/application-event';
import type { JobApplication, JobApplicationInput, JobApplicationStage, WorkMode } from '@/types/job-application';
import type { ApplicationUpdateInput } from '@/types/job-application-update';
import type { PrepProgress } from '@/types/shared';
import { DETAIL_DEBRIEF, formatShortDay, isClosedStage, parseDate, stageLabel, type Application, type DetailDebrief, type NextCard, type StepAction } from './model';
import { showToast } from './toast';

/* The app's services/job-applications.ts, job-posts.ts and prep.ts, and its one-tap actions. */

const path = (slug: string) => `/api/v1/job-applications/${encodeURIComponent(slug)}`;

/** The API's message, without a closing full stop (no error message ends with one). */
export const errorMessage = (e: unknown) => (e instanceof ApiError ? e.message : MESSAGES.generic).replace(/\.$/, '');

/** Extra update types the API takes beyond the shared type (Mark done, Submitted). */
type UpdateInput = Omit<ApplicationUpdateInput, 'type'> & { type: ApplicationUpdateInput['type'] | 'next_action_done' | 'assessment_completed'; action?: string };

export const postUpdate = (slug: string, update: UpdateInput) =>
  api<{ job_application: JobApplication; application_event: ApplicationEvent }>(`${path(slug)}/updates`, { method: 'POST', body: { update } });
/** Undoes a recent update; the API removes its timeline event and puts the stage back. */
export const undoUpdate = (slug: string, eventSlug: string) =>
  api<{ job_application: JobApplication }>(`${path(slug)}/updates/${encodeURIComponent(eventSlug)}`, { method: 'DELETE' });
/** Plain field edits; never creates timeline events. */
export const patchApplication = (slug: string, input: Partial<JobApplicationInput>) =>
  api<{ job_application: Application }>(path(slug), { method: 'PATCH', body: { job_application: input } }).then((d) => d.job_application);
export const getApplication = (slug: string) => api<{ job_application: Application }>(path(slug)).then((d) => d.job_application);
/** Soft delete: the API sets archived_at; the record and its events are kept. */
export const archiveApplication = (slug: string) => api<null>(path(slug), { method: 'DELETE' });
export const restoreApplication = (slug: string) => api<{ job_application: Application }>(`${path(slug)}/restore`, { method: 'POST' });

export type JobPost = {
  description: string | null;
  salary: string | null;
  work_mode: WorkMode | null;
  employment_type: string | null;
  closes_at: string | null;
  source_url: string | null;
  captured_from: 'page' | 'server' | 'pasted';
  captured_at: string;
};
// The API saves the post with PUT; api() passes the method through, its type just doesn't list PUT yet.
export const saveJobPost = (slug: string, post: Partial<JobPost>) =>
  api(`${path(slug)}/job-post`, { method: 'PUT' as 'POST', body: { job_post: post } });
export const fetchJobPost = (slug: string) => api(`${path(slug)}/job-post/fetch`, { method: 'POST' });
export const deleteJobPost = (slug: string) => api(`${path(slug)}/job-post`, { method: 'DELETE' });

export const useJobPost = (slug: string, enabled: boolean) =>
  useQuery({
    queryKey: ['applications', slug, 'job-post'],
    queryFn: () => api<{ job_post: JobPost }>(`${path(slug)}/job-post`).then((d) => d.job_post),
    enabled,
    retry: false,
  });

export const useArchived = (enabled = true) =>
  useQuery({
    queryKey: ['archived-applications'],
    queryFn: () => api<{ job_applications: Application[] }>('/api/v1/job-applications?archived=true').then((d) => d.job_applications),
    enabled,
  });

type PrepPayload = { prep: { slug: string; progress?: PrepProgress; ready_at?: string | null } | null };

/** The interview's prep: its slug and progress (null before it's started). */
export const usePrep = (eventSlug: string | null) =>
  useQuery({
    queryKey: ['prep', eventSlug],
    queryFn: () =>
      api<PrepPayload>(`/api/v1/interviews/${encodeURIComponent(eventSlug!)}/prep`)
        .then((d) => {
          const p = d.prep;
          if (!p) return null;
          const progress = p.progress ?? { done: 0, total: 0, ready: false, started: false };
          return { slug: p.slug, progress: { ...progress, ready: progress.ready || !!p.ready_at } };
        })
        .catch(() => null),
    enabled: !!eventSlug,
  });

/** Reloads everything after a change (the app's invalidateData). */
export function useRefresh() {
  const client = useQueryClient();
  return useCallback(() => client.invalidateQueries(), [client]);
}

/**
 * Shows a change at once, in the list and in the open application, before the API answers.
 * Returns how to put things back (on failure or Undo).
 */
export function useOptimistic() {
  const client = useQueryClient();
  return useCallback(
    (slug: string, patch: Partial<JobApplication>) => {
      const listKey = keys.applications;
      const oneKey = keys.application(slug);
      client.cancelQueries({ queryKey: listKey, exact: true });
      client.cancelQueries({ queryKey: oneKey, exact: true });
      const list = client.getQueryData<JobApplication[]>(listKey);
      const one = client.getQueryData<ApplicationDetail>(oneKey);
      if (list) client.setQueryData(listKey, list.map((a) => (a.slug === slug ? { ...a, ...patch } : a)));
      if (one) client.setQueryData(oneKey, { ...one, job_application: { ...one.job_application, ...patch } });
      return () => {
        if (list) client.setQueryData(listKey, list);
        if (one) client.setQueryData(oneKey, one);
      };
    },
    [client],
  );
}

/** What the signed-in user's plan allows (the app's useEntitlements). */
export function useEntitlements() {
  const sub = useAuth().user?.subscription;
  const isPro = sub?.plan === 'pro';
  // As Profile reads it: Pro for everyone only when no free limit is set.
  const limit = isPro ? null : (sub?.applications_limit ?? null);
  const used = sub?.applications_used ?? 0;
  return {
    isPro,
    limit,
    used,
    atLimit: limit !== null && used >= limit,
    showMeter: limit !== null && used >= (sub?.usage_warning_at ?? Infinity),
  };
}

type Target = Pick<JobApplication, 'slug' | 'company_name'>;

/** Archive and restore, the same everywhere. Archiving offers Undo. */
export function useArchiveActions() {
  const refresh = useRefresh();
  const client = useQueryClient();
  const navigate = useNavigate();

  const restore = useCallback(
    async (application: Target, { quiet = false } = {}) => {
      try {
        await restoreApplication(application.slug);
      } catch (e) {
        const limit = e instanceof ApiError && e.status === 403;
        showToast(
          limit
            ? {
                message: `Your free plan is full. Archive another application to make room for ${application.company_name}`,
                tone: 'error',
                action: { label: 'See Nudj Pro', onPress: () => navigate('/upgrade') },
              }
            : { message: `Couldn’t restore. ${errorMessage(e)}`, tone: 'error' },
        );
        return false;
      }
      refresh();
      if (!quiet) {
        showToast({
          message: `Restored ${application.company_name}`,
          action: {
            label: 'Undo',
            onPress: () =>
              archiveApplication(application.slug).then(
                () => {
                  refresh();
                  showToast({ message: `Archived ${application.company_name}` });
                },
                (e) => showToast({ message: `Couldn’t undo. ${errorMessage(e)}`, tone: 'error' }),
              ),
          },
        });
      }
      return true;
    },
    [refresh, navigate],
  );

  const archive = useCallback(
    async (application: Target) => {
      // Gone from the list at once; back if the API says no.
      const list = client.getQueryData<JobApplication[]>(keys.applications);
      if (list) client.setQueryData(keys.applications, list.filter((a) => a.slug !== application.slug));
      try {
        await archiveApplication(application.slug);
      } catch (e) {
        if (list) client.setQueryData(keys.applications, list);
        showToast({ message: `Couldn’t archive. ${errorMessage(e)}`, tone: 'error' });
        return false;
      }
      refresh();
      showToast({
        message: `Archived ${application.company_name}`,
        action: {
          label: 'Undo',
          onPress: () => {
            restore(application, { quiet: true }).then((ok) => ok && showToast({ message: `Restored ${application.company_name}` }));
          },
        },
      });
      return true;
    },
    [refresh, restore, client],
  );

  return { archive, restore };
}


/** The Next card's one-tap actions, each saved at once with an Undo toast. */
export function useApplicationActions(application: Application, knownPrepSlug: string | null) {
  const refresh = useRefresh();
  const optimistic = useOptimistic();
  const [readyFor, setReadyFor] = useState<string | null>(null);
  // The debrief's card stays (with its advice) after saving, though the reload no longer picks it.
  const [debrief, setDebrief] = useState<{ card: NextCard; answer: DetailDebrief } | null>(null);
  const slug = application.slug;
  const fail = (e: unknown) => showToast({ message: errorMessage(e), tone: 'error' });
  const undo = (eventSlug: string, then?: () => Promise<unknown> | null) => () =>
    undoUpdate(slug, eventSlug)
      .then(() => then?.())
      .then(refresh, fail);

  /** Moves the stage at once (optimistic); the toast's Undo puts it back. */
  function moveStage(stage: JobApplicationStage, message: string) {
    const from = application.stage;
    // A new stage starts without the old stage's step (the API clears it too), except an interview still to come.
    const at = parseDate(application.next_action_at);
    const interviewAhead = !!at && /interview|prep/i.test(application.next_action ?? '') && at.getTime() + 90 * 60_000 > Date.now()
      && !isClosedStage(stage) && stage !== 'offer';
    const revert = optimistic(slug, {
      stage, ...(!interviewAhead && { next_action: null, next_action_at: null }),
      ...(stage === 'applied' && !application.applied_at && { applied_at: new Date().toISOString() }),
    });
    let undone = false;
    const saving = postUpdate(slug, { type: 'stage_changed', stage }).then(({ application_event: event }) => {
      if (!undone) refresh();
      return event;
    });
    saving.catch((e) => {
      if (undone) return;
      revert();
      fail(e);
    });
    showToast({
      message,
      action: {
        label: 'Undo',
        onPress: () => {
          undone = true;
          revert();
          saving
            .then((event) => undoUpdate(slug, event.slug))
            .then(
              () => {
                refresh();
                showToast({ message: `Back to ${stageLabel(from)}` });
              },
              () => {
                refresh();
                showToast({ message: 'Couldn’t undo. Please try again', tone: 'error' });
              },
            );
        },
      },
    });
  }

  /** Logs what happened in one tap, optionally clearing the step it finishes (shown at once). Undo puts both back. */
  function record(update: UpdateInput, message: string, clearStep = false) {
    const step = { next_action: application.next_action, next_action_at: application.next_action_at };
    const clearing = clearStep && !!step.next_action;
    const revert = clearing ? optimistic(slug, { next_action: null, next_action_at: null }) : () => {};
    let undone = false;
    const saving = postUpdate(slug, update).then(async ({ application_event: event }) => {
      if (clearing) await patchApplication(slug, { next_action: null, next_action_at: null });
      if (!undone) refresh();
      return event;
    });
    saving.catch((e) => {
      if (undone) return;
      revert();
      fail(e);
    });
    showToast({
      message,
      action: {
        label: 'Undo',
        onPress: () => {
          undone = true;
          revert();
          saving.then((event) => undo(event.slug, () => (clearing ? patchApplication(slug, step) : null))(), () => {});
        },
      },
    });
  }

  function finishStep(action: StepAction) {
    const step = application.next_action?.trim() ?? '';
    if (action === 'follow_up') record({ type: 'follow_up_sent' }, 'Follow-up logged', true);
    else if (action === 'submit') record({ type: 'assessment_completed' }, 'Assessment submitted', true);
    else record({ type: 'next_action_done', action: step }, 'Done', true);
  }

  async function remindOn(at: Date) {
    try {
      await patchApplication(slug, { next_action: `Check in with ${application.company_name}`, next_action_at: at.toISOString() });
      refresh();
      showToast({
        message: `We’ll remind you ${formatShortDay(at)}`,
        action: { label: 'Undo', onPress: () => patchApplication(slug, { next_action: null, next_action_at: null }).then(refresh, fail) },
      });
    } catch (e) {
      fail(e);
    }
  }

  async function keepWaiting(until: Date) {
    try {
      const { application_event: event } = await postUpdate(slug, { type: 'snoozed' });
      refresh();
      showToast({ message: `Okay. We’ll check in again on ${formatShortDay(until)}`, action: { label: 'Undo', onPress: undo(event.slug) } });
    } catch (e) {
      fail(e);
    }
  }

  /** "I'm ready": creates the prep if needed and marks it ready, with Undo. */
  function markReady(eventSlug: string) {
    setReadyFor(eventSlug);
    const prepPath = `/api/v1/interviews/${encodeURIComponent(eventSlug)}/prep`;
    const setReady = (prepSlug: string, ready: boolean) => api(`/api/v1/preps/${encodeURIComponent(prepSlug)}`, { method: 'PATCH', body: { prep: { ready } } });
    const saving = (knownPrepSlug ? Promise.resolve(knownPrepSlug) : api<PrepPayload>(prepPath, { method: 'POST' }).then((d) => d.prep?.slug ?? null)).then(
      (prepSlug) => (prepSlug ? setReady(prepSlug, true).then(() => prepSlug) : null),
    );
    saving.then(refresh, () => {
      setReadyFor(null);
      showToast({ message: 'Couldn’t mark your prep ready. Please try again', tone: 'error' });
    });
    showToast({
      message: 'Marked ready. Good luck!',
      action: {
        label: 'Undo',
        onPress: () => {
          setReadyFor(null);
          saving.then((prepSlug) => (prepSlug ? setReady(prepSlug, false) : null)).then(refresh, () => {});
        },
      },
    });
  }

  async function answerDebrief(card: NextCard | null, answer: DetailDebrief) {
    if (!card || card.kind !== 'after') return;
    setDebrief({ card, answer });
    try {
      await postUpdate(slug, { type: 'interview_completed', notes: DETAIL_DEBRIEF.find((o) => o.key === answer)?.note ?? null });
      refresh();
    } catch (e) {
      setDebrief(null);
      fail(e);
    }
  }

  return { moveStage, record, finishStep, remindOn, keepWaiting, markReady, readyFor, answerDebrief, debrief };
}
