import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';

import { ApiError } from '@/api/client';
import { CompanyMark, Skeleton, StagePill } from '@/components/bits';
import { Dialog } from '@/components/Dialog';
import { focusFirstInvalid } from '@/components/forms';
import { useTitle } from '@/components/useTitle';
import { formatShortDay } from './lib/dates';
import { dismissIssue, logUpdate, mergeApplications, undoDismissIssue, undoMerge, undoUpdate, updateApplication, useIsPro, useTidyUp } from './api';
import {
  appliedLine,
  differences,
  keepAndMerge,
  keepReason,
  mergedAwayOf,
  missingTitle,
  REVIEW_START,
  reviewQueue,
  reviewStep,
  reviewTotal,
  shortDate,
  splitByPlan,
  stageSentence,
  stageWord,
  touchesMerged,
  type ReviewState,
  type ReviewStep,
} from './lib/tidy';
import type { DuplicateIssue, MissingField, MissingIssue, OutcomeIssue, StageIssue, TidyApp, TidyIssue } from './types';
import { ToolHead, ToolHero, useToast } from './ui';
import styles from './tools.module.css';
import own from './Tidy.module.css';

const SAVE_ERROR = 'That didn’t save. Try again.';
const MERGE_MS = 380;
const BACK = { to: '/tools/tidy-up', label: 'Tidy up' };
const WIDTH = { maxWidth: 784 };

/** What the review did, for the finished card: a line and the application it was about. */
type Fix = { id: string; slug: string; text: string };
/** A card's way out: done (with what it did), and Undo from its toast after it's gone. */
type CardProps = { onDone: (text: string) => void; onUndone: () => void };

/**
 * Tidy up's review: one card per issue, "1 of 4" and Skip in the head. The queue is fixed when
 * the review starts: every issue the plan allows, or one group (`?group=`). A merge passes over
 * the queued issues about the copy it archived (Undo brings them back). Ends on the finished card,
 * with the response rate from `?before=` (when this tidying started) to now.
 */
export function TidyReviewPage() {
  useTitle('Tidy up');
  const [params] = useSearchParams();
  const group = params.get('group') ?? undefined;
  const issue = params.get('issue') ?? undefined;
  const beforeParam = params.get('before');
  const { data, isPending, isFetching, refetch } = useTidyUp();
  const isPro = useIsPro();
  const [taken, setTaken] = useState<{ queue: TidyIssue[]; isPro: boolean } | null>(null);
  const [before, setBefore] = useState<number | null>(null);
  const [state, setState] = useState<ReviewState>(REVIEW_START);
  const [fixes, setFixes] = useState<Fix[]>([]);

  // Taken once, from the first data seen; taken again if the plan arrives late (the signed-in
  // user refreshing) before anything was done.
  if (data && (taken === null || (taken.isPro !== isPro && state === REVIEW_START))) {
    setTaken({ queue: reviewQueue(data, isPro, { group, issue }), isPro });
    if (taken === null) setBefore(beforeParam && Number.isFinite(Number(beforeParam)) ? Number(beforeParam) : data.stats.response_rate.now);
  }
  const queue = taken?.queue ?? null;

  // By issue id, so a late call (a toast's Undo, an animation ending) lands on the right card.
  const step = (next: ReviewStep) => setState((prev) => (queue ? reviewStep(queue, prev, next) : prev));
  const mergedAway = mergedAwayOf(state);

  if (!queue) {
    return (
      <div className={`page ${styles.page}`} style={WIDTH}>
        <ToolHead title="Tidy up" back={BACK} />
        {isPending ? (
          <Skeleton height={320} />
        ) : (
          <div role="alert">
            <ToolHero scene="tidy" focus="80% 45%" dim label="Tidy up" headline="Couldn’t check your list" line="Check your connection and try again. Nothing on your list has changed.">
              <button type="button" className={styles.heroButton} onClick={() => refetch()} disabled={isFetching}>
                {isFetching ? 'Checking…' : 'Try again'}
              </button>
            </ToolHero>
          </div>
        )}
      </div>
    );
  }

  const current = queue[state.index];
  if (!current) return <ReviewFinished handled={state.handled} mergedAway={mergedAway} before={before} fixes={fixes} />;
  const id = current.id;
  const total = reviewTotal(queue, state.index, mergedAway);
  const slugOf = (issue: TidyIssue) => (issue.type === 'duplicate' ? issue.keep : issue.app.slug);
  const record = (text: string) => setFixes((list) => [...list.filter((fix) => fix.id !== id), { id, slug: slugOf(current), text }]);
  const card: CardProps = {
    onDone: (text) => {
      record(text);
      step({ type: 'done', id });
    },
    onUndone: () => {
      setFixes((list) => list.filter((fix) => fix.id !== id));
      step({ type: 'undone', id });
    },
  };

  return (
    <div className={`page ${styles.page}`} style={WIDTH}>
      <ToolHead
        title={`Tidy up · ${state.index + 1} of ${total}`}
        back={BACK}
        action={
          <button type="button" className="btn btn-secondary" aria-label="Skip this one" onClick={() => step({ type: 'skip', id })}>
            Skip
          </button>
        }
      />
      <div className={own.progress} role="progressbar" aria-label="Review progress" aria-valuemin={0} aria-valuemax={total} aria-valuenow={state.index + 1}>
        {/* Filled to the card you're on, so "1 of 4" and the bar agree. */}
        <span style={{ width: `${((state.index + 1) / total) * 100}%` }} />
      </div>
      {current.type === 'duplicate' ? (
        <DuplicateCard
          key={id}
          issue={current}
          isPro={isPro}
          {...card}
          onMerged={(slug) => {
            record('Merged the duplicate copies');
            step({ type: 'merged', id, slug });
          }}
        />
      ) : current.type === 'stage' ? (
        <StageCard key={id} issue={current} {...card} />
      ) : current.type === 'outcome' ? (
        <OutcomeCard key={id} issue={current} {...card} />
      ) : (
        <MissingCard key={id} issue={current} {...card} />
      )}
    </div>
  );
}

/** A toast whose Undo runs `undo`, reloads, and brings the card back. */
function useUndoToast(onUndone: () => void) {
  const toast = useToast();
  const client = useQueryClient();
  return (message: string, undo: () => Promise<unknown>) =>
    toast({
      message,
      action: {
        label: 'Undo',
        onClick: () =>
          undo()
            .then(() => {
              client.invalidateQueries();
              onUndone();
            })
            .catch(() => toast({ message: 'Couldn’t undo. Try again.', tone: 'error' })),
      },
    });
}

/* ---------- Cards ---------- */

/** Runs `action`, reporting a failure in a toast. Resolves true on success. */
function useRun() {
  const toast = useToast();
  const client = useQueryClient();
  const [busy, setBusy] = useState<string | null>(null);
  const run = async (key: string, action: () => Promise<unknown>, error = SAVE_ERROR) => {
    if (busy) return false;
    setBusy(key);
    try {
      await action();
      client.invalidateQueries();
      return true;
    } catch (e) {
      // The server's reason when it refused (e.g. "Archived applications can't be merged."), else ours.
      toast({ message: e instanceof ApiError && e.status === 422 && e.message ? e.message : error, tone: 'error' });
      return false;
    } finally {
      setBusy(null);
    }
  };
  return { busy, run };
}

function Card({ eyebrow, title, children }: { eyebrow: string; title: ReactNode; children: ReactNode }) {
  return (
    <article className={own.card}>
      <p className={own.eyebrow}>{eyebrow}</p>
      <h2 className={own.title}>{title}</h2>
      {children}
    </article>
  );
}

/** An application in Tidy up: letter tile, company · title, the stage pill and "Applied 12 Oct". */
function TidyAppRow({ app }: { app: TidyApp }) {
  return (
    <div className={own.appRow}>
      <CompanyMark name={app.company_name} />
      <div className="row-main">
        <span className={own.appTitle}>
          {app.company_name} · {app.job_title}
        </span>
        <span className={own.appMeta}>
          <StagePill stage={app.stage} />
          {!!app.applied_at && <span className="muted">{appliedLine(app)}</span>}
        </span>
      </div>
    </div>
  );
}

function Btn({ label, onClick, busy, disabled, secondary }: { label: string; onClick: () => void; busy?: boolean; disabled?: boolean; secondary?: boolean }) {
  return (
    <button type="button" className={`btn ${secondary ? 'btn-secondary' : 'btn-primary'}`} onClick={onClick} disabled={disabled || busy} aria-busy={busy || undefined}>
      {busy ? '…' : label}
    </button>
  );
}

function DuplicateCard({
  issue,
  isPro,
  onDone,
  onMerged,
  onUndone,
}: CardProps & {
  issue: DuplicateIssue;
  isPro: boolean;
  onMerged: (slug: string) => void;
}) {
  const { busy, run } = useRun();
  const toast = useToast();
  const undoable = useUndoToast(onUndone);
  const client = useQueryClient();
  const [merging, setMerging] = useState(false);
  const [keepSlug, setKeepSlug] = useState<string | null>(null);
  // Merged and on its way out (or waiting on Undo): the buttons rest and the second row slides away.
  const [merged, setMerged] = useState(false);
  const pending = useRef<{ gone: string; movedOn: boolean; undoing: boolean; timer?: ReturnType<typeof setTimeout> } | null>(null);
  const { keep, merge } = keepAndMerge(issue, keepSlug ?? issue.keep);

  async function onMerge(chosen: string) {
    const { keep: kept, merge: other } = keepAndMerge(issue, chosen);
    let mergeId = '';
    const ok = await run('merge', async () => {
      mergeId = await mergeApplications(kept.slug, other.slug);
    }, 'Couldn’t merge. Try again.');
    if (!ok) return;
    setKeepSlug(chosen);
    setMerged(true);
    const p: NonNullable<typeof pending.current> = { gone: other.slug, movedOn: false, undoing: false };
    pending.current = p;
    p.timer = setTimeout(() => {
      if (p.undoing || p.movedOn) return;
      p.movedOn = true;
      onMerged(p.gone);
    }, MERGE_MS + 120);
    toast({ message: 'Merged', action: { label: 'Undo', onClick: () => undo(p, mergeId) } });
  }

  /** Undo from the toast: stops the card if it hasn't moved on yet; after it has, brings it back by id. */
  function undo(p: NonNullable<typeof pending.current>, mergeId: string) {
    const onScreen = !p.movedOn;
    if (onScreen) {
      p.undoing = true;
      clearTimeout(p.timer);
    }
    undoMerge(mergeId)
      .then(() => {
        toast({ message: 'Merge undone' });
        client.invalidateQueries();
        if (onScreen) {
          setKeepSlug(null);
          setMerged(false);
        }
        onUndone();
      })
      .catch(() => {
        toast({ message: 'Couldn’t undo. Try again.', tone: 'error' });
        p.undoing = false;
        if (onScreen && !p.movedOn) {
          p.movedOn = true;
          onMerged(p.gone);
        }
      });
  }

  const diff = differences(issue.apps[0], issue.apps[1]);
  return (
    <Card eyebrow={issue.match === 'link' ? 'SAME JOB LINK' : 'POSSIBLE DUPLICATE'} title="Looks like the same job, added twice.">
      <div className={own.pair}>
        <TidyAppRow app={keep} />
        <div className={`${own.second} ${merged ? own.gone : ''}`}>
          <TidyAppRow app={merge} />
        </div>
      </div>
      <div className={own.diff}>
        <p className={own.diffLabel}>WHAT’S DIFFERENT</p>
        <p className={own.diffText}>{diff}</p>
      </div>
      <div className={own.actions}>
        <Btn label="Merge" onClick={() => setMerging(true)} busy={busy === 'merge'} disabled={!!busy || merged} />
        <Btn
          label="Not a duplicate"
          secondary
          busy={busy === 'dismiss'}
          disabled={!!busy || merged}
          onClick={async () => {
            if (await run('dismiss', () => dismissIssue(issue.id))) {
              undoable('Kept both', () => undoDismissIssue(issue.id));
              onDone('Kept both copies: not a duplicate');
            }
          }}
        />
      </div>
      {merging && (
        <MergeDialog
          apps={issue.apps}
          events={issue.apps[0].events_count + issue.apps[1].events_count}
          suggested={issue.keep}
          reason={keepReason(issue)}
          freeSlot={!isPro}
          onMerge={(chosen) => {
            setMerging(false);
            onMerge(chosen);
          }}
          onClose={() => setMerging(false)}
        />
      )}
    </Card>
  );
}

/** Merge into one: choose the copy to keep (the suggested one is marked). */
function MergeDialog({
  apps,
  events,
  suggested,
  reason,
  freeSlot,
  onMerge,
  onClose,
}: {
  apps: [TidyApp, TidyApp];
  /** Timeline events across both copies (the merged timeline keeps them all). */
  events: number;
  suggested: string;
  reason: string;
  freeSlot: boolean;
  onMerge: (keep: string) => void;
  onClose: () => void;
}) {
  const [keep, setKeep] = useState(suggested);
  return (
    <Dialog
      title="Merge into one"
      onClose={onClose}
      footer={
        <button type="button" className="btn btn-primary" style={{ width: '100%' }} onClick={() => onMerge(keep)}>
          Merge
        </button>
      }>
      <div className={own.mergeBody}>
        <p className={styles.body}>Choose the one to keep.</p>
        <div role="radiogroup" aria-label="The one to keep" className={own.choices}>
          {apps.map((app) => {
            const selected = app.slug === keep;
            return (
              <label key={app.slug} className={`${own.choice} ${selected ? own.choiceOn : ''}`}>
                <input type="radio" name="keep" checked={selected} onChange={() => setKeep(app.slug)} />
                <span className={own.choiceText}>
                  {app.job_title} · {appliedLine(app)}
                  {app.source && <span className="muted"> · {app.source}</span>}
                </span>
                {app.slug === suggested && <span className={own.choiceMark}>{reason}</span>}
              </label>
            );
          })}
        </div>
        <p className={styles.body}>
          {events === 1 ? 'Keeps its timeline event' : events === 2 ? 'Keeps both timeline events' : `Keeps all ${events} timeline events`}. The other copy is archived.
        </p>
        {freeSlot && <p className={styles.footnote}>Frees 1 slot on the free plan.</p>}
      </div>
    </Dialog>
  );
}

function StageCard({ issue, onDone, onUndone }: CardProps & { issue: StageIssue }) {
  const { busy, run } = useRun();
  const undoable = useUndoToast(onUndone);
  const to = stageWord(issue.suggested);
  return (
    <Card eyebrow="STAGE DOESN’T MATCH" title={stageSentence(issue)}>
      <TidyAppRow app={issue.app} />
      <div className={own.actions}>
        <Btn
          label={`Move to ${to}`}
          busy={busy === 'move'}
          disabled={!!busy}
          onClick={async () => {
            let eventSlug = '';
            const moved = await run('move', async () => {
              eventSlug = (await logUpdate(issue.app.slug, { type: 'stage_changed', stage: issue.suggested })).slug;
            });
            if (moved) {
              undoable(`Moved to ${to}`, () => undoUpdate(issue.app.slug, eventSlug));
              onDone(`Moved ${issue.app.company_name} to ${to}`);
            }
          }}
        />
        <Btn
          label="It’s right"
          secondary
          busy={busy === 'dismiss'}
          disabled={!!busy}
          onClick={async () => {
            if (await run('dismiss', () => dismissIssue(issue.id))) {
              undoable('Kept as it is', () => undoDismissIssue(issue.id));
              onDone(`Kept ${issue.app.company_name} at ${stageWord(issue.app.stage)}`);
            }
          }}
        />
      </div>
    </Card>
  );
}

/** How the interview went: four equal choices (none pushed), each logged with Undo. */
function OutcomeCard({ issue, onDone, onUndone }: CardProps & { issue: OutcomeIssue }) {
  const { busy, run } = useRun();
  const undoable = useUndoToast(onUndone);
  const { slug, company_name: company } = issue.app;
  const log = async (key: string, type: 'offer_received' | 'interview_completed' | 'rejected', message: string, done: string) => {
    let eventSlug = '';
    if (await run(key, async () => void (eventSlug = (await logUpdate(slug, { type })).slug))) {
      undoable(message, () => undoUpdate(slug, eventSlug));
      onDone(done);
    }
  };
  return (
    <Card eyebrow="INTERVIEW OUTCOME" title={`How did your interview on ${shortDate(issue.interview_at)} go?`}>
      <TidyAppRow app={issue.app} />
      <div className={own.actions}>
        <Btn label="Offer" secondary busy={busy === 'offer'} disabled={!!busy} onClick={() => log('offer', 'offer_received', 'Offer logged', `Logged an offer from ${company}`)} />
        <Btn
          label="Next round"
          secondary
          busy={busy === 'next'}
          disabled={!!busy}
          onClick={() => log('next', 'interview_completed', 'Logged. Good luck in the next round', `Logged ${company}’s interview as done`)}
        />
        <Btn label="Rejected" secondary busy={busy === 'rejected'} disabled={!!busy} onClick={() => log('rejected', 'rejected', 'Logged as rejected', `Logged a no from ${company}`)} />
        <Btn
          label="No news yet"
          secondary
          busy={busy === 'no_news'}
          disabled={!!busy}
          onClick={async () => {
            if (await run('no_news', () => dismissIssue(issue.id))) {
              undoable('Logged. We’ll check back', () => undoDismissIssue(issue.id));
              onDone(`No news yet from ${company}`);
            }
          }}
        />
      </div>
      <p className={styles.footnote}>Offer, Next round and Rejected update the stage; No news yet keeps it as it is.</p>
    </Card>
  );
}

const URL_PATTERN = /^https?:\/\/[^\s/$.?#].[^\s]*\.[^\s]{2,}/i;
const normalizeUrl = (value: string) => {
  const trimmed = value.trim();
  return !trimmed || /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
};
const validateUrl = (value: string) => (value.trim() && !URL_PATTERN.test(normalizeUrl(value)) ? 'Enter a valid link, e.g. https://company.com/jobs/123.' : undefined);

function MissingCard({ issue, onDone, onUndone }: CardProps & { issue: MissingIssue }) {
  const { busy, run } = useRun();
  const undoable = useUndoToast(onUndone);
  const form = useRef<HTMLFormElement>(null);
  const missing: MissingField[] = issue.missing;
  const [appliedAt, setAppliedAt] = useState('');
  const [link, setLink] = useState('');
  // 'both': neither was filled in, so the message is about the pair (shown above them).
  const [error, setError] = useState<{ field: 'date' | 'link' | 'both'; text: string } | null>(null);
  const needsDate = missing.includes('applied_at');
  const needsLink = missing.includes('job_url');
  const today = new Date();
  const max = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const [y, m, d] = appliedAt.split('-').map(Number);
  const chosen = appliedAt ? `${formatShortDay(new Date(y, m - 1, d))} ${y}` : '';

  async function save() {
    const nothing = !(needsDate && appliedAt) && !(needsLink && link.trim());
    const linkError = needsLink && link.trim() ? validateUrl(link) : undefined;
    const next = nothing
      ? needsDate && needsLink
        ? { field: 'both' as const, text: 'Add the date you applied or the job link (or both) to save.' }
        : { field: needsDate ? ('date' as const) : ('link' as const), text: needsDate ? 'Choose the date you applied.' : 'Paste the job link.' }
      : linkError
        ? { field: 'link' as const, text: linkError }
        : null;
    setError(next);
    if (next) return focusFirstInvalid(form.current);
    const input = {
      ...(needsDate && appliedAt && { applied_at: appliedAt }),
      ...(needsLink && link.trim() && { job_url: normalizeUrl(link) }),
    };
    if (!(await run('save', () => updateApplication(issue.app.slug, input)))) return;
    const left = missing.filter((field) => !(field in input));
    // Undo puts the fields back as they were: empty.
    const cleared = { ...('applied_at' in input && { applied_at: null }), ...('job_url' in input && { job_url: null }) };
    undoable(`${issue.app.company_name} details saved`, () => updateApplication(issue.app.slug, cleared));
    // Saving one of two still moves on; what's left is named in What changed.
    const added = `Added ${[('applied_at' in input) && 'the applied date', ('job_url' in input) && 'the job link'].filter(Boolean).join(' and ')} to ${issue.app.company_name}`;
    onDone(left.length ? `${added} · ${left[0] === 'job_url' ? 'job link' : 'applied date'} still missing` : added);
  }

  const both = error?.field === 'both';
  const dateError = error?.field === 'date' ? error.text : undefined;
  const linkError = error?.field === 'link' ? error.text : undefined;
  return (
    <Card eyebrow="MISSING DETAILS" title={missingTitle(missing)}>
      <TidyAppRow app={issue.app} />
      <form
        ref={form}
        className={own.form}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}>
        {both && (
          <p id="tidy-missing-error" className="field-error" role="alert">
            {error.text}
          </p>
        )}
        {needsDate && (
          <div className="field">
            <label htmlFor="tidy-applied">Applied on</label>
            <input
              id="tidy-applied"
              type="date"
              lang="en-GB"
              className="input"
              value={appliedAt}
              max={max}
              aria-invalid={!!dateError || both || undefined}
              aria-describedby={both ? 'tidy-missing-error' : dateError ? 'tidy-applied-error' : 'tidy-applied-words'}
              onChange={(e) => {
                setAppliedAt(e.target.value);
                setError(null);
              }}
            />
            {dateError ? (
              <p id="tidy-applied-error" className="field-error">
                {dateError}
              </p>
            ) : (
              <p id="tidy-applied-words" className={own.dateWords} aria-live="polite">
                {chosen || 'Shown here in words once you pick it.'}
              </p>
            )}
          </div>
        )}
        {needsLink && (
          <div className="field">
            <label htmlFor="tidy-link">Job link</label>
            <input
              id="tidy-link"
              type="url"
              className="input"
              placeholder="https://"
              value={link}
              autoComplete="off"
              aria-invalid={!!linkError || both || undefined}
              aria-describedby={both ? 'tidy-missing-error' : linkError ? 'tidy-link-error' : undefined}
              onChange={(e) => {
                setLink(e.target.value);
                setError(null);
              }}
            />
            {linkError && (
              <p id="tidy-link-error" className="field-error">
                {linkError}
              </p>
            )}
          </div>
        )}
        <button type="submit" className="btn btn-primary" disabled={!!busy} aria-busy={busy === 'save' || undefined}>
          {busy === 'save' ? '…' : 'Save'}
        </button>
      </form>
    </Card>
  );
}

/* ---------- Finished ---------- */

/** The end of the review: the tidy study, the response rate before and now, Done and Share. */
function ReviewFinished({
  handled,
  mergedAway,
  before,
  fixes,
}: {
  handled: ReadonlySet<string>;
  mergedAway: ReadonlySet<string>;
  before: number | null;
  fixes: Fix[];
}) {
  const { data } = useTidyUp();
  const isPro = useIsPro();
  const navigate = useNavigate();
  const toast = useToast();
  // What's still open, leaving out what this review just handled or merged away (the data may not have reloaded yet).
  const left = data ? splitByPlan(data, isPro).open.filter((issue) => !handled.has(issue.id) && !touchesMerged(issue, mergedAway)).length : 0;
  const now = data?.stats.response_rate.now ?? before;
  const rateLine = before !== null && now !== null && now !== before ? `Response rate ${before}% → ${now}%` : now !== null ? `Response rate ${now}%` : '';
  const share = `My job search list is all tidy. ${rateLine}, tracked with nudj.`;

  async function onShare() {
    try {
      if (navigator.share) await navigator.share({ text: share });
      else {
        await navigator.clipboard.writeText(share);
        toast({ message: 'Copied' });
      }
    } catch {
      // Cancelled.
    }
  }

  return (
    <div className={`page ${styles.page}`} style={WIDTH}>
      <ToolHead title="Tidy up" back={BACK} />
      <ToolHero scene="tidy" focus="80% 45%" label="Tidy up" headline={left ? 'That’s those done' : 'All tidy ✓'} line={rateLine || undefined} />
      <div className={own.finished}>
        {fixes.length > 0 && (
          <section className="section">
            <h2 className="label">What changed</h2>
            <div className="card">
              {fixes.map((fix) => (
                <Link key={fix.id} to={`/applications/${fix.slug}`} className="row" style={{ minHeight: 52 }}>
                  <span className={own.fixTick} aria-hidden="true">
                    ✓
                  </span>
                  <span className="row-main row-title">{fix.text}</span>
                </Link>
              ))}
            </div>
          </section>
        )}
        {handled.size > fixes.length && <p className={styles.body}>Duplicates counted once and stages updated.</p>}
        {left > 0 && <p className={styles.body}>{`${left} more to tidy in Tidy up.`}</p>}
        <div className={own.actions}>
          <button type="button" className="btn btn-primary" onClick={() => navigate('/tools/tidy-up')}>
            Done
          </button>
          {!!rateLine && (
            <button type="button" className="btn btn-secondary" onClick={onShare}>
              Share your progress
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
