import { useQuery } from '@tanstack/react-query';

import { api, tokenStore } from '@/api/client';
import type { DraftIntent, DraftKind, DraftOptions, DraftProblem, DraftUsage, MessageDraft, StartedKind } from './kinds';
import { draftLog } from './kinds';

const API_URL = (import.meta.env.VITE_API_URL ?? '').replace(/\/+$/, '');
const app = (slug: string) => `/api/v1/job-applications/${encodeURIComponent(slug)}`;

export const useDraftOptions = (slug: string) =>
  useQuery({ queryKey: ['applications', slug, 'messages'], queryFn: () => api<DraftOptions>(`${app(slug)}/messages`) });

export type StartedMessage = { kind: StartedKind; intent?: DraftIntent; note?: string };

/**
 * POST …/draft: the saved draft while the details haven't changed, else a new
 * one (`regenerate`: always new). Without `message`, the due reminder's.
 * Fetched here rather than with api(): a refusal's `code` and `limit` say
 * what to show, and the shared client keeps only the message.
 */
export async function fetchDraft(slug: string, { regenerate = false, message }: { regenerate?: boolean; message?: StartedMessage }) {
  const token = tokenStore.get();
  const controller = new AbortController();
  // Writing takes a few seconds; the server allows the writer about 40.
  const timeout = setTimeout(() => controller.abort(), 45_000);
  let res: Response;
  try {
    res = await fetch(`${API_URL}${app(slug)}/draft`, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        'X-Time-Zone': Intl.DateTimeFormat().resolvedOptions().timeZone,
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: JSON.stringify({
        ...(regenerate && { regenerate: '1' }),
        ...(message && { kind: message.kind, ...(message.intent && { intent: message.intent }), ...(message.note && { note: message.note }) }),
      }),
    });
  } catch {
    throw new DraftError('offline', null, null);
  } finally {
    clearTimeout(timeout);
  }
  const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  if (!res.ok || !data?.draft) {
    const code = data?.code;
    const problem: DraftProblem =
      code === 'pro_required' || code === 'free_draft_limit' || code === 'nothing_to_send' || code === 'draft_limit' ? code : 'unavailable';
    throw new DraftError(problem, typeof data?.limit === 'number' ? data.limit : null, usageIn(data?.daily));
  }
  return { draft: data.draft as MessageDraft, usage: usageIn(data.usage), daily: usageIn(data.daily) };
}

const usageIn = (value: unknown) =>
  value && typeof value === 'object' && typeof (value as DraftUsage).limit === 'number' ? (value as DraftUsage) : null;

/** A draft that couldn't be made: why, the free limit when that's why, and today's calls when known. */
export class DraftError extends Error {
  readonly problem: DraftProblem;
  readonly limit: number | null;
  readonly daily: DraftUsage | null;

  constructor(problem: DraftProblem, limit: number | null, daily: DraftUsage | null) {
    super(problem);
    this.problem = problem;
    this.limit = limit;
    this.daily = daily;
  }
}

/** Ticks a reminder off as done (Today lists it with `title`, and counts it when `counted`). */
export const dismissNudge = (id: string, details?: { title: string; counted: boolean }) =>
  api('/api/v1/nudge-dismissals', { method: 'POST', body: { nudge_dismissal: { nudge_key: id, kind: 'done', ...details } } });

export const snoozeNudge = (id: string, until: Date) =>
  api('/api/v1/nudge-dismissals', {
    method: 'POST',
    body: { nudge_dismissal: { nudge_key: id, kind: 'snoozed', snoozed_until: until.toISOString() } },
  });

export const undismissNudge = (id: string) => api(`/api/v1/nudge-dismissals/${encodeURIComponent(id)}`, { method: 'DELETE' });

/** Logs an update; resolves with the logged event's slug (for Undo). */
export const logUpdate = (slug: string, update: Record<string, unknown>) =>
  api<{ application_event: { slug: string } }>(`${app(slug)}/updates`, { method: 'POST', body: { update } }).then(
    (d) => d.application_event.slug,
  );

/** Removes a logged update (a stage change goes back with it). */
export const undoUpdate = (slug: string, eventSlug: string) =>
  api(`${app(slug)}/updates/${encodeURIComponent(eventSlug)}`, { method: 'DELETE' });

/** Mark sent from the Draft page: ticks off its reminder, when there is one, and logs the update. */
export async function markDraftSent(slug: string, kind: DraftKind, done?: { nudge: string; title: string; counted: boolean }) {
  if (done) await dismissNudge(done.nudge, { title: done.title, counted: done.counted });
  return logUpdate(slug, draftLog(kind));
}
