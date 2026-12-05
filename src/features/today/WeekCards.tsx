import { Link } from 'react-router';

import { CompanyMark } from '@/components/bits';
import { ChevronIcon } from '@/components/icons';
import type { UpcomingEvent } from '@/types/dashboard';
import { useSearchWeeks, useWeeklyGoalProgress, type WeeklyGoalProgress } from './api';
import { formatWeekdayDay, parseDate, relativeDay } from './dates';
import { EVENT_ICONS, type TomorrowItem } from './plan';
import { NavRow, TaskCard } from './Rows';
import { weekEvents, weekGoalLine, weekNumbers } from './today';
import { ToolIcon, type ToolIconKind } from './ToolIcon';
import styles from './today.module.css';

/**
 * THIS WEEK: the weekly goal (facts only; opens Weekly goal), then the next two
 * events after today (interviews open Interviews, the rest their application).
 * Hidden until there's something to show.
 */
export function ThisWeekCard({
  later,
  now,
  gettingStarted,
  skipTomorrow = false,
  hideGoal = false,
}: {
  later: UpcomingEvent[];
  now: Date;
  gettingStarted: boolean;
  skipTomorrow?: boolean;
  /** The goal-reached card already says it. */
  hideGoal?: boolean;
}) {
  const goal = useWeeklyGoalProgress().data;
  const events = weekEvents(later, now, 2, skipTomorrow);
  // The goal row once a goal is set (or as a prompt once Get started is finished); none while the search is paused.
  const showGoal = !hideGoal && !!goal && !goal.paused_by_search && (goal.set || !gettingStarted);
  const line =
    goal && showGoal
      ? weekGoalLine({ set: goal.set, paused: goal.paused, pausedBySearch: !!goal.paused_by_search, sent: goal.sent.length, target: goal.target, now })
      : null;

  if (!line && events.length === 0) return null;
  return (
    <TaskCard title="This week">
      {line && (
        <NavRow
          icon={<ToolIcon kind="goal" />}
          title={line.title}
          detail={line.detail}
          to="/tools/weekly-goal"
          trailing={
            goal?.set && goal.target && !goal.paused ? (
              <>
                <GoalDots sent={goal.sent.length} target={goal.target} />
                <ChevronIcon className="chev" />
              </>
            ) : undefined
          }
        />
      )}
      {events.map((row) => (
        <NavRow
          key={row.key}
          icon={<ToolIcon kind={EVENT_ICONS[row.event.type]} />}
          title={row.title}
          detail={row.when}
          to={row.event.type === 'interview_scheduled' ? '/tools/interviews' : `/applications/${row.event.job_application_slug}`}
        />
      ))}
    </TaskCard>
  );
}

/** YOUR WEEK (Friday to Sunday): sent, replies and interviews, with the change since last week. */
export function YourWeekCard() {
  const { data } = useSearchWeeks(true);
  const numbers = weekNumbers(data?.weeks);
  if (!numbers) return null;
  return (
    <TaskCard title="Your week">
      <div className={styles.numbers}>
        {numbers.map((number) => (
          <div key={number.key} className={styles.number}>
            <span className={styles.value}>{number.value}</span>
            <span className={styles.numberLabel}>{number.label}</span>
            <span className={`${styles.change} ${number.up ? styles.changeUp : ''}`}>{number.change}</span>
          </div>
        ))}
      </div>
    </TaskCard>
  );
}

/** TOMORROW · Wed 18: the evening's look at tomorrow. Each row opens its application. */
export function TomorrowCard({ items, now }: { items: TomorrowItem[]; now: Date }) {
  if (items.length === 0) return null;
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return (
    <TaskCard title="Tomorrow" aside={formatWeekdayDay(tomorrow)} caption="Ticking these tonight counts for tomorrow.">
      {items.map((item) => (
        <NavRow key={item.key} icon={<ToolIcon kind={item.icon} />} title={item.title} detail={item.time ?? 'Any time'} to={`/applications/${item.applicationSlug}`} />
      ))}
    </TaskCard>
  );
}

/** One dot per application in the week's goal, filled as they're sent (decoration: the row says the numbers). */
export function GoalDots({ sent, target, large = false }: { sent: number; target: number; large?: boolean }) {
  if (target > 10) return null;
  return (
    <span className={`${styles.dots} ${large ? styles.dotsLarge : ''}`} aria-hidden="true">
      {Array.from({ length: target }, (_, index) => (
        <span key={index} className={`${styles.goalDot} ${index < sent ? styles.goalDotOn : ''}`} />
      ))}
    </span>
  );
}

/** The week's goal reached: a small celebration in place of the done strip. */
export function GoalReachedCard({ sent, target }: { sent: number; target: number }) {
  return (
    <section className={styles.goalCard} aria-labelledby="goal-reached">
      <span className={styles.goalFlag} aria-hidden="true">
        <ToolIcon kind="goal" size={48} surface="green" />
      </span>
      <span className={styles.goalText}>
        <span className={styles.goalEyebrow}>
          <span aria-hidden="true">★ </span>
          Nice work
        </span>
        <h3 id="goal-reached" className={styles.doneStripTitle}>
          Goal reached for the week
        </h3>
        <span className={styles.doneStripLine}>
          {sent} of {target} sent. Anything more is a bonus.
        </span>
        <GoalDots sent={sent} target={target} large />
      </span>
      <Link to="/tools/weekly-goal" className={styles.goalLink}>
        Adjust goal
      </Link>
    </section>
  );
}

// Icons, not numbers, so only Get started reads as steps to take.
const HOW_STEPS: { icon: ToolIconKind; title: string; detail: string }[] = [
  { icon: 'note', title: 'Add the jobs you apply for', detail: 'A company and role is enough to start.' },
  { icon: 'followup', title: 'Nudj plans what comes next', detail: 'Follow-ups, interview prep and deadlines land here on Today.' },
  { icon: 'checkin', title: 'Do one thing a day', detail: 'Tick it off and keep a steady pace towards your weekly goal.' },
];

/** For a new account, beside Get started: how Nudj works, in three steps. */
export function HowItWorksCard() {
  return (
    <section className={styles.section} aria-labelledby="how-it-works">
      <div className={styles.sectionHead}>
        <h2 id="how-it-works" className={styles.sectionTitle}>
          How Nudj works
        </h2>
      </div>
      <ul className={`${styles.card} ${styles.how}`}>
        {HOW_STEPS.map((step) => (
          <li key={step.title} className={styles.howStep}>
            <ToolIcon kind={step.icon} size={36} />
            <span className={styles.rowText}>
              <span className={styles.rowTitle}>{step.title}</span>
              <span className={styles.rowReason}>{step.detail}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

const SENT_SHOWN = 5;

/** On a day that's done: what went out this week, newest first (each opens its application). */
export function SentThisWeekCard({ sent, now }: { sent: WeeklyGoalProgress['sent']; now: Date }) {
  if (sent.length === 0) return null;
  const more = sent.length - SENT_SHOWN;
  return (
    <TaskCard title="Sent this week" caption={more > 0 ? `And ${more} more this week.` : undefined}>
      {sent.slice(0, SENT_SHOWN).map((application) => {
        const at = parseDate(application.applied_at);
        const day = at ? relativeDay(at, now) : null;
        return (
          <NavRow
            key={application.slug}
            icon={<CompanyMark name={application.company_name} />}
            title={application.company_name}
            detail={[application.job_title, day && `${day.charAt(0).toUpperCase()}${day.slice(1)}`].filter(Boolean).join(' · ')}
            to={`/applications/${application.slug}`}
          />
        );
      })}
    </TaskCard>
  );
}
