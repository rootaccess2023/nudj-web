import { useQueryClient } from '@tanstack/react-query';
import { useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';

import { ApiError, MESSAGES } from '@/api/client';
import { useAuth } from '@/auth/auth';
import { LoadError, Skeleton, StagePill } from '@/components/bits';
import { Dialog } from '@/components/Dialog';
import { ChevronIcon } from '@/components/icons';
import { useTitle } from '@/components/useTitle';
import { logUpdate, saveUser, undoUpdate, useGoalWeek, useWeeklyGoal } from './api';
import {
  addDays,
  dayAndDate,
  dayKey,
  GOAL_DAYS,
  goalState,
  heroLabels,
  historyInsight,
  markedAppliedToast,
  parseDay,
  sentPerDay,
  shortDate,
  summaryFor,
  weekdayOf,
  weekRangeLabel,
  weekRecap,
  weekResult,
} from './lib/goal';
import { DEFAULT_WEEKLY_GOAL, type GoalApplication, type GoalDraft, type WeeklyGoalProgress } from './types';
import { ActionPill, AppRow, Footnote, Notice, onRadioKeys, radioTab, SectionHeader, ToolHead, ToolHero, useToast } from './ui';
import styles from './tools.module.css';
import own from './WeeklyGoal.module.css';

/** The four paces, the same where a goal is set and where it's changed. */
const GOAL_PRESETS = [
  { target: 2, label: 'Easing in' },
  { target: 3, label: 'Steady' },
  { target: 5, label: 'Focused' },
  { target: 8, label: 'All in' },
] as const;

/** Drafts marked applied on this page: shown as counted at once, until Undo. */
type Marked = ReadonlyMap<string, GoalApplication>;

/** The week as if this page's Mark applied taps were already saved (the API catches up on reload). */
function withMarked(progress: WeeklyGoalProgress, marked: Marked): WeeklyGoalProgress {
  if (!marked.size) return progress;
  const counted = new Set(progress.sent.map((application) => application.slug));
  const added = [...marked.values()].filter((application) => !counted.has(application.slug)).reverse();
  return { ...progress, drafts: progress.drafts.filter((draft) => !marked.has(draft.slug)), sent: [...added, ...progress.sent] };
}

/** Saves the goal on the user, then everything that shows it reloads. */
function useSaveGoal() {
  const client = useQueryClient();
  return (changes: { weekly_goal?: number | null; weekly_goal_paused?: boolean }) => saveUser(changes).then(() => client.invalidateQueries());
}

/**
 * Weekly goal (Tools → Apply): this week on the mountain, then the week, drafts one tap from
 * counting, what counted and the last weeks. `/tools/week?week=` opens a past week over it.
 */
export function WeeklyGoalPage() {
  const { data: loaded, error, isPending, refetch } = useWeeklyGoal();
  const [params] = useSearchParams();
  const week = params.get('week');
  useTitle(week ? 'Past week' : 'Weekly goal');
  const [editing, setEditing] = useState(false);
  const [marked, setMarked] = useState<Marked>(() => new Map());
  const data = useMemo(() => (loaded ? withMarked(loaded, marked) : undefined), [loaded, marked]);
  const mark = (draft: GoalDraft, on: boolean) =>
    setMarked((current) => {
      const next = new Map(current);
      if (on) next.set(draft.slug, { ...draft, applied_at: new Date().toISOString() });
      else next.delete(draft.slug);
      return next;
    });

  return (
    <div className={`page ${styles.page}`}>
      <ToolHead
        title="Weekly goal"
        action={
          data?.set && (
            <button type="button" className="btn btn-secondary" onClick={() => setEditing(true)} aria-label="Edit weekly goal">
              Edit
            </button>
          )
        }
      />
      {isPending ? (
        <>
          <Skeleton height={200} />
          <Skeleton height={64} />
        </>
      ) : error || !data ? (
        <LoadError error={error} onRetry={() => refetch()} />
      ) : !data.set ? (
        <SetUpGoal />
      ) : (
        <Week progress={data} onMark={mark} />
      )}
      {editing && data && <EditGoal progress={data} onClose={() => setEditing(false)} />}
      {week && data && <PastWeek week={week} progress={data} />}
    </div>
  );
}

function Week({ progress, onMark }: { progress: WeeklyGoalProgress; onMark: (draft: GoalDraft, on: boolean) => void }) {
  const navigate = useNavigate();
  const state = goalState(progress, false);
  const summary = summaryFor(state);
  const { dayLine, paceColor } = heroLabels(state, summary);
  const lastWeek = progress.last_week;
  const recap = progress.today_index === 0 && lastWeek && lastWeek.goal !== null ? weekRecap(lastWeek.count, lastWeek.goal) : null;
  const openWeek = (weekStart: string) => navigate(`/tools/week?week=${weekStart}`);

  return (
    <>
      <ToolHero
        scene="goal"
        focus="50% 35%"
        artClass={own.heroArt}
        label={dayLine}
        headline={
          <>
            {state.sent}
            <span className={own.of}> / {state.target}</span>
            <span className={own.sentWord}> sent</span>
          </>
        }
        line={<span style={{ color: paceColor }}>{summary.pace}</span>}
      />
      {recap && <Notice tone={recap.reached ? 'green' : 'plain'}>{recap.text}</Notice>}
      {summary.hit ? (
        <div className={own.reached}>
          <span className={own.trophy} aria-hidden="true">🏆</span>
          <span className="row-main">
            <span className="row-title">Goal reached for this week</span>
            <span className="row-sub">Anything else you send still counts. No more goal nudges until Monday.</span>
          </span>
        </div>
      ) : state.paused ? (
        <PausedCard />
      ) : null}
      <div className={styles.cols}>
        <div className={styles.col}>
          <WeekCalendar progress={progress} />
          {!summary.hit && <Drafts drafts={progress.drafts} sent={summary.n} target={state.target} onMark={onMark} />}
          <Counted progress={progress} />
        </div>
        <div className={styles.col}>
          <WeekHistory progress={progress} target={state.target} paused={state.paused} onSelect={openWeek} />
        </div>
      </div>
      <Footnote>Counts applications by the date you applied, Monday to Sunday. Drafts don’t count until they’re applied.</Footnote>
    </>
  );
}

function PausedCard() {
  const save = useSaveGoal();
  const toast = useToast();
  const [saving, setSaving] = useState(false);
  return (
    <div className={own.paused}>
      <span className={styles.body} style={{ flex: 1 }}>
        Nudj still counts what you send, but won’t nudge you about the goal.
      </span>
      <button
        type="button"
        className="btn btn-secondary"
        disabled={saving}
        onClick={() => {
          setSaving(true);
          save({ weekly_goal_paused: false })
            .then(() => toast({ message: 'Weekly goal resumed' }))
            .catch((e) => toast({ message: e instanceof ApiError ? e.message : MESSAGES.generic, tone: 'error' }))
            .finally(() => setSaving(false));
        }}>
        Resume
      </button>
    </div>
  );
}

/** THIS WEEK: Monday to Sunday, each day filled green when something was sent, today ringed. */
function WeekCalendar({ progress }: { progress: WeeklyGoalProgress }) {
  const counts = sentPerDay(progress.sent, progress.week_start);
  const start = parseDay(progress.week_start);
  return (
    <section className="section">
      <SectionHeader title="This week" right={weekRangeLabel(progress.week_start)} />
      <ol className={own.days}>
        {GOAL_DAYS.map((day, index) => {
          const date = addDays(start, index).getDate();
          const count = counts[index];
          const today = index === progress.today_index;
          const future = index > progress.today_index;
          const label = `${day} ${date}${today ? ', today' : ''}: ${
            count > 0 ? `${count} ${count === 1 ? 'application' : 'applications'} sent` : future ? 'still to come' : 'nothing sent'
          }`;
          return (
            <li key={day} className={own.day} aria-label={label}>
              <span className={`${own.weekday} ${today ? own.weekdayToday : ''}`}>{day}</span>
              <span className={`${own.circle} ${count > 0 ? own.filled : future ? own.future : own.past} ${today ? own.today : ''}`}>{date}</span>
              {count > 1 && <span className={own.badge}>×{count}</span>}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** NOT APPLIED YET: saved drafts, one tap from counting. Marking one moves it to Counted at once. */
function Drafts({
  drafts,
  sent,
  target,
  onMark,
}: {
  drafts: GoalDraft[];
  sent: number;
  target: number;
  onMark: (draft: GoalDraft, on: boolean) => void;
}) {
  const client = useQueryClient();
  const toast = useToast();
  // Marked applied on this visit: when that empties the list, it says so instead of "No drafts saved".
  const [markedHere, setMarkedHere] = useState(0);

  async function markApplied(draft: GoalDraft) {
    const result = markedAppliedToast(sent, target, draft.company_name);
    onMark(draft, true);
    setMarkedHere((n) => n + 1);
    try {
      const event = await logUpdate(draft.slug, { type: 'stage_changed', stage: 'applied' });
      client.invalidateQueries({ predicate: (q) => q.queryKey[0] !== 'tools' });
      toast({
        message: result.message,
        action: {
          label: 'Undo',
          onClick: () => {
            onMark(draft, false);
            setMarkedHere((n) => Math.max(0, n - 1));
            undoUpdate(draft.slug, event.slug)
              .then(() => client.invalidateQueries({ predicate: (q) => q.queryKey[0] !== 'tools' }))
              .catch((e) => {
                onMark(draft, true);
                toast({ message: e instanceof ApiError ? e.message : "Couldn't undo. Please try again.", tone: 'error' });
              });
          },
        },
      });
    } catch (e) {
      onMark(draft, false);
      setMarkedHere((n) => Math.max(0, n - 1));
      toast({ message: e instanceof ApiError ? e.message : MESSAGES.generic, tone: 'error' });
    }
  }

  return (
    <section className="section">
      <SectionHeader title="Not applied yet" />
      {drafts.length === 0 && markedHere > 0 ? (
        <div className={`card ${styles.cardPad}`}>
          <span className="row-title">All drafts sent ✓</span>
          <span className={styles.body}>Every saved draft is marked applied and counted.</span>
          <Link to="/applications/new" className="btn-link" style={{ alignSelf: 'flex-start', textDecoration: 'none', display: 'inline-flex', alignItems: 'center' }}>
            + Add an application
          </Link>
        </div>
      ) : drafts.length === 0 ? (
        <div className={`card ${styles.cardPad}`}>
          <span className="row-title">No drafts saved</span>
          <span className={styles.body}>Save the next job you find. It counts once you mark it applied.</span>
          <Link to="/applications/new" className="btn-link" style={{ alignSelf: 'flex-start', textDecoration: 'none', display: 'inline-flex', alignItems: 'center' }}>
            + Add an application
          </Link>
        </div>
      ) : (
        <div className="card">
          {drafts.map((draft) => (
            <AppRow
              key={draft.slug}
              company={draft.company_name}
              role={draft.job_title}
              to={`/applications/${draft.slug}`}
              trailing={
                <ActionPill onClick={() => markApplied(draft)} label={`Mark ${draft.company_name} applied`}>
                  Mark applied
                </ActionPill>
              }
            />
          ))}
        </div>
      )}
    </section>
  );
}

/** COUNTED THIS WEEK: what was sent, newest first. */
function Counted({ progress }: { progress: WeeklyGoalProgress }) {
  return (
    <section className="section">
      <SectionHeader title="Counted this week" />
      {progress.sent.length === 0 ? (
        <div className={`card ${styles.cardPad}`}>
          <span className="row-title">Nothing yet</span>
          <span className={styles.body}>Applications count by the date you applied.</span>
        </div>
      ) : (
        <div className="card">
          {progress.sent.map((application) => (
            <AppRow
              key={application.slug}
              company={application.company_name}
              role={application.job_title}
              to={`/applications/${application.slug}`}
              trailing={<span className="muted" style={{ fontWeight: 600, fontSize: 14 }}>{weekdayOf(application.applied_at)}</span>}
            />
          ))}
        </div>
      )}
    </section>
  );
}

/** "Keep 5" hides the suggestion until the goal or the history changes. Kept in this browser only. */
const KEPT_KEY = 'nudj:goal-suggestion-kept:v1';
const readKept = () => {
  try {
    return localStorage.getItem(KEPT_KEY);
  } catch {
    return null;
  }
};

/**
 * LAST N WEEKS: a bar per week (green when that week's goal was reached), this week as "Now",
 * and the goal as a dashed line. A past week opens its details.
 */
function WeekHistory({ progress, target, paused, onSelect }: { progress: WeeklyGoalProgress; target: number; paused: boolean; onSelect: (week: string) => void }) {
  const { history } = progress;
  const now = progress.sent.length;
  const save = useSaveGoal();
  const toast = useToast();
  const keptFor = `${target}:${history[history.length - 1]?.week_start ?? ''}`;
  const [kept, setKept] = useState(readKept);
  const top = Math.max(1, now, target, ...history.map((week) => Math.max(week.count, week.goal ?? 0)));
  // In px of the 120px plot, so each count can sit just above its own bar.
  const height = (count: number) => `${Math.max(4, (count / top) * 120)}px`;
  // No suggestion to change the goal while it's paused.
  const insight = historyInsight(history, kept === keptFor || paused ? null : target);

  function suggest(next: number) {
    save({ weekly_goal: next })
      .then(() =>
        toast({ message: `Goal set to ${next} a week`, action: { label: 'Undo', onClick: () => save({ weekly_goal: target }).catch(() => {}) } }),
      )
      .catch((e) => toast({ message: e instanceof ApiError ? e.message : MESSAGES.generic, tone: 'error' }));
  }
  function keep() {
    setKept(keptFor);
    try {
      localStorage.setItem(KEPT_KEY, keptFor);
    } catch {
      /* private mode: kept until reload */
    }
  }

  // The first week: nothing to compare yet, so a line instead of a near-empty chart.
  if (history.length === 0) {
    return (
      <section className="section">
        <SectionHeader title="Your weeks" />
        <div className={`card ${styles.cardPad}`}>
          <span className="row-title">Your history starts this week</span>
          <span className={styles.body}>
            Each week you finish shows here as a bar against your goal of {target}, so you can see your pace over time.
          </span>
        </div>
      </section>
    );
  }

  return (
    <section className="section">
      <SectionHeader
        title={`Last ${history.length + 1} weeks`}
        right={
          <span className={own.legend}>
            <span className={own.legendLine} aria-hidden="true" /> Goal {target}
          </span>
        }
      />
      <div className="card" style={{ padding: '16px 16px 12px' }}>
        <div className={own.chart}>
          <span className={own.goalLine} style={{ bottom: 22 + (target / top) * 120 }} aria-hidden="true" />
          {history.map((week) => {
            const reached = week.goal !== null && week.count >= week.goal;
            const label = shortDate(parseDay(week.week_start));
            return (
              <button
                key={week.week_start}
                type="button"
                className={own.column}
                onClick={() => onSelect(week.week_start)}
                aria-label={`Week of ${label}: ${week.count} sent${week.goal !== null ? ` of ${week.goal}` : ''}${reached ? ', goal reached' : ''}`}>
                <span className={own.barBox}>
                  <span className={own.count}>{week.count}</span>
                  <span className={`${own.bar} ${reached ? own.barReached : ''}`} style={{ height: height(week.count) }} />
                </span>
                <span className={own.weekLabel}>{label}</span>
              </button>
            );
          })}
          <div className={own.column} aria-label={`This week: ${now} of ${target} sent`}>
            <span className={own.barBox}>
              {/* Just above what's filled (like the other bars), not on top of the goal's outline. */}
              <span className={`${own.count} ${own.nowText} ${own.nowCount}`} style={{ bottom: (now > 0 ? Math.max(4, (now / top) * 120) : 0) + 4 }}>
                {now}
              </span>
              {/* Filled to what's sent; the dashed outline is what's left to the goal. */}
              <span className={own.nowTrack} style={{ height: height(Math.max(now, target)) }}>
                {now > 0 && <span className={`${own.nowFill} ${now >= target ? own.barReached : ''}`} style={{ height: `${(now / Math.max(now, target)) * 100}%` }} />}
              </span>
            </span>
            <span className={`${own.weekLabel} ${own.nowText}`}>Now</span>
          </div>
        </div>
      </div>
      {insight && (
        <>
          <p className={styles.body}>{insight.text}</p>
          {insight.suggest !== null && (
            <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
              <ActionPill onClick={() => suggest(insight.suggest!)}>Make it {insight.suggest} a week</ActionPill>
              <button type="button" className="btn-link" onClick={keep}>
                Keep {target}
              </button>
            </div>
          )}
        </>
      )}
      <p className={styles.footnote}>Select a week to see what you sent.</p>
    </section>
  );
}

/** Not set yet: pick a pace (or another amount) and start this week. */
function SetUpGoal() {
  const [target, setTarget] = useState<number>(DEFAULT_WEEKLY_GOAL.target);
  const [other, setOther] = useState(false);
  const [saving, setSaving] = useState(false);
  const save = useSaveGoal();
  const toast = useToast();
  return (
    <>
      <ToolHero
        scene="goal"
        focus="50% 35%"
        artClass={own.heroArt}
        headline="Set a steady pace"
        line={<span className={own.setupLine}>Pick how many to send a week. Nudj counts them, Monday to Sunday.</span>}
      />
      <section className="section">
        <SectionHeader title="Applications a week" />
        <Presets
          value={other ? -1 : target}
          wide
          onChange={(next) => {
            setOther(false);
            setTarget(next);
          }}
        />
        {other ? (
          <div className={own.other}>
            <span className="row-title" style={{ flex: 1 }}>
              Other amount
            </span>
            <Stepper value={target} onChange={setTarget} delay={0} />
          </div>
        ) : (
          <button type="button" className="btn-link" style={{ alignSelf: 'flex-start' }} onClick={() => setOther(true)}>
            Other amount
          </button>
        )}
        <div className={own.start}>
          <button
            type="button"
            className="btn btn-primary"
            disabled={saving}
            onClick={() => {
              setSaving(true);
              save({ weekly_goal: target, weekly_goal_paused: false })
                .then(() =>
                  toast({
                    message: `Weekly goal on · ${target} a week`,
                    action: { label: 'Undo', onClick: () => save({ weekly_goal: null }).catch(() => {}) },
                  }),
                )
                .catch((e) => toast({ message: e instanceof ApiError ? e.message : MESSAGES.generic, tone: 'error' }))
                .finally(() => setSaving(false));
            }}>
            Start this week · {target} a week
          </button>
          <p className={styles.footnote}>You can change or pause it any time.</p>
        </div>
      </section>
      <section className="section">
        <SectionHeader title="How it counts" />
        <div className={`card ${styles.cardPad}`}>
          <span className={styles.body}>Monday to Sunday, by the date you applied. Drafts count once you mark them applied.</span>
          <span className={styles.body}>Today shows how the week is going, and nudges you only when there’s still time.</span>
        </div>
      </section>
    </>
  );
}

function Presets({
  value,
  onChange,
  wide = false,
  autoFocus = false,
}: {
  value: number;
  onChange: (target: number) => void;
  wide?: boolean;
  /** In a dialog: the checked choice takes the first focus, so arrow keys work at once. */
  autoFocus?: boolean;
}) {
  const checked = GOAL_PRESETS.findIndex((preset) => preset.target === value);
  return (
    <div className={`${own.presets} ${wide ? own.presetsWide : ''}`} role="radiogroup" aria-label="Applications a week" onKeyDown={onRadioKeys}>
      {GOAL_PRESETS.map((preset, index) => (
        <button
          key={preset.target}
          type="button"
          role="radio"
          aria-checked={preset.target === value}
          tabIndex={radioTab(index, checked)}
          data-autofocus={autoFocus && radioTab(index, checked) === 0 ? '' : undefined}
          aria-label={`${preset.target} a week, ${preset.label}`}
          className={own.preset}
          onClick={() => onChange(preset.target)}>
          <span className={own.presetNumber}>{preset.target}</span>
          <span className={own.presetLabel}>{preset.label}</span>
        </button>
      ))}
    </div>
  );
}

/**
 * The goal's pace (the same four choices, or another amount) and Pause / Resume. A preset or
 * Pause saves, closes and says so, with Undo; another amount saves as you step.
 */
function EditGoal({ progress, onClose }: { progress: WeeklyGoalProgress; onClose: () => void }) {
  const { user } = useAuth();
  const save = useSaveGoal();
  const toast = useToast();
  const [error, setError] = useState<string | null>(null);
  const target = user?.weekly_goal ?? progress.target ?? DEFAULT_WEEKLY_GOAL.target;
  const paused = user?.weekly_goal_paused ?? progress.paused;
  const custom = !GOAL_PRESETS.some((preset) => preset.target === target);
  const [otherOpen, setOtherOpen] = useState(custom);

  type GoalChange = { weekly_goal?: number; weekly_goal_paused?: boolean };
  function change(changes: GoalChange) {
    setError(null);
    return save(changes).catch((e) => {
      setError(e instanceof ApiError ? e.message : MESSAGES.generic);
      throw e;
    });
  }
  /** Saves, closes the dialog and toasts `message`, with Undo back to `undo`. */
  function changeAndClose(changes: GoalChange, message: string, undo: GoalChange) {
    change(changes)
      .then(() => {
        onClose();
        toast({ message, action: { label: 'Undo', onClick: () => save(undo).catch(() => {}) } });
      })
      .catch(() => {});
  }

  return (
    <Dialog title="Weekly goal" onClose={onClose}>
      {paused ? (
        <>
          <p className={styles.body}>Paused at {target} a week. Today won’t nudge you about it.</p>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => changeAndClose({ weekly_goal_paused: false }, 'Weekly goal resumed', { weekly_goal_paused: true })}>
            Resume goal
          </button>
        </>
      ) : (
        <>
          <p className={styles.body}>How many applications a week? Progress shows on Today.</p>
          <Presets
            value={otherOpen ? -1 : target}
            autoFocus
            onChange={(next) => {
              setOtherOpen(false);
              if (next === target) onClose();
              else changeAndClose({ weekly_goal: next }, `Goal set to ${next} a week`, { weekly_goal: target });
            }}
          />
          {otherOpen ? (
            <div className={own.other}>
              <span className="row-title" style={{ flex: 1 }}>Other amount</span>
              <Stepper value={target} onChange={(next) => change({ weekly_goal: next }).catch(() => {})} />
            </div>
          ) : (
            <button type="button" className="btn-link" style={{ alignSelf: 'center' }} onClick={() => setOtherOpen(true)}>
              Other amount
            </button>
          )}
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => changeAndClose({ weekly_goal_paused: true }, 'Goal paused', { weekly_goal_paused: false })}>
            <span aria-hidden="true">❚❚</span> Pause goal
          </button>
        </>
      )}
      {error && <p className="form-error">{error}</p>}
    </Dialog>
  );
}

/** − n + for 1–100, saved after a short pause so clicking through doesn't save every step. */
function Stepper({ value, onChange, delay = 500 }: { value: number; onChange: (next: number) => void; delay?: number }) {
  const [shown, setShown] = useState(value);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const step = (delta: number) => {
    const next = Math.min(100, Math.max(1, shown + delta));
    setShown(next);
    clearTimeout(timer.current);
    if (delay) timer.current = setTimeout(() => onChange(next), delay);
    else onChange(next);
  };
  return (
    <span className={own.stepper}>
      <button type="button" onClick={() => step(-1)} disabled={shown <= 1} aria-label="Fewer">
        −
      </button>
      <span aria-live="polite">{shown}</span>
      <button type="button" onClick={() => step(1)} disabled={shown >= 100} aria-label="More">
        +
      </button>
    </span>
  );
}

/** A completed week (from LAST N WEEKS): its count against that week's goal, and what was sent. ‹ › step through. */
function PastWeek({ week, progress }: { week: string; progress: WeeklyGoalProgress }) {
  const navigate = useNavigate();
  const weeks = progress.history.map((w) => w.week_start);
  const index = Math.max(0, weeks.indexOf(week));
  const start = parseDay(week);
  const { data, error, isPending, refetch } = useGoalWeek(week);
  const close = () => navigate('/tools/weekly-goal');
  const go = (at: number) => navigate(`/tools/week?week=${weeks[at]}`, { replace: true });
  const result = data ? weekResult(data.count, data.goal) : null;
  const target = progress.target;

  return (
    // The title says which week; the range under it says its dates.
    <Dialog title={index === weeks.length - 1 ? 'Last week' : `${weeks.length - index} weeks ago`} onClose={close}>
      <div className={own.nav}>
        <button type="button" className={own.step} disabled={index === 0} onClick={() => go(index - 1)} aria-label="Previous week">
          <ChevronIcon style={{ transform: 'rotate(180deg)' }} />
        </button>
        <span className={own.range}>{weekRangeLabel(dayKey(start))}</span>
        {/* After last week comes this week: the page behind. */}
        <button
          type="button"
          className={own.step}
          onClick={() => (index >= weeks.length - 1 ? close() : go(index + 1))}
          aria-label={index >= weeks.length - 1 ? 'This week' : 'Next week'}>
          <ChevronIcon />
        </button>
      </div>
      {isPending ? (
        <Skeleton height={160} />
      ) : error || !data ? (
        <LoadError error={error} onRetry={() => refetch()} />
      ) : (
        <>
          <div className={own.total}>
            <span className={own.totalLine}>
              <strong className={own.totalCount}>{data.count}</strong>
              <span className={own.totalOf}>{data.goal !== null ? ` / ${data.goal} sent` : ' sent'}</span>
            </span>
            {result && <span className={`${styles.status} ${result.reached ? own.pillReached : own.pillShort}`}>{result.text}</span>}
          </div>
          {data.goal !== null && target !== null && data.goal !== target && <p className={styles.body}>Your goal was {data.goal} a week then.</p>}
          <SectionHeader title="What you sent" />
          {data.applications.length === 0 ? (
            <p className={styles.body}>Nothing sent that week.</p>
          ) : (
            <div className="card">
              {data.applications.map((application) => (
                <Link key={application.slug} to={`/applications/${application.slug}`} className="row">
                  <span className={own.sentDay}>{dayAndDate(new Date(application.applied_at))}</span>
                  <span className="row-main">
                    <span className="row-title">{application.company_name}</span>
                    <span className="row-sub">{application.job_title}</span>
                  </span>
                  <StagePill stage={application.stage} />
                </Link>
              ))}
            </div>
          )}
        </>
      )}
    </Dialog>
  );
}
