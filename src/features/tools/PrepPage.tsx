import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router';

import { ApiError } from '@/api/client';
import { LoadError, Skeleton } from '@/components/bits';
import { ChevronIcon, CloseIcon, TodayIcon } from '@/components/icons';
import { useTitle } from '@/components/useTitle';
import { useAuth } from '@/auth/auth';
import { createPrep, logUpdate, undoUpdate, updatePrep, usePrep } from './api';
import { daysBetween, ivDate, ivTime } from './lib/interviews';
import {
  applyPrepChange,
  notePlaceholder,
  PREP_ITEM_MAX,
  PREP_NOTE_MAX,
  PREP_NOTES,
  prepDaySummary,
  prepFormat,
  prepHero,
  prepMarkedReady,
  prepPhase,
  prepProgress,
  type PrepModel,
  type PrepPhase,
} from './lib/prep';
import type { InterviewFormat, Prep, PrepChange, PrepItem, PrepNoteKey, PrepPayload } from './types';
import { ActionPill, Footnote, Notice, SectionHeader, TickRow, ToolHead, ToolHero, useToast } from './ui';
import styles from './tools.module.css';
import own from './Prep.module.css';

type SaveState = 'idle' | 'saving' | 'saved' | 'failed';
const UNDO_MS = 4000;
/** A ticked item stays in place this long (the toast's Undo time), then joins Done. */
const LINGER_MS = 7000;
const focusTick = (id: string) => requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-tick-id="${CSS.escape(id)}"]`)?.focus());
const AUTOSAVE_MS = 800;
const JOB_POST_ITEM = 'post';
const LINK_HINTS: Record<NonNullable<PrepItem['link']>, string> = {
  questions: 'Ticks itself when you add questions',
  stories: 'Ticks itself when you add stories',
  bring: 'Ticks itself when you note what to bring',
};
const FORMAT_PICKS: [InterviewFormat, string][] = [
  ['video', 'Video'],
  ['phone', 'Phone'],
  ['onsite', 'Onsite'],
  ['other', 'Other'],
];
const inJoinWindow = (at: Date, now: Date) => now.getTime() >= at.getTime() - 30 * 60_000 && now.getTime() < at.getTime() + 90 * 60_000;
const safeWebUrl = (url: string | null | undefined) => (url && /^https?:\/\//i.test(url) ? url : null);

/**
 * Interview prep for one interview (`:slug`, its interview event), from Interviews and the
 * application. Opening it creates the prep. Every change shows at once (applied here as the API
 * does) and is saved in the background, one at a time; notes save themselves as you type.
 */
export function PrepPage() {
  const { slug = '' } = useParams();
  const query = usePrep(slug);
  const client = useQueryClient();
  const [created, setCreated] = useState<PrepPayload | null>(null);
  const [createError, setCreateError] = useState<unknown>(null);
  const loaded = query.data;

  // First open: the prep is made for this interview.
  const needsCreate = !!loaded && !loaded.prep && !loaded.read_only;
  useEffect(() => {
    if (!needsCreate || created) return;
    let cancelled = false;
    createPrep(slug)
      .then((payload) => {
        if (cancelled) return;
        setCreated(payload);
        client.invalidateQueries({ queryKey: ['tools', 'interviews'] });
      })
      .catch((e) => !cancelled && setCreateError(e));
    return () => {
      cancelled = true;
    };
  }, [needsCreate, created, slug, client]);

  const payload = needsCreate ? created : loaded;
  const company = payload?.interview.company_name ?? loaded?.interview.company_name ?? '';
  useTitle(company ? `${company} prep` : 'Interview prep');
  const head = (
    <ToolHead
      title={company ? `${company} prep` : 'Interview prep'}
      back={{ to: '/tools/interviews', label: 'Interviews' }}
      action={
        payload && (
          <Link to={`/applications/${payload.interview.job_application_slug}`} className="btn btn-secondary" aria-label={`Open the ${company} application`}>
            Application
          </Link>
        )
      }
    />
  );

  if (!payload) {
    const error = query.error ?? createError;
    return (
      <div className={`page ${styles.page}`}>
        {head}
        {error ? (
          <div role="alert">
            <ToolHero
              scene="interviews"
              dim
              headline="Couldn’t load your prep"
              line={error instanceof ApiError && error.status !== 0 ? error.message : 'Check your connection and try again.'}>
              <button type="button" className={styles.heroButton} onClick={() => (query.error ? query.refetch() : setCreateError(null))}>
                Try again
              </button>
            </ToolHero>
          </div>
        ) : query.isError ? (
          <LoadError error={query.error} onRetry={() => query.refetch()} />
        ) : (
          <div aria-busy="true" aria-label="Loading your prep" className={own.loading}>
            <Skeleton height={200} />
            <Skeleton height={56} />
            <Skeleton height={56} />
            <Skeleton height={56} />
          </div>
        )}
      </div>
    );
  }

  return <PrepContent key={payload.interview.event_slug} head={head} initial={payload} onReload={() => query.refetch()} />;
}

/** The prep with this page's unsaved changes on top, and `change` to make one. */
function usePrepState(initial: PrepPayload) {
  const toast = useToast();
  const client = useQueryClient();
  const [prep, setPrep] = useState<Prep | null>(initial.prep);
  const prepRef = useRef(prep);
  useEffect(() => {
    prepRef.current = prep;
  });
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [failedNote, setFailedNote] = useState<PrepNoteKey | null>(null);
  const queue = useRef<PrepChange[]>([]);
  const sending = useRef(false);
  const options = useMemo(
    () => ({ round: initial.interview.round, interviewFormat: initial.interview.format, earlier: initial.earlier, reusable: initial.reusable_prep }),
    [initial],
  );

  // The next save starts through this ref: send can't name itself inside its own useCallback.
  const sendNext = useRef(() => {});
  const send = useCallback(async () => {
    const slug = prepRef.current?.slug;
    if (sending.current || !slug) return;
    const next = queue.current[0];
    if (!next) return;
    sending.current = true;
    setSaveState('saving');
    try {
      const saved = await updatePrep(slug, next);
      queue.current.shift();
      // Items added here get the API's ids (matched by text) once nothing else is waiting.
      if (!queue.current.length && saved.prep) {
        const serverOwn = saved.prep.items.filter((item) => item.key === null);
        setPrep((current) => {
          if (!current) return current;
          const used = new Set(current.items.map((item) => item.id));
          return {
            ...current,
            updated_at: saved.prep!.updated_at,
            items: current.items.map((item) => {
              if (!item.id.startsWith('local')) return item;
              const match = serverOwn.find((s) => s.text === item.text && !used.has(s.id));
              if (!match) return item;
              used.add(match.id);
              return { ...item, id: match.id };
            }),
          };
        });
      }
      setFailedNote(null);
      setSaveState(queue.current.length ? 'saving' : 'saved');
      client.invalidateQueries({ queryKey: ['tools', 'interviews'] });
      sending.current = false;
      if (queue.current.length) sendNext.current();
    } catch (e) {
      sending.current = false;
      const refused = e instanceof ApiError && e.status >= 400 && e.status < 500 && e.status !== 408 && e.status !== 429;
      if (refused) {
        queue.current.shift();
        setSaveState('idle');
        toast({ message: e.message, tone: 'error' });
      } else {
        setSaveState('failed');
        setFailedNote(next.notes ? ((Object.keys(next.notes)[0] as PrepNoteKey) ?? null) : null);
      }
    }
  }, [client, toast]);
  useEffect(() => {
    sendNext.current = () => void send();
  }, [send]);

  const change = useCallback(
    (next: PrepChange) => {
      const before = prepRef.current;
      if (!before) return;
      const after = applyPrepChange(before, next, options);
      // A note that ticks its item: the tick is saved with it.
      const ticked: Record<string, boolean> = {};
      for (const item of after.items) {
        const was = before.items.find((b) => b.id === item.id);
        if (was && was.done !== item.done && !item.id.startsWith('local') && !(next.items_done && item.id in next.items_done)) ticked[item.id] = item.done;
      }
      const sent: PrepChange = Object.keys(ticked).length ? { ...next, items_done: { ...next.items_done, ...ticked } } : next;
      prepRef.current = after;
      setPrep(after);
      // Consecutive note edits merge into one save (never into the one being sent).
      const last = queue.current[queue.current.length - 1];
      const notesOnly = (c: PrepChange) => Object.keys(c).length === 1 && !!c.notes;
      if (last && notesOnly(last) && notesOnly(sent) && (queue.current.length > 1 || !sending.current)) {
        queue.current[queue.current.length - 1] = { notes: { ...last.notes, ...sent.notes } };
      } else queue.current.push(sent);
      void send();
    },
    [options, send],
  );

  const retry = useCallback(() => {
    setSaveState('idle');
    void send();
  }, [send]);

  return { prep, saveState, failedNote, change, retry };
}

function PrepContent({ head, initial, onReload }: { head: ReactNode; initial: PrepPayload; onReload: () => void }) {
  const toast = useToast();
  const { user } = useAuth();
  const now = useMemo(() => new Date(), []);
  const { prep, saveState, failedNote, change, retry } = usePrepState(initial);
  const { interview, earlier } = initial;
  const locked = initial.locked || user?.subscription.features?.interview_prep_notes === false;
  const model: PrepModel = {
    now,
    interview: {
      company: interview.company_name,
      role: interview.job_title,
      at: new Date(interview.at),
      format: interview.format,
      dateOnly: interview.date_only,
      status: interview.status,
      round: interview.round,
    },
    prep,
    locked,
  };
  const phase = prepPhase(model.interview, now);
  const readOnly = initial.read_only || phase === 'passed' || phase === 'cancelled';
  const progress = prepProgress(prep);
  const format = prepFormat(model.interview, prep);

  // Removed items stay hidden for a few seconds (Undo) before the removal is saved.
  const [removing, setRemoving] = useState<string[]>([]);
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  useEffect(() => {
    const pending = timers.current;
    return () => Object.values(pending).forEach(clearTimeout);
  }, []);
  const items = (prep?.items ?? []).filter((item) => !removing.includes(item.id));
  // One-off actions take one tap.
  const sent = useRef(new Set<string>());
  const once = (key: string, run: () => void) => {
    if (sent.current.has(key)) return;
    sent.current.add(key);
    run();
  };

  function tick(id: string, done: boolean) {
    if (!prep) return;
    change({ items_done: { [id]: done } });
    if (!done) return;
    const after = applyPrepChange(prep, { items_done: { [id]: true } }, { round: interview.round, interviewFormat: interview.format });
    const nowReady = !progress.ready && prepProgress(after).ready;
    const text = prep.items.find((item) => item.id === id)?.text ?? '';
    const named = text.length > 40 ? `${text.slice(0, 38).trimEnd()}…` : text;
    const allDone = after.items.every((item) => item.done);
    toast({
      message: allDone ? 'All ticked · You’re ready' : nowReady ? `Ticked “${named}” · You’re ready` : `Ticked “${named}”`,
      action: {
        label: 'Undo',
        onClick: () => {
          change({ items_done: { [id]: false } });
          focusTick(id);
        },
      },
    });
  }

  function remove(item: PrepItem) {
    setRemoving((ids) => [...ids, item.id]);
    timers.current[item.id] = setTimeout(() => {
      delete timers.current[item.id];
      change({ remove_item: item.id });
      setRemoving((ids) => ids.filter((id) => id !== item.id));
    }, UNDO_MS);
    toast({
      message: 'Removed',
      action: {
        label: 'Undo',
        onClick: () => {
          clearTimeout(timers.current[item.id]);
          delete timers.current[item.id];
          setRemoving((ids) => ids.filter((id) => id !== item.id));
        },
      },
    });
  }

  const markReady = (ready: boolean) => {
    if (progress.ready !== ready) change({ ready });
  };
  const canUndo = !!prep && prepMarkedReady(prep) && progress.done < progress.total;

  const checklist = prep && (
    <Checklist
      items={items}
      readOnly={readOnly}
      canEdit={!locked}
      onTick={tick}
      onRemove={remove}
      onAdd={(text) => change({ add_item: text })}
      onReorder={(ids) => change({ item_order: ids })}
      jobPostTo={initial.application.has_job_post ? `/applications/${interview.job_application_slug}` : undefined}
    />
  );

  const notes = prep && (locked ? <LockedNotes /> : <Notes notes={prep.notes} format={format} readOnly={readOnly} saveState={saveState} failedNote={failedNote} onSave={(key, text) => change({ notes: { [key]: text } })} onRetry={retry} />);

  const hero = prepHero(model);
  return (
    <div className={`page ${styles.page}`}>
      {head}
      <ToolHero scene="interviews" focus="65% 55%" stack label={hero.label} headline={hero.headline} line={hero.line}>
        <p className={`${own.heroStatus} ${hero.statusTone === 'mint' ? own.heroMint : ''}`}>{hero.status.endsWith('Ready') ? hero.status.replace(/Ready$/, '✓ Ready') : hero.status}</p>
      </ToolHero>

      <Banners payload={initial} prep={prep} phase={phase} failed={saveState === 'failed'} onRetry={retry} />

      {phase === 'started' ? (
        <div className={styles.cols}>
          <StartedNotes model={model} />
        </div>
      ) : (
        // After the interview there's little on each side: one readable column.
        <div className={phase === 'passed' ? own.single : styles.cols}>
          <div className={styles.col}>
            {(phase === 'today' || (phase === 'before' && format === 'video')) && (
              <DayCard model={model} video={format === 'video'} meetingUrl={safeWebUrl(interview.meeting_url)} appTo={`/applications/${interview.job_application_slug}`} />
            )}
            {phase === 'passed' && <ThankYou payload={initial} onLogged={onReload} />}
            {!readOnly && !interview.format && prep && !prep.format && (
              <section className="section">
                <SectionHeader title="What kind of interview?" />
                <div className={own.pills} role="group" aria-label="What kind of interview?">
                  {FORMAT_PICKS.map(([value, label]) => (
                    <ActionPill
                      key={value}
                      onClick={() =>
                        once('format', () => {
                          change({ format: value });
                          toast({ message: `List tailored for ${label.toLowerCase()}` });
                        })
                      }>
                      {label}
                    </ActionPill>
                  ))}
                </div>
              </section>
            )}
            {!readOnly && !locked && initial.reusable_prep && prep && !prep.copied_from_slug && (
              <div className={own.reuseCard}>
                <div className="row-main">
                  <span className="row-title">Use your earlier prep</span>
                  <span className="row-sub">
                    From the cancelled interview on {ivDate(new Date(initial.reusable_prep.at))}: {initial.reusable_prep.progress.done} of{' '}
                    {initial.reusable_prep.progress.total} done, with your notes.
                  </span>
                </div>
                <ActionPill
                  label="Use your earlier prep"
                  onClick={() =>
                    once('reuse', () => {
                      change({ reuse_from: initial.reusable_prep!.slug });
                      toast({ message: 'Earlier prep added' });
                    })
                  }>
                  Use it
                </ActionPill>
              </div>
            )}
            {checklist}
            {!readOnly && !locked && prep && (
              <ReadyLine ready={progress.ready} canUndo={canUndo} left={progress.total - progress.done} nightBefore={phase === 'before'} onReady={markReady} />
            )}
            {!prep && phase === 'cancelled' && <p className={styles.body}>No prep was started for this interview.</p>}
            {phase === 'passed' && <WhatNext slug={interview.job_application_slug} company={interview.company_name} />}
          </div>
          <div className={styles.col}>
            {notes}
            {!locked && earlier.length > 0 && (
              <EarlierRounds
                payload={{ ...initial, prep }}
                readOnly={readOnly}
                onCopy={(prepSlug, round) =>
                  once('copy', () => {
                    change({ copy_from: prepSlug });
                    toast({ message: `Copied from round ${round}` });
                  })
                }
              />
            )}
            <FromApplication payload={initial} hideJobPost={!readOnly && initial.application.has_job_post && items.some((item) => item.key === JOB_POST_ITEM && !item.done)} />
            {(prep || !readOnly) && (
              <Footnote>
                {readOnly
                  ? 'Prep stays with this interview on the application.'
                  : 'Prep is saved as you type, with this interview. If it’s rescheduled, your prep moves with it.'}
              </Footnote>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------- Banners and the day ---------- */

function Banners({ payload, prep, phase, failed, onRetry }: { payload: PrepPayload; prep: Prep | null; phase: PrepPhase; failed: boolean; onRetry: () => void }) {
  const at = new Date(payload.interview.at);
  const movedFrom = prep?.moved_from_at ?? null;
  const seenKey = movedFrom && prep ? `nudj:prep-moved:${prep.slug}:${movedFrom}` : null;
  const [movedSeen, setMovedSeen] = useState(() => {
    try {
      return !!seenKey && !!localStorage.getItem(seenKey);
    } catch {
      return false;
    }
  });
  const when = payload.interview.date_only ? ivDate(at) : `${ivDate(at)}, ${ivTime(at)}`;
  const ok = (
    <button
      type="button"
      className="btn-link"
      onClick={() => {
        setMovedSeen(true);
        try {
          if (seenKey) localStorage.setItem(seenKey, '1');
        } catch {
          // Shown again next time.
        }
      }}>
      OK
    </button>
  );
  return (
    <>
      {failed && (
        <Notice
          tone="error"
          action={
            <button type="button" className="btn-link" style={{ color: 'inherit' }} onClick={onRetry}>
              Try again
            </button>
          }>
          Couldn’t save your last change. It’s kept on this page and we’ll keep trying.
        </Notice>
      )}
      {movedFrom && !movedSeen && phase !== 'cancelled' && (
        <Notice action={ok}>{`Moved from ${ivDate(new Date(movedFrom))} to ${when}. Your prep moved with it.`}</Notice>
      )}
      {phase === 'cancelled' && <Notice>This interview was cancelled. Your prep is kept: if it’s rescheduled, it moves to the new time.</Notice>}
    </>
  );
}

/**
 * How you join, as information (not a button): on the day, and before any video interview. With a
 * call link, Join from 30 minutes before; a video call with no link says where to add it.
 */
function DayCard({ model, video, meetingUrl, appTo }: { model: PrepModel; video: boolean; meetingUrl: string | null; appTo: string }) {
  const day = prepDaySummary(model);
  const { at } = model.interview;
  const canJoin = !!meetingUrl && inJoinWindow(at, model.now);
  const opensAt = new Date(at.getTime() - 30 * 60_000);
  const sub = meetingUrl ? (canJoin ? 'Link saved · you can join now' : `Link saved · join from ${ivTime(opensAt)}`) : video ? 'No link saved yet · add it from your invite' : null;
  return (
    <div className={own.dayCard}>
      <span className={own.dayIcon} aria-hidden="true">
        <TodayIcon size={18} />
      </span>
      <div className="row-main">
        <span className="row-title">{video ? 'Video call' : day.how}</span>
        {sub && <span className="row-sub">{sub}</span>}
      </div>
      {canJoin && meetingUrl ? (
        <a href={meetingUrl} target="_blank" rel="noreferrer" className={styles.pill} aria-label="Join the video call">
          Join call
        </a>
      ) : (
        video &&
        !meetingUrl && (
          <Link to={appTo} className={styles.pill}>
            Add the link
          </Link>
        )
      )}
    </div>
  );
}

/** While the interview is on: only your questions and stories, large. */
function StartedNotes({ model }: { model: PrepModel }) {
  const day = prepDaySummary(model);
  return (
    <>
      <section className="section">
        <SectionHeader title="Your questions" />
        {day.questions.length ? day.questions.map((line, i) => <p key={i} className={own.question}>{line}</p>) : <p className={styles.body}>No questions written.</p>}
      </section>
      <section className="section">
        <SectionHeader title="Stories" />
        {day.stories.length ? day.stories.map((line, i) => <p key={i} className={own.story}>{line}</p>) : <p className={styles.body}>No stories written.</p>}
      </section>
    </>
  );
}

/** After the interview: log the thank-you note (Undo takes it back). Once logged, it says so in place. */
function ThankYou({ payload, onLogged }: { payload: PrepPayload; onLogged: () => void }) {
  const toast = useToast();
  const [sent, setSent] = useState(payload.interview.thank_you_sent);
  const [loggedHere, setLoggedHere] = useState(false);
  const logging = useRef(false);
  const { company_name: company, job_application_slug: slug } = payload.interview;
  const ago = daysBetween(new Date(payload.interview.at), new Date());
  const when = ago <= 0 ? 'Best sent today' : `Interviewed ${ago === 1 ? 'yesterday' : `${ago} days ago`} · still worth sending today`;
  if (sent && !loggedHere) return null;

  async function log() {
    if (logging.current) return;
    logging.current = true;
    setSent(true);
    setLoggedHere(true);
    try {
      const event = await logUpdate(slug, { type: 'thank_you_sent' });
      toast({
        message: `Thank-you to ${company} logged`,
        action: {
          label: 'Undo',
          onClick: () => {
            setSent(false);
            setLoggedHere(false);
            logging.current = false;
            undoUpdate(slug, event.slug)
              .then(onLogged)
              .catch(() => toast({ message: 'Couldn’t undo. Please try again.', tone: 'error' }));
          },
        },
      });
      onLogged();
    } catch (e) {
      logging.current = false;
      setSent(false);
      setLoggedHere(false);
      toast({ message: e instanceof ApiError ? e.message : 'Something went wrong. Please try again.', tone: 'error' });
    }
  }
  return (
    <section className="section">
      <SectionHeader title="After the interview" />
      {sent ? (
        <div className={own.readyLine} aria-live="polite">
          <span className={own.readyTick} aria-hidden="true">
            ✓
          </span>
          <span style={{ flex: 1 }}>Thank-you to {company} logged</span>
        </div>
      ) : (
        <div className="card">
          <TickRow title={`Send a thank-you note to ${company}`} meta={when} onTick={log} />
        </div>
      )}
    </section>
  );
}

/** After a passed interview: where its news goes next. */
function WhatNext({ slug, company }: { slug: string; company: string }) {
  return (
    <section className="section">
      <SectionHeader title="What’s next" />
      <div className={`card ${styles.cardPad}`}>
        <span className="row-title">Heard back from {company}?</span>
        <span className={styles.body}>Log a next round, an offer or a no on the application, and Nudj keeps your follow-ups in step.</span>
        <Link to={`/applications/${slug}/update`} className="btn btn-primary" style={{ alignSelf: 'flex-start' }}>
          Log what happened
        </Link>
      </div>
    </section>
  );
}

/* ---------- Checklist ---------- */

function Checklist({
  items,
  readOnly,
  canEdit,
  onTick,
  onRemove,
  onAdd,
  onReorder,
  jobPostTo,
}: {
  items: PrepItem[];
  readOnly: boolean;
  canEdit: boolean;
  onTick: (id: string, done: boolean) => void;
  onRemove: (item: PrepItem) => void;
  onAdd: (text: string) => void;
  onReorder: (ids: string[]) => void;
  jobPostTo?: string;
}) {
  const [editing, setEditing] = useState(false);
  const [showDone, setShowDone] = useState(false);
  // The item just ticked: it stays in its place, struck through, while Undo is offered.
  const [lingering, setLingering] = useState<{ id: string; leaving: boolean } | null>(null);
  const lingerTimers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => () => lingerTimers.current.forEach(clearTimeout), []);
  const isLingering = (item: PrepItem) => item.done && lingering?.id === item.id;
  const todo = items.filter((item) => !item.done);
  const done = items.filter((item) => item.done && !isLingering(item));
  // Counted at once, though a just-ticked item stays in its place for its Undo.
  const doneCount = items.filter((item) => item.done).length;
  const shown = items.filter((item) => !item.done || isLingering(item));
  const unsaved = items.some((item) => item.id.startsWith('local'));
  const canEditList = !readOnly && todo.length >= 1 && !unsaved;
  const isEditing = editing && canEditList;

  /** Ticks `id`, keeps it in place for a while, and moves focus to the next box still to tick. */
  function tick(id: string) {
    const boxes = [...(list.current?.querySelectorAll<HTMLElement>('[data-tick-id][aria-checked="false"]:not(:disabled)') ?? [])];
    const at = boxes.findIndex((box) => box.dataset.tickId === id);
    const next = boxes.slice(at + 1).concat(boxes.slice(0, Math.max(0, at)))[0] ?? list.current?.querySelector<HTMLElement>('[data-add-item]');
    next?.focus();
    lingerTimers.current.forEach(clearTimeout);
    setLingering({ id, leaving: false });
    lingerTimers.current = [
      setTimeout(() => setLingering((l) => (l?.id === id ? { id, leaving: true } : l)), LINGER_MS - 150),
      setTimeout(() => setLingering((l) => (l?.id === id ? null : l)), LINGER_MS),
    ];
    onTick(id, true);
  }

  /** Unticks `id` (from Done, or the struck-through row): it's back on the list, with focus on it. */
  function untick(id: string) {
    if (lingering?.id === id) setLingering(null);
    onTick(id, false);
    focusTick(id);
  }

  function move(id: string, delta: -1 | 1) {
    // Within the to-do items; done items keep their place.
    const todoIds = todo.map((item) => item.id);
    const at = todoIds.indexOf(id);
    const to = at + delta;
    if (at < 0 || to < 0 || to >= todoIds.length) return;
    const swap = todoIds[to];
    const ids = items.map((item) => item.id);
    const a = ids.indexOf(id);
    const b = ids.indexOf(swap);
    [ids[a], ids[b]] = [ids[b], ids[a]];
    onReorder(ids);
  }

  return (
    <section className="section">
      <SectionHeader
        title="Checklist"
        right={
          <span className={own.headRight}>
            <span>{todo.length ? `${todo.length} left` : 'All done'}</span>
            {canEditList && (
              <button type="button" className={`btn-link ${own.editLink}`} onClick={() => setEditing(!isEditing)} aria-label={isEditing ? undefined : 'Edit the list'}>
                {isEditing ? 'Finish editing' : 'Edit'}
              </button>
            )}
          </span>
        }
      />
      {isEditing && <p className={styles.footnote}>{canEdit ? 'Use the arrows to reorder, or remove an item.' : 'Use the arrows to reorder.'}</p>}
      <div className="card" ref={list}>
        {isEditing
          ? todo.map((item, index) => (
              <div key={item.id} className={own.editRow}>
                <span className={own.editText}>{item.text}</span>
                <button type="button" className={own.iconButton} disabled={index === 0} onClick={() => move(item.id, -1)} aria-label={`Move up: ${item.text}`}>
                  ↑
                </button>
                <button type="button" className={own.iconButton} disabled={index === todo.length - 1} onClick={() => move(item.id, 1)} aria-label={`Move down: ${item.text}`}>
                  ↓
                </button>
                {canEdit && (
                  <button type="button" className={`${own.iconButton} ${own.remove}`} onClick={() => onRemove(item)} aria-label={`Remove ${item.text}`}>
                    <CloseIcon size={16} />
                  </button>
                )}
              </div>
            ))
          : shown.map((item) => (
              <div key={item.id}>
                <TickRow
                  square
                  id={item.id}
                  checked={item.done}
                  leaving={item.done && lingering?.leaving}
                  title={item.text}
                  meta={item.done ? undefined : item.link ? LINK_HINTS[item.link] : item.id.startsWith('local') ? 'Saving…' : undefined}
                  disabled={readOnly || item.id.startsWith('local')}
                  onTick={() => (item.done ? untick(item.id) : tick(item.id))}
                />
                {!item.done && item.key === JOB_POST_ITEM && jobPostTo && (
                  <Link to={jobPostTo} className={own.postLink}>
                    Open the saved job post
                  </Link>
                )}
              </div>
            ))}
        {shown.length === 0 && !isEditing && <p className={own.allDone}>Everything’s ticked off.</p>}
        {!isEditing && !readOnly && canEdit && <AddItem items={items} onAdd={onAdd} />}
      </div>
      {!isEditing && doneCount > 0 && (
        <div>
          <button type="button" className={own.doneToggle} aria-expanded={showDone} onClick={() => setShowDone(!showDone)}>
            Done · {doneCount} <ChevronIcon size={16} style={{ transform: showDone ? 'rotate(-90deg)' : 'rotate(90deg)' }} aria-hidden="true" />
          </button>
          {showDone && (
            <div className={own.doneList}>
              {done.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="checkbox"
                  aria-checked="true"
                  className={own.doneRow}
                  disabled={readOnly}
                  title={readOnly ? undefined : 'Untick'}
                  onClick={() => untick(item.id)}>
                  <span className={own.doneBox} aria-hidden="true">
                    ✓
                  </span>
                  <span className={own.doneText}>{item.text}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

/** Words that say what an item is about, for the near-duplicate hint. */
const keyWords = (text: string) =>
  new Set(
    text
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .split(/\s+/)
      .filter((word) => word.length > 3),
  );

/** An item already on the list that says much the same (half its words or more), or null. */
function similarItem(text: string, items: PrepItem[]): PrepItem | null {
  const words = keyWords(text);
  if (words.size < 2) return null;
  return (
    items.find((item) => {
      const other = keyWords(item.text);
      const shared = [...words].filter((word) => other.has(word)).length;
      return shared >= 2 && shared / Math.min(words.size, other.size) >= 0.5;
    }) ?? null
  );
}

/** "+ Add an item": an inline field; Enter adds and keeps it open for the next. */
function AddItem({ items, onAdd }: { items: PrepItem[]; onAdd: (text: string) => void }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  if (!open) {
    return (
      <button type="button" className={own.add} data-add-item onClick={() => setOpen(true)}>
        <span aria-hidden="true">+</span> Add an item
      </button>
    );
  }
  const similar = text.trim() ? similarItem(text, items) : null;
  return (
    <form
      className={own.addForm}
      onSubmit={(e) => {
        e.preventDefault();
        const added = text.trim();
        if (added) onAdd(added);
        setText('');
      }}>
      <label htmlFor="prep-new-item" className={own.addLabel}>
        New item
      </label>
      <div className={own.addRow}>
        <input
          id="prep-new-item"
          autoFocus
          className="input"
          value={text}
          maxLength={PREP_ITEM_MAX}
          placeholder="Something to do before the interview"
          aria-describedby={similar ? 'prep-new-item-hint' : undefined}
          onChange={(e) => setText(e.target.value)}
          onBlur={() => !text.trim() && setOpen(false)}
          onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}
        />
        <button type="submit" className={`btn ${text.trim() ? 'btn-primary' : 'btn-secondary'}`} disabled={!text.trim()}>
          Add
        </button>
        <button type="button" className="btn btn-secondary" onMouseDown={(e) => e.preventDefault()} onClick={() => { setText(''); setOpen(false); }}>
          Cancel
        </button>
      </div>
      {similar && (
        <p id="prep-new-item-hint" className={own.hint}>
          Already on your list{similar.done ? ' (done)' : ''}: “{similar.text}”
        </p>
      )}
    </form>
  );
}

/** "I'm ready" under the checklist; once ready, a mint line in its place, with Undo when it was a tap. */
function ReadyLine({
  ready,
  canUndo,
  left,
  nightBefore,
  onReady,
}: {
  ready: boolean;
  canUndo: boolean;
  left: number;
  nightBefore: boolean;
  onReady: (ready: boolean) => void;
}) {
  // Becoming ready here (a tick or the button): bring the line into view, it can sit under the fold.
  const line = useRef<HTMLDivElement>(null);
  const was = useRef(ready);
  useEffect(() => {
    if (ready && !was.current) {
      const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      line.current?.scrollIntoView({ block: 'nearest', behavior: reduce ? 'auto' : 'smooth' });
    }
    was.current = ready;
  }, [ready]);
  if (!ready)
    return (
      <button type="button" className={`btn btn-secondary ${own.readyButton}`} onClick={() => onReady(true)}>
        <span aria-hidden="true">✓</span> I’m ready
      </button>
    );
  return (
    <div className={own.readyLine} aria-live="polite" ref={line}>
      <span className={own.readyTick} aria-hidden="true">
        ✓
      </span>
      <span style={{ flex: 1 }}>
        You’re ready.{left > 0 ? ` ${left} ${left === 1 ? 'item' : 'items'} left unticked.` : ''}
        {nightBefore ? ' Look over your questions the night before.' : ''}
      </span>
      {canUndo && (
        <button type="button" className="btn-link" onClick={() => onReady(false)} aria-label="Undo, not ready yet">
          Undo
        </button>
      )}
    </div>
  );
}

/* ---------- Notes ---------- */

function Notes({
  notes,
  format,
  readOnly,
  saveState,
  failedNote,
  onSave,
  onRetry,
}: {
  notes: Record<PrepNoteKey, string>;
  format: InterviewFormat;
  readOnly: boolean;
  saveState: SaveState;
  failedNote: PrepNoteKey | null;
  onSave: (key: PrepNoteKey, text: string) => void;
  onRetry: () => void;
}) {
  const [last, setLast] = useState<PrepNoteKey | null>(null);
  // When notes last saved on this visit: stays under them, so there's a trace after "Saved" fades.
  // Only a note edit sets it; ticking the checklist or pressing I'm ready saves too, but isn't a note.
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const notePending = useRef(false);
  useEffect(() => {
    if (saveState === 'saved' && notePending.current) {
      notePending.current = false;
      setSavedAt(new Date());
    }
  }, [saveState]);
  return (
    <section className="section">
      <SectionHeader title="Your notes" right={savedAt && saveState !== 'failed' ? `Saved ${ivTime(savedAt)}` : undefined} />
      {PREP_NOTES.map((note) => (
        <NoteCard
          key={note.key}
          id={`prep-${note.key}`}
          title={note.title}
          placeholder={notePlaceholder(note.key, format)}
          value={notes[note.key]}
          readOnly={readOnly}
          status={failedNote === note.key ? 'failed' : last === note.key ? saveState : 'idle'}
          onSave={(text) => {
            setLast(note.key);
            notePending.current = true;
            onSave(note.key, text);
          }}
          onRetry={onRetry}
        />
      ))}
    </section>
  );
}

/** A note that grows as you type and saves itself: 800ms after the last keystroke and on leaving it. */
function NoteCard({
  id,
  title,
  placeholder,
  value,
  readOnly,
  status,
  onSave,
  onRetry,
}: {
  id: string;
  title: string;
  placeholder: string;
  value: string;
  readOnly: boolean;
  status: SaveState;
  onSave: (text: string) => void;
  onRetry: () => void;
}) {
  const [text, setText] = useState(value);
  const [focused, setFocused] = useState(false);
  const shown = focused ? text : value;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saved = useRef(value);
  const area = useRef<HTMLTextAreaElement>(null);
  // "Saving…" shows for at least 400ms, so a quick save is still seen.
  const [holdSaving, setHoldSaving] = useState(false);
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (status !== 'saving') return;
    // Follows the save status from the parent; there's no event here to do it in.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setHoldSaving(true);
    if (holdTimer.current) clearTimeout(holdTimer.current);
    holdTimer.current = setTimeout(() => setHoldSaving(false), 400);
  }, [status]);
  const shownStatus = status === 'saved' && holdSaving ? 'saving' : status;
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
      if (holdTimer.current) clearTimeout(holdTimer.current);
    },
    [],
  );
  // Grows with what's written.
  useEffect(() => {
    const el = area.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [shown, focused]);

  function save(next: string) {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (next === saved.current) return;
    saved.current = next;
    onSave(next);
  }

  if (readOnly) {
    return (
      <div className={own.note}>
        <span className={own.noteTitle}>{title}</span>
        <p className={value.trim() ? own.readText : own.empty}>{value.trim() || 'Nothing written'}</p>
      </div>
    );
  }
  return (
    <div className={`${own.note} ${focused ? own.noteFocused : ''}`}>
      <div className={own.noteHead}>
        <label htmlFor={id} className={own.noteTitle}>
          {title}
        </label>
        {shownStatus === 'saving' && <span className={own.status}>Saving…</span>}
        {shownStatus === 'saved' && <span className={`${own.status} ${own.fade}`}>Saved</span>}
        {shownStatus === 'failed' && (
          <button type="button" className={own.failed} onClick={onRetry}>
            Couldn’t save · Retry
          </button>
        )}
      </div>
      <textarea
        id={id}
        ref={area}
        rows={1}
        className={own.textarea}
        value={shown}
        maxLength={PREP_NOTE_MAX}
        placeholder={placeholder}
        onFocus={() => {
          setText(value);
          saved.current = value;
          setFocused(true);
        }}
        onChange={(e) => {
          const next = e.target.value;
          setText(next);
          if (timer.current) clearTimeout(timer.current);
          timer.current = setTimeout(() => save(next), AUTOSAVE_MS);
        }}
        onBlur={() => {
          save(text);
          setFocused(false);
        }}
      />
    </div>
  );
}

const LOCKED_NOTES_CHIPS = ['Questions to ask', 'Stories to tell', 'What to bring', 'Earlier rounds'];

/** Free users when notes are Pro: what's included, and a way to Pro. */
function LockedNotes() {
  return (
    <section className="section">
      <SectionHeader title="Your notes" />
      <div className={own.locked}>
        <span className={own.proTile}>PRO</span>
        <span className="row-title">Notes are part of Nudj Pro</span>
        <p className={styles.body}>Write down the questions you want to ask, the stories you want to tell and what to bring, next to your checklist.</p>
        <span className={own.chips}>
          {LOCKED_NOTES_CHIPS.map((chip) => (
            <span key={chip} className={own.chip}>
              {chip}
            </span>
          ))}
        </span>
        <Link to="/upgrade" className="btn btn-primary" style={{ alignSelf: 'flex-start' }}>
          Try Nudj Pro
        </Link>
      </div>
    </section>
  );
}

/* ---------- Earlier rounds and the application ---------- */

function EarlierRounds({ payload, readOnly, onCopy }: { payload: PrepPayload; readOnly: boolean; onCopy: (prepSlug: string, round: number) => void }) {
  const copyable = payload.earlier.filter((earlier) => earlier.copyable && earlier.prep_slug);
  const offer = !readOnly && !payload.prep?.copied_from_slug ? copyable[copyable.length - 1] : undefined;
  const rounds = payload.earlier.filter((earlier) => earlier.progress?.started);
  if (rounds.length === 0 && !offer) return null;
  return (
    <section className="section">
      <SectionHeader title="Earlier rounds" />
      {rounds.length > 0 && (
        <div className="card">
          {rounds.map((earlier) => {
            const at = new Date(earlier.at);
            const progress = earlier.progress!;
            const label = progress.ready ? 'Ready' : `${progress.done} of ${progress.total}`;
            const meta = [ivDate(at), earlier.format ? earlier.format.charAt(0).toUpperCase() + earlier.format.slice(1) : null].filter(Boolean).join(' · ');
            return (
              <Link key={earlier.event_slug} to={`/interviews/${earlier.event_slug}/prep`} className="row" style={{ minHeight: 56 }}>
                <span className="row-main">
                  <span className="row-title">Round {earlier.round} prep</span>
                  <span className="row-sub">{meta}</span>
                </span>
                <span className={`${own.statusPill} ${progress.ready ? own.statusReady : ''}`}>{label}</span>
              </Link>
            );
          })}
        </div>
      )}
      {offer?.prep_slug && (
        <div className={own.pills}>
          <ActionPill onClick={() => onCopy(offer.prep_slug!, offer.round)}>Reuse round {offer.round}’s questions and stories</ActionPill>
        </div>
      )}
    </section>
  );
}

function FromApplication({ payload, hideJobPost = false }: { payload: PrepPayload; hideJobPost?: boolean }) {
  const { application } = payload;
  const rows = [
    payload.interview.notes?.trim() && { label: 'About this interview', value: payload.interview.notes.trim() },
    application.notes?.trim() && { label: 'Your notes', value: application.notes.trim() },
  ].filter((row): row is { label: string; value: string } => !!row);
  // The checklist's job-post chip already links it.
  const jobUrl = hideJobPost ? null : application.job_url;
  if (!rows.length && !jobUrl) return null;
  return (
    <section className="section">
      <SectionHeader title="From the application" />
      {rows.map((row) => (
        <div key={row.label} className={own.fromRow}>
          <span className={own.fromLabel}>{row.label}</span>
          <p className={styles.body}>{row.value}</p>
        </div>
      ))}
      {jobUrl && (
        <a href={jobUrl.startsWith('http') ? jobUrl : `https://${jobUrl}`} target="_blank" rel="noreferrer" className={own.jobPost}>
          ↗ Job post
        </a>
      )}
    </section>
  );
}
