import { GiftIcon, PlusIcon } from '@/components/icons';
import {
  dayAndTime, DETAIL_DEBRIEF, prepButton, reminderLabel, shortDay, STEP_BUTTON,
  type DetailDebrief, type NextCard as Model, type TimelineIcon,
} from './model';
import { BellIcon, CheckIcon, KindTile, radioKeys } from './ui';
import styles from './applications.module.css';

export type NextCardActions = {
  onContinuePrep: () => void;
  onReady: () => void;
  ready: boolean;
  onDebrief: (answer: DetailDebrief) => void;
  debriefed: DetailDebrief | null;
  onReviewOffer: () => void;
  onAddDeadline: () => void;
  onAskForTime: () => void;
  onKeepWaiting: () => void;
  onCloseIt: () => void;
  onChangeReminder: () => void;
  onFinishStep: () => void;
  onFollowedUp: () => void;
  onRemindOn: (at: Date) => void;
  onApplied: () => void;
  onOpenJobPost: (() => void) | null;
  onThankYou: () => void;
  onJoinCall: (() => void) | null;
  onOpenNotes: () => void;
  onReopen: () => void;
  /** Closed after a rejection: write back to them ("Reply to Chris"). */
  reply: { label: string; onClick: () => void } | null;
};

function cardIcon(card: Model): TimelineIcon {
  switch (card.kind) {
    case 'soon': case 'prep': case 'after': return 'interview';
    case 'offer': return 'offer';
    case 'quiet': return 'ghosted';
    case 'step': return card.action === 'submit' ? 'assessment' : card.action === 'follow_up' ? 'followup' : 'note';
    case 'draft': return 'search';
    case 'early': case 'waiting': return 'followup';
    case 'closed': return card.stage === 'rejected' ? 'closed' : 'withdrawn';
  }
}

const Primary = ({ label, onClick }: { label: string; onClick: () => void }) => (
  <button type="button" className="btn btn-primary" onClick={onClick}>{label}</button>
);
const TextLink = ({ label, onClick, title }: { label: string; onClick: () => void; title?: string }) => (
  <button type="button" className={`btn-link ${styles.textLink}`} onClick={onClick} title={title}>{label}</button>
);

/** Next: the one thing to do about this application (nextCardState). Mint, or grey while quiet or closed. */
export function NextCard({ card, actions, also, nextRound = null, onOpenAlso }: {
  card: Model;
  actions: NextCardActions;
  also: { text: string; overdue: boolean } | null;
  /** Another interview booked after this one. */
  nextRound?: Date | null;
  onOpenAlso: () => void;
}) {
  const quiet = card.kind === 'quiet' || card.kind === 'closed';
  const overdue = card.kind === 'step' && card.overdue;
  const offer = card.kind === 'offer';
  const tile = (size: number) =>
    offer ? (
      <span className={styles.offerTile} style={{ width: size, height: size, borderRadius: size * 0.3 }}><GiftIcon size={Math.round(size * 0.5)} /></span>
    ) : (
      <KindTile kind={cardIcon(card)} size={size} className={styles.cardTile} />
    );
  return (
    <section className={`${styles.next} ${quiet ? styles.nextQuiet : ''} ${offer ? styles.nextOffer : ''} ${overdue ? styles.nextOverdue : ''}`} aria-labelledby="next-title">
      <div className={styles.nextHead}>
        <span className={styles.bigTile}>{tile(48)}</span>
        <div className={styles.nextText}>
          <span className={`${styles.eyebrow} ${overdue ? styles.eyebrowOverdue : ''}`}>
            <span className={styles.smallTile}>{tile(24)}</span>
            {card.eyebrow}
          </span>
          <h2 id="next-title" className={styles.nextTitle}>{card.title}</h2>
          <p className={styles.nextSub}>{card.sub}</p>
          <div className={styles.nextBody}>
            <Body card={card} actions={actions} />
            {nextRound && <p className={styles.nextSub} style={{ fontSize: 14 }}>Next round: <strong>{dayAndTime(nextRound)}</strong></p>}
          </div>
        </div>
      </div>
      {also && (
        <button type="button" className={styles.also} onClick={onOpenAlso}>
          <span className={`${styles.alsoDot} ${also.overdue ? styles.alsoDotOverdue : ''}`} />
          <span style={{ flex: 1 }}>{also.text}</span>
          <span aria-hidden="true">›</span>
        </button>
      )}
    </section>
  );
}

function Body({ card, actions }: { card: Model; actions: NextCardActions }) {
  switch (card.kind) {
    case 'soon':
      return (
        <>
          {card.prep && card.prep.total > 0 && <Progress prep={card.prep} ready={actions.ready} />}
          <div className={styles.actions}>
            {actions.onJoinCall ? (
              <>
                <Primary label="Join video call" onClick={actions.onJoinCall} />
                <TextLink label="Open notes" onClick={actions.onOpenNotes} />
              </>
            ) : (
              <Primary label="Open notes" onClick={actions.onOpenNotes} />
            )}
          </div>
        </>
      );
    case 'prep':
      return (
        <>
          {card.prep && card.prep.total > 0 && <Progress prep={card.prep} ready={actions.ready} />}
          <div className={styles.actions}>
            <Primary label={prepButton(card.prep, actions.ready)} onClick={actions.onContinuePrep} />
            {actions.ready ? (
              <span className={styles.readyChip}><CheckIcon size={16} /> Ready</span>
            ) : (
              <TextLink label="I’m ready" onClick={actions.onReady} title="Marks your prep for this interview ready" />
            )}
          </div>
        </>
      );
    case 'after': {
      const picked = DETAIL_DEBRIEF.find((o) => o.key === actions.debriefed);
      return (
        <>
          <div className={styles.toggles} role="radiogroup" aria-label="How did it go?" onKeyDown={(e) => radioKeys(e, false)}>
            {DETAIL_DEBRIEF.map((option, i) => (
              <button
                key={option.key}
                type="button"
                role="radio"
                aria-checked={option.key === actions.debriefed}
                tabIndex={option.key === actions.debriefed || (!actions.debriefed && i === 0) ? 0 : -1}
                className={styles.toggle}
                disabled={!!actions.debriefed}
                onClick={() => actions.onDebrief(option.key)}>
                {option.label}
              </button>
            ))}
          </div>
          {picked && <p className={styles.advice} aria-live="polite">{picked.advice}</p>}
        </>
      );
    }
    case 'offer':
      return (
        <div className={styles.actions}>
          <Primary label="Review offer" onClick={actions.onReviewOffer} />
          {card.deadline ? <TextLink label="Need more time?" onClick={actions.onAskForTime} /> : <TextLink label="Add the deadline" onClick={actions.onAddDeadline} />}
        </div>
      );
    case 'quiet':
      return (
        <div className={styles.actions}>
          <Primary label="I’ve followed up" onClick={actions.onFollowedUp} />
          <TextLink label="Close it" onClick={actions.onCloseIt} />
          <TextLink label="Keep waiting" onClick={actions.onKeepWaiting} />
        </div>
      );
    case 'early':
      return <ReminderRow reminder={card.reminder} suggest={card.suggest} actions={actions} />;
    case 'step':
      return (
        <div className={styles.actions}>
          <Primary label={STEP_BUTTON[card.action]} onClick={actions.onFinishStep} />
          {card.draft ? <TextLink label="I’ve applied" onClick={actions.onApplied} /> : <TextLink label="Change date" onClick={actions.onChangeReminder} />}
        </div>
      );
    case 'draft':
      return (
        <div className={styles.actions}>
          <Primary label="I’ve applied" onClick={actions.onApplied} />
          {actions.onOpenJobPost && <TextLink label="Open job post" onClick={actions.onOpenJobPost} />}
        </div>
      );
    case 'waiting':
      if (card.ask === 'thank_you') return <div className={styles.actions}><Primary label="I sent it" onClick={actions.onThankYou} /></div>;
      if (card.ask === 'check_in') {
        return (
          <div className={styles.actions}>
            <Primary label="I’ve followed up" onClick={actions.onFollowedUp} />
            <TextLink label="Close it" onClick={actions.onCloseIt} />
          </div>
        );
      }
      return <ReminderRow reminder={card.reminder} suggest={card.suggest} actions={actions} />;
    case 'closed':
      return (
        <>
          <p className={styles.nextSub}>{card.body}</p>
          <div className={styles.actions}>
            {actions.reply ? (
              <>
                <Primary label={actions.reply.label} onClick={actions.reply.onClick} />
                <TextLink label="Reopen" onClick={actions.onReopen} />
              </>
            ) : (
              <Primary label="Reopen" onClick={actions.onReopen} />
            )}
          </div>
        </>
      );
  }
}

/** The reminder: set (with Change), or one click for the day the card suggests. */
function ReminderRow({ reminder, suggest, actions }: { reminder: Date | null; suggest: Date | null; actions: NextCardActions }) {
  if (!reminder && suggest) {
    return (
      <button type="button" className={styles.whiteRow} onClick={() => actions.onRemindOn(suggest)} title="Sets a reminder for that morning">
        <BellIcon size={18} />
        <span style={{ flex: 1, fontWeight: 600 }}>Remind me {shortDay(suggest)}</span>
        <PlusIcon size={18} />
      </button>
    );
  }
  return (
    <div className={styles.whiteRow}>
      <BellIcon size={18} />
      <span style={{ flex: 1 }}>{reminder ? <>Reminder: <strong>{reminderLabel(reminder)}</strong></> : 'No reminder set'}</span>
      <TextLink label={reminder ? 'Change' : 'Set'} onClick={actions.onChangeReminder} />
    </div>
  );
}

function Progress({ prep, ready }: { prep: { done: number; total: number }; ready: boolean }) {
  const all = ready || prep.done >= prep.total;
  return (
    <div className={styles.progress}>
      <div className={styles.track} role="progressbar" aria-valuemin={0} aria-valuemax={prep.total} aria-valuenow={all ? prep.total : prep.done}>
        <div className={styles.fill} style={{ width: `${all ? 100 : Math.round((prep.done / prep.total) * 100)}%` }} />
      </div>
      <span className={styles.progressLabel}>{all ? 'Ready' : `${prep.done} of ${prep.total}`}</span>
    </div>
  );
}
