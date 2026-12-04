import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';

import type { DoneToday } from '@/types/dashboard';
import { createUpdate, dismissNudge, snoozeNudge, undismissNudge, type DoneDetails } from './api';
import { localDayKey } from './dates';
import { startOfTomorrow } from './plan';
import { showToast } from './toast';
import type { TodayNudge } from './today';

/** The clock, read again every minute (the focus card counts down to an interview). */
export function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

/**
 * Ticking off Today's nudges, and dismissing or snoozing suggestions (nudj-expo
 * use-nudge-actions). A tick hides the nudge at once and saves a dismissal; the
 * toast offers Undo for a few seconds, and only then is it logged on the
 * application's timeline. A failed request brings the nudge back.
 */
export function useNudgeActions() {
  const client = useQueryClient();
  const [hidden, setHidden] = useState<ReadonlySet<string>>(() => new Set());
  const [error, setError] = useState<string | null>(null);
  // The tick waiting for its Undo, as it was when ticked: a refetch that drops the nudge can't take its row away.
  const [pendingNudge, setPendingNudge] = useState<TodayNudge | null>(null);
  const pending = useRef<{ nudge: TodayNudge; request: Promise<boolean>; onUndo?: () => void } | null>(null);

  const reload = useCallback(() => client.invalidateQueries(), [client]);
  const hide = useCallback((id: string) => setHidden((current) => new Set(current).add(id)), []);
  const show = useCallback(
    (id: string) =>
      setHidden((current) => {
        const next = new Set(current);
        next.delete(id);
        return next;
      }),
    [],
  );

  /** Resolves to whether `request` was saved; on failure shows the nudge again with `message`. */
  const save = useCallback(
    (nudge: TodayNudge, message: string, request: Promise<unknown>) =>
      request.then(
        () => true,
        () => {
          show(nudge.id);
          setError(message);
          return false;
        },
      ),
    [show],
  );

  /** Deletes the dismissal once it's saved (so the delete can't overtake it). */
  const undo = useCallback(
    (nudge: TodayNudge, request: Promise<boolean>) => {
      show(nudge.id);
      request.then((saved) => {
        if (!saved) return;
        undismissNudge(nudge.id)
          .then(reload)
          .catch(() => {
            hide(nudge.id);
            setError(`Couldn't undo "${nudge.title}". Please try again.`);
          });
      });
    },
    [show, hide, reload],
  );

  /** Logs the pending tick now. */
  const flush = useCallback(() => {
    const current = pending.current;
    if (!current) return;
    pending.current = null;
    setPendingNudge(null);
    const { nudge, request } = current;
    request.then((saved) => {
      if (!saved) return;
      createUpdate(nudge.applicationSlug, nudge.log.update)
        .catch(() => {
          // Not logged, so not done: bring it back.
          setError(`Couldn't log "${nudge.title}". Please try again.`);
          return undismissNudge(nudge.id).then(() => show(nudge.id));
        })
        .catch(() => {})
        .finally(reload);
    });
  }, [show, reload]);

  const undoLog = useCallback(() => {
    const current = pending.current;
    if (!current) return;
    pending.current = null;
    setPendingNudge(null);
    undo(current.nudge, current.request);
    current.onUndo?.();
  }, [undo]);

  /** Ticks a nudge off. `keepVisible` leaves it on screen (the prep card showing "Ready"). */
  const complete = useCallback(
    (nudge: TodayNudge, details: DoneDetails, options: { message?: string; keepVisible?: boolean; onUndo?: () => void } = {}) => {
      flush();
      setError(null);
      if (!options.keepVisible) hide(nudge.id);
      const request = save(nudge, `Couldn't log "${nudge.title}". Please try again.`, dismissNudge(nudge.id, details));
      const entry: NonNullable<typeof pending.current> = { nudge, request, onUndo: options.onUndo };
      pending.current = entry;
      setPendingNudge(nudge);
      request.then((saved) => {
        if (saved || pending.current !== entry) return;
        pending.current = null;
        setPendingNudge(null);
      });
      // Logged once the toast has gone (it waits while hovered or focused), unless it went by Undo.
      showToast(options.message ?? nudge.log.label, { label: 'Undo', onClick: undoLog }, (reason) => {
        if (reason !== 'action' && pending.current === entry) flush();
      });
    },
    [flush, hide, save, undoLog],
  );

  /** Undoes `nudge`'s tick while it can still be undone. Returns whether it could. */
  const undoComplete = useCallback(
    (nudge: TodayNudge) => {
      if (pending.current?.nudge.id !== nudge.id) return false;
      undoLog();
      return true;
    },
    [undoLog],
  );

  /** Hides a suggestion without logging anything; Undo brings it back. */
  const dismiss = useCallback(
    (nudge: TodayNudge) => {
      flush();
      setError(null);
      hide(nudge.id);
      const request = save(nudge, `Couldn't dismiss "${nudge.title}". Please try again.`, dismissNudge(nudge.id));
      showToast('Suggestion dismissed', { label: 'Undo', onClick: () => undo(nudge, request) });
    },
    [flush, hide, save, undo],
  );

  /** "Remind me tomorrow" (or until `until`, with its own toast). */
  const snooze = useCallback(
    (nudge: TodayNudge, { until, message }: { until?: Date; message?: string } = {}) => {
      flush();
      setError(null);
      hide(nudge.id);
      const request = save(
        nudge,
        until ? `Couldn't snooze "${nudge.title}". Please try again.` : `Couldn't move "${nudge.title}" to tomorrow. Please try again.`,
        snoozeNudge(nudge.id, until ?? startOfTomorrow(new Date())),
      );
      showToast(message ?? 'Moved to tomorrow', { label: 'Undo', onClick: () => undo(nudge, request) });
    },
    [flush, hide, save, undo],
  );

  // Leaving Today logs anything still waiting for Undo.
  useEffect(() => flush, [flush]);

  return { hidden, error, pendingNudge, pendingId: pendingNudge?.id ?? null, complete, undoComplete, dismiss, snooze };
}

/** A nudge ticked off today. `nudge` is known only for ticks made here, which can be undone. */
export type DoneEntry = { key: string; title: string; counted: boolean; nudge?: TodayNudge };

/** What was ticked off today: the server's done_today plus ticks made here since Today loaded. */
export function useDoneToday(serverDone: DoneToday[] | undefined, openIds: ReadonlySet<string>, now: Date) {
  const day = localDayKey(now);
  const [local, setLocal] = useState<{ day: string; entries: DoneEntry[] }>({ day, entries: [] });
  const add = useCallback(
    (entry: DoneEntry) =>
      setLocal((current) => ({ day, entries: [...(current.day === day ? current.entries : []).filter((e) => e.key !== entry.key), entry] })),
    [day],
  );
  const remove = useCallback((key: string) => setLocal((current) => ({ ...current, entries: current.entries.filter((e) => e.key !== key) })), []);

  const recent = local.day === day ? local.entries : [];
  const recentKeys = new Set(recent.map((entry) => entry.key));
  const fromServer: DoneEntry[] = (serverDone ?? []).map((done) => ({ key: done.nudge_key, title: done.title, counted: done.counted }));
  const entries = [...fromServer.filter((entry) => !recentKeys.has(entry.key)), ...recent].filter((entry) => !openIds.has(entry.key));
  return { entries, add, remove };
}
