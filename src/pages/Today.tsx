import { useQueryClient } from '@tanstack/react-query';
import { useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router';

import { useApplications, useDashboard } from '@/api/queries';
import { useAuth } from '@/auth/auth';
import { CompanyMark, LoadError, Skeleton } from '@/components/bits';
import { useTitle } from '@/components/useTitle';
import { createPrep, createUpdate, deleteUpdate, setPrepReady, useTidyDuplicate, useWeeklyGoalProgress } from '@/features/today/api';
import { formatTime, relativeDay, timeOfDay } from '@/features/today/dates';
import {
  buildTodayFocus,
  chooseFocus,
  DEBRIEF_ANSWERS,
  doneStripLine,
  focusIconKind,
  focusPrimary,
  FORMAT_SUBS,
  inJoinWindow,
  planCountLabel,
  prepButton,
  prepMeta,
  restLine,
  restReason,
  savedRoles,
  sentEverCount,
  sentTodayCount,
  todayItem,
  type DebriefAnswer,
  type TodayItem,
} from '@/features/today/focus';
import { DebriefFocusCard, FocusCard, PrepFocusCard, QuietFocusCard, StartsSoonFocusCard } from '@/features/today/FocusCards';
import { FinishSetupCard } from '@/features/today/GetStarted';
import { useDoneToday, useNow, useNudgeActions, type DoneEntry } from '@/features/today/hooks';
import { NewUserToday } from '@/features/today/NewUser';
import { buildTodayPlan, choosePlan, moreTodayLabel, PLAN_ROWS_SHOWN, planButtonLabel, sortPlanRows, tomorrowItems, type PlanChoice } from '@/features/today/plan';
import { DoneStrip, PlanHeading } from '@/features/today/PlanParts';
import { CardFooterButton, CheckInRow, DoneRow, NavRow, SuggestionRow, TaskCard, TaskRow } from '@/features/today/Rows';
import { showErrorToast, showToast } from '@/features/today/toast';
import { TodayHeader } from '@/features/today/TodayHeader';
import { dashboardEvents, isWeekEnding, todayNudges, type TodayNudge } from '@/features/today/today';
import { ToolIcon } from '@/features/today/ToolIcon';
import { GoalReachedCard, HowItWorksCard, SentThisWeekCard, ThisWeekCard, TomorrowCard, YourWeekCard } from '@/features/today/WeekCards';
import styles from '@/features/today/today.module.css';
import type { UpcomingEvent } from '@/types/dashboard';
import type { PrepProgress } from '@/types/shared';

/** Suggestions shown before "{n} more". */
const SUGGESTIONS_SHOWN = 1;
/** "Not yet" on a check-in asks again after this long. */
const CHECK_IN_SNOOZE_MS = 3 * 86_400_000;
/** Until this many applications are sent, How Nudj works stays beside the plan. */
const FEW_APPLICATIONS = 3;
/** Arrowing through the debrief answers saves once, this long after the last move. */
const DEBRIEF_SAVE_MS = 600;
/** From this hour, a finished plan shows tomorrow's. */
const EVENING_HOUR = 18;

type PlanRow = { kind: 'item' | 'done'; item: TodayItem };

/**
 * Today (nudj-expo src/app/(tabs)/index.tsx), in four answers: what to do now
 * (the focus card), what else today (the task list), what's coming this week,
 * and whether the week is on track. A new account gets Get started. On wide
 * screens the plan leads on the left and the week sits beside it.
 */
export function TodayPage() {
  useTitle('Today');
  const now = useNow();
  const dashboard = useDashboard();
  const applications = useApplications();
  const error = dashboard.error ?? applications.error;
  const loaded = dashboard.data && applications.data;

  return (
    <div className={`page ${styles.page}`}>
      <TodayHeader now={now} />
      {loaded ? (
        dashboard.data.summary.total > 0 ? (
          <TodayPlan now={now} />
        ) : (
          // No active applications: a new account, or one that archived them all.
          <NewUserToday hadApplications={(dashboard.data.summary.archived ?? 0) > 0} now={now} />
        )
      ) : error ? (
        <LoadError
          error={error}
          onRetry={() => {
            dashboard.refetch();
            applications.refetch();
          }}
        />
      ) : (
        <div className={styles.columns}>
          <div className={styles.mainCol}>
            <Skeleton height={190} />
            <Skeleton height={200} />
          </div>
          <div className={styles.sideCol}>
            <Skeleton height={160} />
          </div>
        </div>
      )}
    </div>
  );
}

function TodayPlan({ now }: { now: Date }) {
  const { user } = useAuth();
  const location = useLocation();
  const client = useQueryClient();
  const dashboard = useDashboard().data!;
  const applications = useApplications().data!;
  const goal = useWeeklyGoalProgress().data;
  const duplicate = useTidyDuplicate();
  const actions = useNudgeActions();
  const gettingStarted = !user?.get_started_completed;

  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
  const [planOpen, setPlanOpen] = useState(false);
  // "I'm ready": the interview's prep shows as ready until Today reloads with it.
  const [readyEvents, setReadyEvents] = useState<ReadonlySet<string>>(() => new Set());
  // Kept as it was when pressed, so its done card can outlast a refetch that drops the prep (see below).
  const [justReady, setJustReady] = useState<TodayItem | null>(null);
  // Debriefs answered here: the answered card stays (with its tip) while Today is open.
  const [debriefed, setDebriefed] = useState<ReadonlyMap<string, DebriefAnswer>>(() => new Map());
  const [answered, setAnswered] = useState<UpcomingEvent | null>(null);
  // Each debrief's saved update (its event slug), so a changed answer or Undo can replace it.
  const debriefSaves = useRef(new Map<string, Promise<string | null>>());
  const debriefWaits = useRef(new Map<string, { timer: ReturnType<typeof setTimeout>; previous: DebriefAnswer | null }>());

  // Nothing due: no "Send one application" after sending one today, with the goal met, or while paused.
  const rest = restReason({
    sentToday: goal ? sentTodayCount(goal.sent, now) : 0,
    sentEver: sentEverCount(dashboard.summary),
    goal: goal ? { ...goal, sent: goal.sent.length, lastWeek: goal.last_week?.count ?? null } : null,
    now,
  });

  const events = useMemo(() => dashboardEvents(dashboard, now), [dashboard, now]);
  const allNudges = useMemo(
    () => todayNudges(dashboard.nudges, [...events.today, ...events.later], dashboard.dismissed_nudge_keys, now, applications),
    [dashboard, applications, events, now],
  );
  const nudges = useMemo(() => allNudges.filter((nudge) => !actions.hidden.has(nudge.id)), [allNudges, actions.hidden]);
  // A tick waiting for its Undo stays in its row (struck through) until the toast has gone. It's kept from
  // its own snapshot, so a refetch (after an earlier tick is logged) that already drops it can't remove it.
  const pendingNudge = actions.pendingNudge && actions.hidden.has(actions.pendingNudge.id) ? actions.pendingNudge : null;
  const rowNudges = useMemo(() => {
    if (!pendingNudge) return nudges;
    const listed = allNudges.some((nudge) => nudge.id === pendingNudge.id);
    return [
      ...allNudges.filter((nudge) => !actions.hidden.has(nudge.id) || nudge.id === pendingNudge.id).map((nudge) => (nudge.id === pendingNudge.id ? pendingNudge : nudge)),
      ...(listed ? [] : [pendingNudge]),
    ];
  }, [allNudges, nudges, pendingNudge, actions.hidden]);

  const prepByEvent = useMemo(() => {
    const all = [...dashboard.upcoming, ...(dashboard.schedule?.today ?? []), ...(dashboard.schedule?.upcoming ?? [])];
    return new Map(all.map((event) => [event.slug, event.prep ?? null]));
  }, [dashboard]);
  const prepFor = (slug: string | null): PrepProgress | null => {
    if (!slug) return null;
    const progress = prepByEvent.get(slug) ?? null;
    if (!readyEvents.has(slug)) return progress;
    return { ...(progress ?? { done: 0, total: 0, started: true }), ready: true };
  };

  const isReady = (item: TodayItem) => !!prepFor(item.eventSlug)?.ready;
  const { focus, alsoToday, readyPrep, checkIns } = buildTodayFocus(nudges, now, isReady);
  // Suggestions keep a ticked one in place too.
  const { suggestions } = buildTodayFocus(rowNudges, now, isReady);
  const pendingItem = pendingNudge ? todayItem(pendingNudge, now) : null;

  // The day's suggestions are picked once and kept while they're only cleared.
  const [choice, setChoice] = useState<PlanChoice | null>(null);
  const nextChoice = choosePlan(choice, suggestions, now, SUGGESTIONS_SHOWN);
  if (nextChoice !== choice) setChoice(nextChoice);
  const suggestionPlan = buildTodayPlan(suggestions, now, SUGGESTIONS_SHOWN, nextChoice.ids);
  const shownSuggestions = suggestionsOpen ? [...suggestionPlan.visible, ...suggestionPlan.hidden] : suggestionPlan.visible;

  const openIds = new Set(nudges.map((nudge) => nudge.id));
  const doneToday = useDoneToday(dashboard.done_today, openIds, now);
  const done = doneToday.entries;
  const doneCounted = done.filter((entry) => entry.counted).length;

  // The last open task ticked, its Undo still showing: the day is done now (the struck row stays below the strip).
  const lastTickPending = !!pendingItem?.counted && !focus;
  // The prep marked ready keeps its FOCUS · DONE card while Today is open, from its own snapshot: the refetch
  // after its toast drops the prep, and nothing should change without input. Ticking the day's last task
  // (see complete) moves on to the done strip.
  const justReadyItem = lastTickPending ? null : (readyPrep.find((item) => item.nudge.id === justReady?.nudge.id) ?? justReady);
  const variant = answered
    ? ({ kind: 'debrief', event: answered, at: new Date(answered.scheduled_at) } as const)
    : chooseFocus({
        focus: justReadyItem ?? focus,
        events: events.today,
        later: events.later,
        now,
        doneCounted: doneCounted + readyPrep.length,
        debriefed: new Set(debriefed.keys()),
        rest,
      });
  const focusShown = variant.kind === 'prep' || variant.kind === 'task' ? variant.item : null;
  const soonEvent = variant.kind === 'starts_soon' ? variant.event.slug : null;
  // The interview starting now already shows its prep on the focus card.
  const openItems = [...(focus && focus !== focusShown ? [focus] : []), ...alsoToday].filter((item) => !(soonEvent && item.eventSlug === soonEvent));

  const planRows: PlanRow[] = sortPlanRows([...openItems, ...(pendingItem?.counted ? [pendingItem] : []), ...checkIns], now).map((item) =>
    item === pendingItem ? { kind: 'done' as const, item } : { kind: 'item' as const, item },
  );
  const shownRows = planOpen ? planRows : planRows.slice(0, PLAN_ROWS_SHOWN);
  const moreLabel = moreTodayLabel(planRows.length - Math.min(planRows.length, PLAN_ROWS_SHOWN), planOpen);

  const evening = now.getHours() >= EVENING_HOUR && !focus && !justReadyItem;
  // From the evening, tomorrow's look-ahead shows even with something still open.
  const tomorrow = now.getHours() >= EVENING_HOUR ? tomorrowItems(nudges, events.later, now) : [];
  const saved = savedRoles(applications);
  const goneQuiet = applications.filter((application) => application.gone_quiet && !application.archived_at).length;

  const applicationPath = (slug: string) => `/applications/${slug}`;

  function complete(item: TodayItem) {
    const details = { title: item.title, counted: item.counted };
    doneToday.add({ key: item.nudge.id, ...details, nudge: item.nudge });
    // The day's last task: the done strip takes over from the ready prep's card (Undo brings the card back).
    const last = item.counted && ![focus, ...alsoToday].some((open) => open && open.counted && open.nudge.id !== item.nudge.id);
    const ready = justReady;
    if (last && ready) setJustReady(null);
    actions.complete(item.nudge, details, last && ready ? { onUndo: () => setJustReady(ready) } : undefined);
  }

  function primaryFor(item: TodayItem) {
    const target = focusPrimary(item);
    const slug = item.nudge.applicationSlug;
    if (target.target === 'interview_prep' && item.eventSlug)
      return { label: prepButton(prepFor(item.eventSlug)), to: `/interviews/${item.eventSlug}/prep` };
    if (target.target === 'write_message') return { label: target.label, to: `/applications/${slug}/write?nudge=${encodeURIComponent(item.nudge.id)}` };
    return { label: target.label, to: applicationPath(slug) };
  }

  /** "I'm ready": marks the prep ready (opening it first if needed) and ticks the prep item off, with Undo. */
  function markReady(item: TodayItem) {
    const eventSlug = item.eventSlug;
    if (!eventSlug) return;
    const forget = () => {
      setReadyEvents((current) => {
        const next = new Set(current);
        next.delete(eventSlug);
        return next;
      });
      setJustReady(null);
    };
    setReadyEvents((current) => new Set(current).add(eventSlug));
    setJustReady(item);
    const saving = createPrep(eventSlug).then((prepSlug) => (prepSlug ? setPrepReady(prepSlug, true).then(() => prepSlug) : null));
    saving.catch(() => {
      forget();
      showErrorToast('Couldn’t mark your prep ready. Please try again.');
    });
    actions.complete(
      item.nudge,
      { title: item.title, counted: true },
      {
        message: item.interviewAt ? `Marked ready · Good luck at ${formatTime(item.interviewAt)}` : 'Marked ready · Good luck',
        keepVisible: true,
        onUndo: () => {
          forget();
          saving.then((prepSlug) => (prepSlug ? setPrepReady(prepSlug, false) : null)).catch(() => {});
        },
      },
    );
  }

  const setDebriefAnswer = (slug: string, value: DebriefAnswer | null) =>
    setDebriefed((current) => {
      const next = new Map(current);
      if (value) next.set(slug, value);
      else next.delete(slug);
      return next;
    });

  /**
   * Shows the answer at once and saves it; arrowing through the answers saves only the one
   * it stops on (one update, one toast).
   */
  function answerDebrief(event: UpcomingEvent, answer: DebriefAnswer, viaArrow = false) {
    const shown = debriefed.get(event.slug) ?? null;
    if (shown === answer) return;
    setDebriefAnswer(event.slug, answer);
    setAnswered(event);
    const waiting = debriefWaits.current.get(event.slug);
    if (waiting) clearTimeout(waiting.timer);
    // The answer saved before this run of arrow presses.
    const previous = waiting ? waiting.previous : shown;
    const save = () => {
      debriefWaits.current.delete(event.slug);
      if (previous !== answer) saveDebrief(event, answer, previous);
    };
    if (!viaArrow) return save();
    debriefWaits.current.set(event.slug, { timer: setTimeout(save, DEBRIEF_SAVE_MS), previous });
  }

  /** Saves the answer as an interview_completed update; another answer replaces it, and Undo takes it off. */
  function saveDebrief(event: UpcomingEvent, answer: DebriefAnswer, previous: DebriefAnswer | null) {
    const application = event.job_application_slug;
    const setAnswer = (value: DebriefAnswer | null) => setDebriefAnswer(event.slug, value);
    const note = DEBRIEF_ANSWERS.find((option) => option.key === answer)?.note ?? null;
    const earlier = debriefSaves.current.get(event.slug) ?? Promise.resolve(null);
    const removeEarlier = earlier.catch(() => null).then((slug) => (slug ? deleteUpdate(application, slug) : null));
    const saving = removeEarlier.then(() => createUpdate(application, { type: 'interview_completed', notes: note }));
    debriefSaves.current.set(event.slug, saving);
    saving.catch(() => {
      if (debriefSaves.current.get(event.slug) !== saving) return;
      debriefSaves.current.delete(event.slug);
      setAnswer(null);
      showErrorToast('Couldn’t save how it went. Please try again.');
    });
    showToast(previous ? 'Answer changed' : 'Saved to your notes', {
      label: 'Undo',
      onClick: () => {
        if (debriefSaves.current.get(event.slug) !== saving) return;
        debriefSaves.current.delete(event.slug);
        setAnswer(null);
        saving.then((slug) => (slug ? deleteUpdate(application, slug) : null)).catch(() => {});
      },
    });
  }

  function checkInNotYet(item: TodayItem) {
    const until = new Date(now.getTime() + CHECK_IN_SNOOZE_MS);
    actions.snooze(item.nudge, { until, message: `We'll ask again on ${relativeDay(until, now)}` });
  }

  function renderFocus() {
    switch (variant.kind) {
      case 'starts_soon': {
        const { event } = variant;
        return (
          <StartsSoonFocusCard
            company={event.company_name}
            minutes={variant.minutes}
            time={formatTime(variant.at)}
            // The role, and the format unless the Join button already says it.
            sub={[event.job_title, event.format && !(event.format === 'video' && event.meeting_url) ? FORMAT_SUBS[event.format] : null].filter(Boolean).join(' · ') || null}
            progress={prepFor(event.slug)}
            // Join from 30 minutes before; earlier, the notes lead.
            meetingUrl={inJoinWindow(variant.at, now) ? (event.meeting_url ?? null) : null}
            notesTo={`/interviews/${event.slug}/prep`}
          />
        );
      }
      case 'debrief':
        return (
          <DebriefFocusCard
            company={variant.event.company_name}
            answer={debriefed.get(variant.event.slug) ?? null}
            notesTo={`/interviews/${variant.event.slug}/prep`}
            // eslint-disable-next-line react-hooks/refs -- an event handler: the refs are read on click, not in render
            onAnswer={(answer, viaArrow) => answerDebrief(variant.event, answer, viaArrow)}
          />
        );
      case 'prep':
        return (
          <PrepFocusCard
            item={variant.item}
            meta={prepMeta(variant.event, variant.item.interviewAt, now)}
            progress={prepFor(variant.item.eventSlug)}
            primary={primaryFor(variant.item)}
            onReady={() => markReady(variant.item)}
          />
        );
      case 'task':
        return <FocusCard item={variant.item} primary={primaryFor(variant.item)} completeLabel={planButtonLabel(variant.item.nudge)} onComplete={() => complete(variant.item)} />;
      case 'quiet':
        return (
          <QuietFocusCard
            primary={{ label: 'Add an application', to: '/applications/new', state: { background: location, returnTo: '/' } }}
          />
        );
      case 'done':
        return null;
    }
  }

  // Hidden while an interview is within the hour or just finished, and under "That's today done." in the evening.
  const showSuggestions =
    (shownSuggestions.length > 0 || goneQuiet > 0 || !!duplicate) &&
    variant.kind !== 'starts_soon' &&
    variant.kind !== 'debrief' &&
    !(evening && (variant.kind === 'done' || variant.kind === 'quiet'));
  // A finished day shows its "You're clear" strip at once; the last tick stays struck through under it, with
  // Undo, until its toast has gone (so the page settles in one step).
  const dayOver = variant.kind === 'done' || (evening && variant.kind === 'quiet');
  // Setting up on a quiet or finished day: Get started's current step is the day's one thing (the day's news goes on its card).
  const setupLeads = gettingStarted && (variant.kind === 'quiet' || dayOver);
  const doneStrip = dayOver && !setupLeads;
  const doneLine = variant.kind === 'done' && variant.rest ? restLine(variant.rest) : null;
  // Reaching the week's goal gets its own card in place of the done strip.
  const goalReached =
    doneStrip && variant.kind === 'done' && goal?.set && goal.target && (variant.rest?.why === 'goal_reached' || (variant.rest?.why === 'sent' && variant.rest.moment?.kind === 'goal'))
      ? { sent: goal.sent.length, target: goal.target }
      : null;
  // Open check-ins stay listed on a finished day (they're answers, not tasks).
  const rowsShown = dayOver ? planRows.filter((row) => row.kind === 'done' || row.item.kind === 'check_in') : shownRows;
  // No tasks left in the plan (check-ins aside): the first suggestion becomes the next step, in the main column.
  const planClear =
    planRows.every((row) => row.kind === 'done' || row.item.kind === 'check_in') && (dayOver || (variant.kind === 'prep' && !!prepFor(variant.item.eventSlug)?.ready));
  // From the evening the plan is short and the side column holds tomorrow, so suggestions go under the plan.
  const late = now.getHours() >= EVENING_HOUR;
  const suggestionsInMain = showSuggestions && (planClear || late);
  const interviewDone =
    readyPrep[0]?.nudge.company ??
    justReady?.nudge.company ??
    done.find((entry) => entry.nudge && (entry.nudge.type === 'interview_prep' || entry.nudge.type === 'interview_thank_you'))?.nudge?.company ??
    null;

  const suggestionRow = (nudge: TodayNudge) => {
    const item = todayItem(nudge, now);
    if (nudge === pendingNudge) return <DoneRow key={nudge.id} title={item.title} icon={focusIconKind(item)} />;
    return (
      <SuggestionRow
        key={nudge.id}
        item={item}
        to={applicationPath(nudge.applicationSlug)}
        completeLabel={planButtonLabel(nudge)}
        onComplete={() => complete(item)}
        onSnooze={() => actions.snooze(nudge)}
        onDismiss={() => actions.dismiss(nudge)}
      />
    );
  };

  // Counts what's listed: the focus and task rows, and check-ins named apart. Beside the done strip, only
  // what was done (it opens the done list); "Nothing due" would repeat the strip.
  const checkInsShown = planRows.filter((row) => row.item.kind === 'check_in').length;
  // The interview starting now folds its prep into the focus card, so it isn't counted apart.
  const openCount = openItems.length + (focus && focus === focusShown ? 1 : 0);
  // A quiet day's card already says nothing is due.
  const countLabel =
    setupLeads || variant.kind === 'quiet' || (doneStrip && doneCounted + readyPrep.length + checkInsShown === 0)
      ? null
      : planCountLabel(openCount + readyPrep.length + doneCounted, readyPrep.length + doneCounted, checkInsShown);
  // What's done today, the prep marked ready included.
  const doneList: DoneEntry[] = [
    ...done,
    ...readyPrep.filter((item) => !done.some((entry) => entry.key === item.nudge.id)).map((item) => ({ key: item.nudge.id, title: item.title, counted: true, nudge: item.nudge })),
  ];

  const suggestionsCard = showSuggestions && (
    <TaskCard
      title={suggestionsInMain && planClear && !late ? 'Next, if you like' : 'If you have time'}
      footer={
        suggestionPlan.hidden.length > 0 && (
          <CardFooterButton
            label={suggestionsOpen ? 'Show less' : `${suggestionPlan.hidden.length} more`}
            expanded={suggestionsOpen}
            onClick={() => setSuggestionsOpen(!suggestionsOpen)}
          />
        )
      }>
      {shownSuggestions.map(suggestionRow)}
      {goneQuiet > 0 && (
        <NavRow
          icon={<ToolIcon kind="ghosted" />}
          title={`${goneQuiet} application${goneQuiet === 1 ? '' : 's'} went quiet`}
          detail="Close them and tidy your list"
          to="/tools/ghosted"
        />
      )}
      {duplicate && (
        <NavRow
          icon={<ToolIcon kind="tidy" />}
          title={`Possible duplicate · ${duplicate.company}`}
          detail={`${duplicate.title} · review in Tidy up`}
          to="/tools/tidy-up"
          onClick={() => client.invalidateQueries({ queryKey: ['today', 'tidy-up'] })}
        />
      )}
    </TaskCard>
  );

  const howItWorks = gettingStarted || sentEverCount(dashboard.summary) < FEW_APPLICATIONS;
  const sentList = doneStrip && goal ? <SentThisWeekCard sent={goal.sent} now={now} /> : null;

  return (
    <div className={styles.columns}>
      <div className={styles.mainCol}>
        {actions.error && <p className="form-error">{actions.error}</p>}
        <div className={styles.plan}>
          <PlanHeading
            label={countLabel}
            done={doneList}
            undoableId={actions.pendingId}
            onUndo={(entry) => {
              if (entry.nudge && actions.undoComplete(entry.nudge)) doneToday.remove(entry.key);
            }}
          />
          {goalReached ? (
            <GoalReachedCard sent={goalReached.sent} target={goalReached.target} />
          ) : doneStrip ? (
            <DoneStrip line={doneLine ?? doneStripLine(doneCounted + readyPrep.length, interviewDone)} timeOfDay={timeOfDay(now)} />
          ) : setupLeads || dayOver ? null : (
            renderFocus()
          )}
          {gettingStarted && <FinishSetupCard hasApplication outlined={!setupLeads} note={setupLeads && dayOver ? doneLine : null} />}
          {variant.kind === 'quiet' && !setupLeads && saved.length > 0 && (
            <TaskCard title="Saved roles">
              {saved.map((application) => (
                <NavRow
                  key={application.slug}
                  icon={<CompanyMark name={application.company_name} />}
                  title={application.company_name}
                  detail={application.job_title}
                  to={applicationPath(application.slug)}
                  trailing={<span className={styles.rowAction}>Open</span>}
                />
              ))}
            </TaskCard>
          )}
          {rowsShown.length > 0 && (
            <TaskCard footer={!dayOver && moreLabel && <CardFooterButton label={moreLabel} expanded={planOpen} onClick={() => setPlanOpen(!planOpen)} />}>
              {rowsShown.map((row) => {
                const { item } = row;
                if (row.kind === 'done') return <DoneRow key={item.nudge.id} title={item.title} icon={focusIconKind(item)} />;
                if (item.kind === 'check_in')
                  return <CheckInRow key={item.nudge.id} item={item} to={`${applicationPath(item.nudge.applicationSlug)}/update`} onNotYet={() => checkInNotYet(item)} />;
                return (
                  <TaskRow
                    key={item.nudge.id}
                    item={item}
                    to={applicationPath(item.nudge.applicationSlug)}
                    completeLabel={planButtonLabel(item.nudge)}
                    onComplete={() => complete(item)}
                  />
                );
              })}
            </TaskCard>
          )}
        </div>
        {suggestionsInMain && (late ? <div className={styles.wideOnly}>{suggestionsCard}</div> : suggestionsCard)}
        {sentList && howItWorks && sentList}
      </div>

      <div className={styles.sideCol}>
        <TomorrowCard items={tomorrow} now={now} />
        {/* One column (phone): from the evening, tomorrow's look-ahead comes before the optional suggestions. */}
        {suggestionsInMain && late && <div className={styles.narrowOnly}>{suggestionsCard}</div>}
        <ThisWeekCard later={events.later} now={now} gettingStarted={gettingStarted} skipTomorrow={tomorrow.length > 0} hideGoal={!!goalReached} />
        {/* On a finished day the plan is short, so the week's sent list sits beside it (unless How Nudj works fills this side). */}
        {sentList && !howItWorks && sentList}
        {isWeekEnding(now) && <YourWeekCard />}
        {howItWorks && <HowItWorksCard />}
        {!suggestionsInMain && suggestionsCard}
      </div>
    </div>
  );
}

