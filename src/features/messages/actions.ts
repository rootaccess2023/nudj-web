import { useQueryClient } from '@tanstack/react-query';
import { useSyncExternalStore } from 'react';

import { ApiError, MESSAGES } from '@/api/client';
import { useApplications, useFollowUps } from '@/api/queries';
import { dismissNudge, logUpdate, snoozeNudge, undismissNudge, undoUpdate } from './api';
import { copyKey, useDraftCopies } from './copies';
import { doneDetails, FU_TYPES, fuToast, offerReplyBy, type FollowUpNudge, type FollowUpsData, type SnoozedFollowUp } from './followups';
import { showToast } from './toast';

/**
 * Messages' actions, all optimistic, as in the app (features/followups/actions.ts):
 * Mark sent, Snooze, Not this one and Wake now change the page at once. Mark
 * sent is saved once its Undo toast has gone; the others at once. Undo after
 * saving goes through the API. The changes live for the session (not per page), so they
 * still show after leaving Messages and coming back.
 */
type Change =
  | { kind: 'sent'; nudge: FollowUpNudge; at: string }
  | { kind: 'snoozed'; nudge: FollowUpNudge; until: string }
  | { kind: 'dismissed'; nudge: FollowUpNudge }
  | { kind: 'woken'; nudge: SnoozedFollowUp };

/** Mark sent is saved a little after its Undo toast (7s) would have gone; Undo after that goes through the API. */
const COMMIT_AFTER_MS = 8000;
/** A second press this soon after a Mark sent is the same press (the next card has slid under the pointer or focus). */
const REPEAT_GUARD_MS = 600;
let lastMarked = 0;

let changes: ReadonlyMap<string, Change> = new Map();
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};
function put(change: Change) {
  changes = new Map(changes).set(change.nudge.id, change);
  listeners.forEach((l) => l());
}
function drop(id: string) {
  if (!changes.has(id)) return;
  const next = new Map(changes);
  next.delete(id);
  changes = next;
  listeners.forEach((l) => l());
}
/** A reminder dealt with elsewhere (marked sent on the Draft page): the server's state stands. */
export const forgetChange = (id: string) => drop(id);

const pending = new Map<string, ReturnType<typeof setTimeout>>();

/** The data with this session's changes made, whether or not the server shows them yet. */
export function withChanges(data: FollowUpsData, all: ReadonlyMap<string, Change>): FollowUpsData {
  if (!all.size) return data;
  const list = [...all.values()];
  const leaving = new Set(list.filter((c) => c.kind !== 'woken').map((c) => c.nudge.id));
  const has = (rows: { id: string }[], id: string) => rows.some((r) => r.id === id);
  return {
    ...data,
    nudges: [
      ...data.nudges.filter((n) => !leaving.has(n.id)),
      ...list.flatMap((c) => {
        if (c.kind !== 'woken' || has(data.nudges, c.nudge.id)) return [];
        const { snoozed_until: _until, ...n } = c.nudge;
        return [n];
      }),
    ],
    snoozed: [
      ...data.snoozed.filter((n) => !all.has(n.id) || all.get(n.id)!.kind === 'snoozed'),
      ...list.flatMap((c) => (c.kind === 'snoozed' && !has(data.snoozed, c.nudge.id) ? [{ ...c.nudge, snoozed_until: c.until }] : [])),
    ],
    done_this_week: [
      ...list.flatMap((c) => (c.kind === 'sent' && !has(data.done_this_week, c.nudge.id) ? [{ ...c.nudge, done_at: c.at }] : [])),
      ...data.done_this_week,
    ],
  };
}

/** How many reminders are left to send, counted as the Messages page shows them (for the nav badge). */
export function useToSendCount() {
  const data = useFollowUps().data as unknown as FollowUpsData | undefined;
  const current = useSyncExternalStore(subscribe, () => changes);
  return data ? withChanges(data, current).nudges.length : 0;
}

/** Offers with a reply-by date that aren't answered yet (written or not): the ones the Messages hero lists as "to answer". */
export function useOffersDueCount() {
  const apps = useApplications().data ?? [];
  const copies = useDraftCopies();
  const now = new Date();
  return apps.filter((a) => {
    if (a.archived_at || !offerReplyBy(a, now)) return false;
    const copy = copies[copyKey(a.slug, 'offer_reply')];
    return !copy || (!copy.sentAt && !copy.dismissedAt);
  }).length;
}

export function useFollowUpActions() {
  const client = useQueryClient();
  const current = useSyncExternalStore(subscribe, () => changes);
  const refresh = () => void client.invalidateQueries();

  async function run(id: string, request: () => Promise<unknown>) {
    try {
      await request();
      refresh();
    } catch (error) {
      drop(id);
      showToast({ message: error instanceof ApiError ? error.message : MESSAGES.generic, tone: 'error' });
    }
  }

  function undoable(message: string, onUndo: () => void) {
    showToast({ message, action: { label: 'Undo', onPress: onUndo } });
  }

  /** Returns false when the press was ignored (already marked, or a repeat of the last press). `onUndo`: after Undo, e.g. to place focus. */
  function markSent(nudge: FollowUpNudge, onUndo?: () => void) {
    const now = new Date();
    if (now.getTime() - lastMarked < REPEAT_GUARD_MS || changes.get(nudge.id)?.kind === 'sent') return false;
    lastMarked = now.getTime();
    put({ kind: 'sent', nudge, at: now.toISOString() });
    let saved: Promise<string | null> | null = null;
    pending.set(
      nudge.id,
      setTimeout(() => {
        pending.delete(nudge.id);
        saved = (async () => {
          try {
            await dismissNudge(nudge.id, doneDetails(nudge, now));
            const eventSlug = await logUpdate(nudge.job_application_slug, { type: FU_TYPES[nudge.type].log });
            refresh();
            return eventSlug;
          } catch (error) {
            drop(nudge.id);
            showToast({ message: error instanceof ApiError ? error.message : MESSAGES.generic, tone: 'error' });
            return null;
          }
        })();
      }, COMMIT_AFTER_MS),
    );
    undoable(fuToast.sent(nudge), () => {
      drop(nudge.id);
      onUndo?.();
      if (pending.has(nudge.id)) {
        clearTimeout(pending.get(nudge.id));
        pending.delete(nudge.id);
        return;
      }
      // Already saved (the toast was held open): take it back on the server too.
      void saved?.then((eventSlug) =>
        eventSlug
          ? Promise.all([undismissNudge(nudge.id), undoUpdate(nudge.job_application_slug, eventSlug)]).then(refresh, () =>
              showToast({ message: 'Couldn’t undo that. Please try again.', tone: 'error' }),
            )
          : undefined,
      );
    });
    return true;
  }

  function undoWith(id: string, request: Promise<void>) {
    drop(id);
    void request.then(() =>
      undismissNudge(id).then(refresh, () => showToast({ message: 'Couldn’t undo that. Please try again.', tone: 'error' })),
    );
  }

  /** `onUndo`: after Undo, e.g. to place focus. */
  function snooze(nudge: FollowUpNudge, until: Date, onUndo?: () => void) {
    put({ kind: 'snoozed', nudge, until: until.toISOString() });
    const request = run(nudge.id, () => snoozeNudge(nudge.id, until));
    undoable(fuToast.snoozed(until, new Date()), () => {
      undoWith(nudge.id, request);
      onUndo?.();
    });
  }

  function notThis(nudge: FollowUpNudge, onUndo?: () => void) {
    put({ kind: 'dismissed', nudge });
    const request = run(nudge.id, () => dismissNudge(nudge.id));
    undoable(fuToast.notThis(nudge), () => {
      undoWith(nudge.id, request);
      onUndo?.();
    });
  }

  function wake(nudge: SnoozedFollowUp) {
    put({ kind: 'woken', nudge });
    void run(nudge.id, () => undismissNudge(nudge.id));
    showToast({ message: fuToast.wake(nudge) });
  }

  return { changes: current, markSent, snooze, notThis, wake };
}
