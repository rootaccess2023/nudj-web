import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';

import { ApiError } from '@/api/client';
import { useApplications } from '@/api/queries';
import { useAuth } from '@/auth/auth';
import { Skeleton } from '@/components/bits';
import { Dialog } from '@/components/Dialog';
import { useTitle } from '@/components/useTitle';
import { autoFix, autoFixPlan, needYouAfter, useGhosted, useIsPro, useTidyUp } from './api';
import { goneQuietCount, goneQuietLine } from './lib/quiet';
import { autoFixable, autoFixToast, groupsOf, splitByPlan } from './lib/tidy';
import type { TidyIssue, TidyUp } from './types';
import { ListRow, Notice, SectionHeader, ToolHead, ToolHero, useToast } from './ui';
import styles from './tools.module.css';
import own from './Tidy.module.css';

/** The last good check, kept in this browser so a failed refresh can still show the list. */
const CACHE_KEY = 'nudj:tidy-up-cache:v1:';
type Cached = { savedAt: number; data: TidyUp };

function useTidyCache(userSlug: string | undefined, fresh: TidyUp | undefined): Cached | null {
  const key = userSlug ? CACHE_KEY + userSlug : null;
  // Read once per signed-in user (the user can arrive after the first render), before this visit saves over it.
  const [cached, setCached] = useState<{ key: string | null; value: Cached | null }>({ key: null, value: null });
  if (cached.key !== key) {
    let value: Cached | null = null;
    try {
      const raw = key ? localStorage.getItem(key) : null;
      const parsed = raw ? (JSON.parse(raw) as Cached) : null;
      value = parsed && Array.isArray(parsed.data?.issues) ? parsed : null;
    } catch {
      // unreadable: start without the cache
    }
    setCached({ key, value });
  }
  useEffect(() => {
    if (!key || !fresh) return;
    try {
      localStorage.setItem(key, JSON.stringify({ savedAt: Date.now(), data: fresh }));
    } catch {
      // Private mode: no cache, the page still works.
    }
  }, [key, fresh]);
  return cached.key === key ? cached.value : null;
}

/** "2 hours ago", "5 minutes ago", "yesterday". */
function ago(at: number): string {
  const minutes = Math.max(1, Math.round((Date.now() - at) / 60_000));
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? '' : 's'} ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'} ago`;
  const days = Math.round(hours / 24);
  return days === 1 ? 'yesterday' : `${days} days ago`;
}

/**
 * Tidy up (Tools → Insights): what makes the list and its numbers wrong, by group, with Start
 * tidying (the review) and, on Pro, Fix N automatically (confirmed first, with Undo). Free users
 * see the Pro groups as one locked row. Gone-quiet applications are Ghosted's: this only links
 * there, with the same count. A failed refresh shows the last check, if there is one.
 */
export function TidyUpPage() {
  useTitle('Tidy up');
  const { data: fresh, isPending, isFetching, error: lastError, failureCount, failureReason, refetch } = useTidyUp();
  // A failed try shows at once (with Checking… while it retries), not after every retry.
  const error = lastError ?? (failureCount > 0 ? failureReason : null);
  const { user } = useAuth();
  const cached = useTidyCache(user?.slug, fresh);
  const applications = useApplications();
  const ghosted = useGhosted();
  const isPro = useIsPro();
  const navigate = useNavigate();
  const client = useQueryClient();
  const toast = useToast();
  const [teaser, setTeaser] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [fixing, setFixing] = useState(false);
  // The response rate when this visit's tidying started, for "47% → 56%".
  const [before, setBefore] = useState<number | null>(null);
  // What Fix N automatically changed on this visit, so it's still in view once the toast has gone.
  const [fixedToday, setFixedToday] = useState<string[]>([]);
  const data = fresh ?? (error ? cached?.data : undefined);
  const retry = (
    <button type="button" className={`${styles.heroButton}`} onClick={() => refetch()} disabled={isFetching} aria-busy={isFetching || undefined}>
      {isFetching && <span className={own.spinner} aria-hidden="true" />}
      {isFetching ? 'Checking…' : 'Try again'}
    </button>
  );

  if (!data) {
    return (
      <div className={`page ${styles.page}`}>
        <ToolHead title="Tidy up" />
        {isPending && !error ? (
          <div aria-busy="true" aria-label="Checking your list" className={own.loading}>
            <ToolHero scene="tidy" focus="80% 45%" dim busy label="Tidy up" headline="Checking your list…" line="Looking for duplicates and out-of-date stages." />
            <Skeleton height={48} />
            <Skeleton height={140} />
          </div>
        ) : (
          <div role="alert">
            <ToolHero
              scene="tidy"
              focus="80% 45%"
              dim
              label="Tidy up"
              headline="Couldn’t check your list"
              line={error instanceof ApiError && error.status !== 0 ? error.message : 'Check your connection and try again. Nothing on your list has changed.'}>
              {retry}
            </ToolHero>
          </div>
        )}
        {/* Nothing to show yet: what it will check, so the page isn't blank. */}
        {!!error && (
          <div className={`card ${own.emptyCard}`}>
            <TidyChecks />
          </div>
        )}
      </div>
    );
  }

  const { open, pro } = splitByPlan(data, isPro);
  const groups = groupsOf(open);
  const fixable = isPro ? autoFixable(open) : [];
  const rate = data.stats.response_rate;
  const quiet = goneQuietCount(ghosted.data);
  // A new account has nothing to tidy and no rate to speak of: say what this does instead.
  const empty = applications.data?.length === 0 && open.length === 0 && pro.length === 0;

  const review = (group?: string) => {
    const start = before ?? rate.now;
    setBefore(start);
    const params = new URLSearchParams({ ...(group && { group }), before: String(start) });
    navigate(`/tools/tidy-up/review?${params}`);
  };

  async function fixAutomatically() {
    setConfirming(false);
    if (fixing) return;
    const started = before ?? rate.now;
    setBefore(started);
    setFixing(true);
    const plan = autoFixPlan(fixable);
    const result = await autoFix(fixable);
    setFixing(false);
    if (result.fixed && !result.failed) setFixedToday((list) => [...list, ...plan]);
    const words = autoFixToast({ fixed: result.fixed, failed: result.failed, needYou: needYouAfter(open, result.mergedAway) });
    toast({
      ...words,
      action: result.fixed
        ? {
            label: 'Undo',
            onClick: () =>
              result.undo().then(() => {
                setFixedToday((list) => list.slice(0, Math.max(0, list.length - plan.length)));
                client.invalidateQueries();
                toast({ message: 'Fixes undone' });
              }),
          }
        : undefined,
    });
    client.invalidateQueries();
  }

  if (empty) {
    return (
      <div className={`page ${styles.page}`}>
        <ToolHead title="Tidy up" />
        <ToolHero scene="tidy" focus="80% 45%" label="Tidy up" headline="Nothing to tidy yet" line="Add a few applications and this keeps your list honest.">
          <Link to="/applications/new" className={styles.heroButton}>
            Add application
          </Link>
        </ToolHero>
        <div className={`card ${own.emptyCard}`}>
          <TidyChecks />
        </div>
      </div>
    );
  }

  const headline = open.length ? `${open.length} thing${open.length === 1 ? '' : 's'} to tidy` : 'Your list is tidy';
  // Kept after fixing, so the gain stays in view, and honest about what's left: the outcome and
  // missing-details items don't change the rate, so after the fixes that do, it says so.
  const rest = open.length && rate.tidied !== rate.now ? ` · ${rate.tidied}% once the rest are done` : open.length ? ` · the ${open.length} left don’t change it` : '';
  const stat =
    before !== null && before !== rate.now
      ? `Response rate ${before}% → ${rate.now}% now${rest}`
      : open.length && rate.tidied !== rate.now
        ? `Response rate ${rate.now}% now · ${rate.tidied}% once tidied`
        : `Response rate ${rate.now}%`;

  return (
    <div className={`page ${styles.page}`}>
      <ToolHead title="Tidy up" />
      {!fresh && cached && (
        <Notice
          tone="amber"
          action={
            <button type="button" className="btn-link" style={{ color: 'inherit' }} onClick={() => refetch()} disabled={isFetching}>
              {isFetching ? 'Checking…' : 'Try again'}
            </button>
          }>
          Couldn’t refresh. Showing your list as checked {ago(cached.savedAt)}.
        </Notice>
      )}
      <ToolHero scene="tidy" focus="80% 45%" label="Tidy up" headline={headline} line={stat}>
        {!isPro && pro.length > 0 && (
          <button type="button" className={own.heroPro} onClick={() => setTeaser(true)}>
            +{pro.length} more with Pro
          </button>
        )}
        {open.length > 0 && (
          <div className={styles.heroActions}>
            {fixable.length > 0 && (
              <button type="button" className={`${styles.heroButton} ${styles.heroQuiet}`} onClick={() => setConfirming(true)} aria-busy={fixing || undefined} disabled={fixing}>
                {fixing ? 'Fixing…' : `Fix ${fixable.length} automatically`}
              </button>
            )}
            <button type="button" className={styles.heroButton} onClick={() => review()} disabled={fixing}>
              Start tidying ({open.length})
            </button>
          </div>
        )}
      </ToolHero>

      {open.length === 0 && <p className={own.lead}>Every application is counted once, and stages match what you logged.</p>}

      {(groups.length > 0 || pro.length > 0) && (
        <section className="section">
          <SectionHeader title="What to tidy" />
          <div className="card">
            {groups.map((group) => (
              <ListRow key={group.type} title={group.title} right={String(group.count)} onClick={() => review(group.type)} />
            ))}
            {pro.length > 0 && (
              <ListRow
                leading={<span className={own.proTile}>PRO</span>}
                title="Stage mismatches & interview outcomes"
                right={`${pro.length} · Pro`}
                onClick={() => setTeaser(true)}
              />
            )}
          </div>
        </section>
      )}

      {quiet > 0 && (
        <section className="section">
          <SectionHeader title="Gone quiet" />
          <div className="card">
            <ListRow
              leading={<span className={own.moon} aria-hidden="true">☾</span>}
              title={goneQuietLine(quiet)}
              right="Ghosted"
              to="/tools/ghosted"
            />
          </div>
        </section>
      )}

      {fixedToday.length > 0 && (
        <section className="section">
          <SectionHeader title="Fixed today" />
          <div className={`card ${own.emptyCard}`}>
            <ul className={own.fixedList}>
              {fixedToday.map((line, i) => (
                <li key={i}>
                  <span className={own.fixTick} aria-hidden="true">
                    ✓
                  </span>
                  {line}
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      <div className={`card ${own.emptyCard}`}>
        <TidyChecks />
      </div>

      {teaser && <ProTeaser rate={rate} onClose={() => setTeaser(false)} />}
      {confirming && <ConfirmFix issues={fixable} onConfirm={fixAutomatically} onClose={() => setConfirming(false)} />}
    </div>
  );
}

/** Before Fix N automatically: exactly what it will change. Undo follows in the toast. */
function ConfirmFix({ issues, onConfirm, onClose }: { issues: TidyIssue[]; onConfirm: () => void; onClose: () => void }) {
  return (
    <Dialog
      title={`Fix ${issues.length} automatically?`}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn btn-primary" onClick={onConfirm}>
            Fix {issues.length}
          </button>
        </>
      }>
      <div className={own.teaser}>
        <ul className={own.checks}>
          {autoFixPlan(issues).map((line, i) => (
            <li key={i}>{line}</li>
          ))}
        </ul>
        <p className={styles.footnote}>Merging keeps the copy further along and combines the timelines. You can undo it all from the message afterwards.</p>
      </div>
    </Dialog>
  );
}

/** "Your response rate: 47% as counted now, 56% once tidied", why, and the upgrade. Merging is never locked. */
function ProTeaser({ rate, onClose }: { rate: { now: number; tidied: number }; onClose: () => void }) {
  return (
    <Dialog
      title="Tidy up with Pro"
      onClose={onClose}
      footer={
        <Link to="/upgrade" className="btn btn-primary" style={{ width: '100%' }}>
          ✦ Upgrade to Nudj Pro
        </Link>
      }>
      <div className={own.teaser}>
        <p className={own.lead}>
          Your response rate: <b>{rate.now}%</b> as counted now, <b>{rate.tidied}%</b> once tidied
        </p>
        <p className={styles.body}>Duplicates count twice and out-of-date stages hide replies, so the number you see now is lower than the real one.</p>
        <Notice>Pro fixes stage mismatches and interview outcomes, and can fix everything in one tap. Merging duplicates stays free.</Notice>
      </div>
    </Dialog>
  );
}

/** What Tidy up looks for (the empty and error states). */
function TidyChecks() {
  return (
    <>
      <span className="row-title">What Tidy up checks</span>
      <ul className={own.checks}>
        <li>Duplicates: the same job added twice, so it isn’t counted twice.</li>
        <li>Out-of-date stages: an interview logged on an application that still says Applied.</li>
        <li>Missing details: when you applied and the job link.</li>
      </ul>
    </>
  );
}
