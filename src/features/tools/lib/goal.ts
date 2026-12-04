
import { DEFAULT_WEEKLY_GOAL, type GoalApplication, type GoalWeekSummary, type WeeklyGoalProgress } from '../types';

/**
 * The Weekly goal tool's words: pace, headlines, labels and dates. Pure, so
 * the tile, the screen and the Debug previews say the same thing.
 */

export const GOAL_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export type GoalTone = 'green' | 'amber' | 'muted';

export type GoalSummary = {
  n: number;
  left: number;
  hit: boolean;
  headline: string;
  pace: string;
  tone: GoalTone;
  short: string;
  recap: string | null;
  dayLabel: string;
  /** The tone's colour on white. */
  fg: string;
};

/** Headline and pace line from what's been sent. `today`: 0 = Monday … 6 = Sunday. */
export function goalSummary({
  sent: n,
  target,
  today,
  paused,
  lastWeek = null,
  firstWeek = false,
}: {
  sent: number;
  target: number;
  today: number;
  paused: boolean;
  lastWeek?: number | null;
  /** The goal was set this week: it can't be behind yet. */
  firstWeek?: boolean;
}): GoalSummary {
  const left = Math.max(0, target - n);
  const daysLeft = 7 - today;
  // On pace: at least the goal's share for the days gone (today included).
  const expected = Math.floor((target * (today + 1)) / 7);
  const hit = n >= target;
  const days = `${daysLeft} ${daysLeft === 1 ? 'day' : 'days'}`;

  let headline = `${n} of ${target} sent`;
  let pace: string;
  let tone: GoalTone = 'muted';
  if (hit) {
    // The card below says the rest (anything extra counts, no nudges until Monday).
    pace = n > target ? `${n - target} more than your goal.` : 'Every slot filled.';
    tone = 'green';
  } else if (paused) {
    headline = `${n} sent this week`;
    pace = `Goal paused at ${target} a week.`;
  } else if (n === 0 && today === 0) {
    headline = `0 of ${target}`;
    pace = `A fresh week. ${target} to go, 7 days to do it.`;
  } else if (today === 6) {
    // The day line already says it's the last day.
    pace = `${left} more to reach your goal.`;
    tone = 'amber';
  } else if (firstWeek) {
    // Set part-way through the week: no "behind" for days before it existed.
    pace = `Fresh start · ${left} to go by Sunday`;
  } else if (n >= expected) {
    // The day line above already says how many days are left.
    pace = `On pace · ${left} to go`;
    tone = 'green';
  } else {
    pace = 'A little behind. One today puts you back on pace.';
    tone = 'amber';
  }

  const short = hit
    ? n > target
      ? `${n} sent · ${n - target} over your goal`
      : 'Goal reached this week'
    : paused
      ? `Paused · ${n} sent this week`
      : `${n} of ${target} sent · ${left} to go${today === 6 ? ' today' : ' by Sunday'}`;
  const recap = lastWeek === null ? null : weekRecap(lastWeek, target).text;

  return {
    n,
    left,
    hit,
    headline,
    pace,
    tone,
    short,
    recap,
    dayLabel: today === 6 ? 'Sunday · last day' : `${GOAL_DAYS[today]} · ${days} left`,
    fg: { green: 'var(--primary-dark)', amber: 'var(--warning-text)', muted: 'var(--text-2)' }[tone],
  };
}

/** Monday's look back: "Last week: 5 of 5. Goal reached." or "Last week: 3 of 5. A new week, a clean slate." */
export function weekRecap(count: number, goal: number) {
  const reached = count >= goal;
  return {
    text: `Last week: ${count} of ${goal}. ${reached ? 'Goal reached.' : 'A new week, a clean slate.'}`,
    reached,
  };
}

/** What the tile and the hero need to know about the goal. */
export type GoalState = {
  /** False until a goal has been picked. */
  set: boolean;
  sent: number;
  target: number;
  today: number;
  paused: boolean;
  offline: boolean;
  /** The goal started this week (last week had none), so it's never behind yet. */
  firstWeek: boolean;
};

/** The API's progress as a GoalState. Before a goal is set, the scene uses the default pace's trail. */
export function goalState(progress: WeeklyGoalProgress, offline: boolean): GoalState {
  return {
    set: progress.set,
    sent: progress.sent.length,
    target: progress.target ?? DEFAULT_WEEKLY_GOAL.target,
    today: progress.today_index,
    paused: progress.paused,
    offline,
    firstWeek: progress.last_week === null || progress.last_week.goal === null,
  };
}

/** goalSummary for a GoalState (last week only matters on the screen). */
export function summaryFor(state: GoalState, lastWeek: number | null = null): GoalSummary {
  return goalSummary({ sent: state.sent, target: state.target, today: state.today, paused: state.paused, lastWeek, firstWeek: state.firstWeek });
}

const CHIP_TEXT = '#1F4A3C';

/** The Tools tile's chip (top left) and status word (under the count). */
export function tileLabels(state: GoalState, summary: GoalSummary) {
  const daysLeft = 7 - state.today;
  const chip = !state.set
    ? { text: 'NEW', color: CHIP_TEXT }
    : state.offline
      ? { text: 'OFFLINE', color: CHIP_TEXT }
      : summary.hit
        ? { text: 'DONE THIS WEEK', color: '#7A5300' }
        : state.paused
          ? { text: 'PAUSED', color: CHIP_TEXT }
          : state.today === 6
            ? { text: 'LAST DAY', color: CHIP_TEXT }
            : { text: `${GOAL_DAYS[state.today].toUpperCase()} · ${daysLeft} ${daysLeft === 1 ? 'DAY' : 'DAYS'} LEFT`, color: CHIP_TEXT };

  const white = 'rgba(255,255,255,0.85)';
  const status = !state.set
    ? { text: 'Pick a pace you can keep', color: white }
    : summary.hit
      ? summary.n > state.target
        ? { text: `+${summary.n - state.target} extra`, color: '#FFE7A3' }
        : { text: 'reached', color: '#FFE7A3' }
      : state.paused
        ? { text: 'paused', color: white }
        : summary.tone === 'green'
          ? { text: 'sent · on pace', color: '#C2F2DA' }
          : summary.tone === 'amber'
            ? // White: the words say it, and amber is kept for the free-plan limit and drafts.
              { text: 'sent · behind', color: white }
            : { text: 'sent', color: white };

  return { chip, status };
}

/** The hero's day line and the pace line's colour (Weekly goal screen). */
export function heroLabels(state: GoalState, summary: GoalSummary) {
  const dayLine = summary.hit ? 'Done this week' : state.paused ? 'Paused' : summary.dayLabel;
  // Behind and the last day stay white: the words say it, without a warning colour on the mountain.
  const paceColor = summary.hit ? '#FFE7A3' : summary.tone === 'green' ? '#C9F5DF' : 'rgba(255,255,255,0.85)';
  return { dayLine, paceColor };
}

/** The toast after Mark applied, from the count before it: "Intercom counted · 3 of 5". `reached` when this one completes the goal. */
export function markedAppliedToast(before: number, target: number, company: string) {
  const after = before + 1;
  const reached = before < target && after >= target;
  return { message: reached ? `${company} counted · goal reached, ${after} of ${target}` : `${company} counted · ${after} of ${target}`, reached };
}

/**
 * Under the history chart, what the weeks add up to:
 * - a streak of weeks at the goal ("3 weeks in a row at your goal")
 * - never reached: what you usually send, and a goal that fits (`suggest`)
 * - otherwise how many weeks reached it, and the best
 */
export function historyInsight(history: GoalWeekSummary[], target: number | null): { text: string; suggest: number | null } | null {
  if (history.length === 0) return null;
  const withGoal = history.filter((week) => week.goal !== null);
  const reachedWeek = (week: GoalWeekSummary) => week.goal !== null && week.count >= week.goal;
  const best = Math.max(...history.map((week) => week.count));

  let streak = 0;
  for (let i = history.length - 1; i >= 0 && reachedWeek(history[i]); i--) streak += 1;
  if (streak >= 2) return { text: `${streak} weeks in a row at your goal. Your best was ${best}.`, suggest: null };

  const reached = withGoal.filter(reachedWeek).length;
  if (target !== null && withGoal.length >= 2 && reached === 0) {
    // The biggest named pace you've actually managed (at least the smallest one).
    const suggest = [8, 5, 3, 2].find((pace) => pace <= Math.max(best, 2)) ?? 2;
    const counts = withGoal.map((week) => week.count);
    const lo = Math.min(...counts);
    const hi = Math.max(...counts);
    const usual = lo === hi ? `about ${lo}` : `${lo}–${hi}`;
    if (suggest < target) return { text: `You usually send ${usual} a week. A goal of ${suggest} might suit you better.`, suggest };
  }

  // One week with no goal set: what was sent, not "You didn't reach your goal".
  if (history.length === 1 && withGoal.length === 0) {
    const { count } = history[0];
    return { text: `You sent ${count} ${count === 1 ? 'application' : 'applications'} last week.`, suggest: null };
  }
  // Not reached yet, and the suggestion kept or not offered: no "0 of 6", just the best week.
  if (reached === 0 && history.length > 1) return { text: best > 0 ? `Your best week so far: ${best}.` : 'No weeks counted yet.', suggest: null };
  const weeks = history.length === 1 ? 'last week' : `the past ${history.length} weeks`;
  const text =
    history.length === 1
      ? reached
        ? 'You reached your goal last week.'
        : "You didn't reach your goal last week."
      : `You reached your goal ${reached} of ${weeks}.`;
  return { text: best > 0 ? `${text} Your best was ${best}.` : text, suggest: null };
}

/** A past week's pill: "Goal reached", "Goal reached · +1" (green) or "1 short of the goal" (grey). Null without a goal. */
export function weekResult(count: number, goal: number | null): { text: string; reached: boolean } | null {
  if (goal === null) return null;
  if (count >= goal) return { text: count > goal ? `Goal reached · +${count - goal}` : 'Goal reached', reached: true };
  return { text: `${goal - count} short of the goal`, reached: false };
}

// --- Dates ------------------------------------------------------------------------

/** "2026-11-02" as a local date (midnight). */
export function parseDay(value: string): Date {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day);
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

/** A local date as "YYYY-MM-DD". */
export function dayKey(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** 0 = Monday … 6 = Sunday. */
const weekdayIndex = (date: Date) => (date.getDay() + 6) % 7;

/** "Mon 2 – Sun 8 Nov", or "Mon 26 Oct – Sun 1 Nov" across months. */
export function weekRangeLabel(weekStart: string): string {
  const start = parseDay(weekStart);
  const end = addDays(start, 6);
  const startMonth = start.getMonth() === end.getMonth() ? '' : ` ${MONTHS[start.getMonth()]}`;
  return `Mon ${start.getDate()}${startMonth} – Sun ${end.getDate()} ${MONTHS[end.getMonth()]}`;
}

/** "12 Oct". */
export function shortDate(date: Date): string {
  return `${date.getDate()} ${MONTHS[date.getMonth()]}`;
}

/** "Fri 16". */
export function dayAndDate(date: Date): string {
  return `${GOAL_DAYS[weekdayIndex(date)]} ${date.getDate()}`;
}

/** The weekday ("Fri") an ISO time falls on, on this phone. */
export function weekdayOf(iso: string): string {
  return GOAL_DAYS[weekdayIndex(new Date(iso))];
}

/** How many applications were sent on each day of the week (Monday first), by this phone's calendar. */
export function sentPerDay(sent: Pick<GoalApplication, 'applied_at'>[], weekStart: string): number[] {
  const start = parseDay(weekStart).getTime();
  const counts = [0, 0, 0, 0, 0, 0, 0];
  for (const application of sent) {
    const at = new Date(application.applied_at);
    const day = new Date(at.getFullYear(), at.getMonth(), at.getDate()).getTime();
    const index = Math.round((day - start) / 86_400_000);
    if (index >= 0 && index < 7) counts[index] += 1;
  }
  return counts;
}
