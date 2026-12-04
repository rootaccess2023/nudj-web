import { Link } from 'react-router';

import { useOffersDueCount, useToSendCount } from './actions';
import { CheckIcon, SparkleIcon } from './icons';
import { draftsLeft, draftsResetOn, type DraftAllowance } from './kinds';
import styles from './parts.module.css';

/**
 * The free plan's messages a month, near the limit only (from 80%), in the
 * free-plan limit's amber, with a way to Pro. Nothing for Pro, without a limit, or while there are
 * plenty left. `lastOne`: the message just written used the last free one.
 */
export function FreeMessagesLine({ allowance, lastOne = false }: { allowance: DraftAllowance | null; lastOne?: boolean }) {
  if (!allowance?.low) return null;
  const text = !allowance.out
    ? draftsLeft(allowance.left)
    : lastOne
      ? 'That was your last free message this month.'
      : `No free messages left this month. More on ${draftsResetOn(new Date()).replace(' ', '\u00a0')}.`;
  return (
    <p className={styles.freeLine}>
      <SparkleIcon size={16} />
      <span>{text}</span>
      <Link to="/upgrade" className={styles.freeLink}>
        See Pro ›
      </Link>
    </p>
  );
}

export const LOCKED_CHIPS = ['Thank-yous', 'Follow-ups', 'Replies'];

/** A Pro feature a free user can't use yet, in Pro's dark green, leading to Upgrade. */
export function ProCard({ title, body, chips = LOCKED_CHIPS }: { title: string; body: string; chips?: string[] }) {
  return (
    <section className={styles.pro} aria-labelledby="pro-title">
      <span className={styles.proMark}>
        <SparkleIcon size={14} /> NUDJ PRO
      </span>
      <h2 id="pro-title" className={styles.proTitle}>
        {title}
      </h2>
      <p className={styles.proBody}>{body}</p>
      <ul className={styles.chips} aria-label="Includes">
        {chips.map((chip) => (
          <li key={chip} className={styles.chip}>
            <CheckIcon size={14} /> {chip}
          </li>
        ))}
      </ul>
      <Link to="/upgrade" className={`btn ${styles.proButton}`}>
        Try Nudj Pro
      </Link>
    </section>
  );
}

/** "Send today" in green, other deadlines neutral; amber once passed. */
export function Tag({ text, tone = 'plain' }: { text: string; tone?: 'green' | 'plain' | 'amber' }) {
  return <span className={`${styles.tag} ${styles[tone]}`}>{text}</span>;
}

/** The Pro sparkle inside a button that needs Pro. */
export const ProSparkle = () => <SparkleIcon size={16} className={styles.sparkle} />;

const srOnly = { position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap' } as const;

/**
 * The Messages nav item's marker: how many reminders are left to send, or,
 * with none left but an offer still to answer, a dot (offers have their own
 * date, so they aren't part of the count). `className`: the nav's badge.
 */
export function MessagesNavBadge({ className }: { className: string }) {
  const toSend = useToSendCount();
  const offers = useOffersDueCount();
  if (toSend > 0)
    return (
      <span className={className}>
        {toSend}
        <span style={srOnly}> to send</span>
      </span>
    );
  if (!offers) return null;
  return (
    <span className={`${className} ${styles.navDot}`}>
      <span style={srOnly}>{offers === 1 ? 'An offer to answer' : `${offers} offers to answer`}</span>
    </span>
  );
}
