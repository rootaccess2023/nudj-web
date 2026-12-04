import { useState } from 'react';

import { CompanyMark } from '@/components/bits';
import { Dialog } from '@/components/Dialog';
import { ChevronIcon } from '@/components/icons';
import { ChipRadios } from './ChipRadios';
import { clock, FU_TYPES, fuDue, fuNoun, fuSnoozeOptions, PICK_TIMES, pickDays, picked, shortDay, type FollowUpNudge } from './followups';
import { ClockIcon, PenIcon } from './icons';
import { ProSparkle, Tag } from './parts';
import styles from './messages.module.css';

type DraftButton = { label: string; pro: boolean };

/** What to do about one reminder: write it, mark it sent, snooze it, or stop suggesting it. Each action closes the dialog first. */
export function ItemDialog({
  nudge,
  now,
  draft,
  onClose,
  onDraft,
  onMarkSent,
  onSnooze,
  onNotThis,
  onOpenApplication,
}: {
  nudge: FollowUpNudge;
  now: Date;
  draft: DraftButton;
  onClose: () => void;
  onDraft: () => void;
  /** `keyboard`: pressed from the keyboard (focus then goes to the toast's Undo). */
  onMarkSent: (keyboard: boolean) => void;
  onSnooze: () => void;
  /** `keyboard`: as for Mark sent. */
  onNotThis: (keyboard: boolean) => void;
  onOpenApplication: () => void;
}) {
  const then = (action: () => void) => () => {
    onClose();
    action();
  };
  const due = fuDue(nudge, now);
  return (
    <Dialog title={fuNoun(nudge)} onClose={onClose}>
      <div className={styles.who}>
        <CompanyMark name={nudge.company_name} />
        <span className="row-main">
          <span className="row-title">{nudge.job_title}</span>
          <span className="row-sub">{nudge.company_name}</span>
        </span>
      </div>
      <p className={styles.detail}>{nudge.detail}</p>
      <Tag text={due.text} tone={due.warn ? 'green' : 'plain'} />
      <p className={styles.tip}>{FU_TYPES[nudge.type].tip}</p>
      <div className={styles.stack}>
        <button
          type="button"
          className="btn btn-primary"
          onClick={(e) => {
            const keyboard = e.detail === 0;
            onClose();
            onMarkSent(keyboard);
          }}>
          Mark sent
        </button>
        <button type="button" className="btn btn-secondary" onClick={then(onDraft)}>
          {draft.pro ? <ProSparkle /> : <PenIcon size={18} />} {draft.label}
        </button>
        <div className={styles.textPair}>
          <button type="button" className="btn-link" onClick={then(onSnooze)}>
            Snooze
          </button>
          {nudge.type === 'follow_up_suggestion' && (
            <button
              type="button"
              className="btn-link"
              onClick={(e) => {
                const keyboard = e.detail === 0;
                onClose();
                onNotThis(keyboard);
              }}>
              Not this one
            </button>
          )}
        </div>
        <button type="button" className="btn-link" onClick={then(onOpenApplication)}>
          Open application
        </button>
      </div>
    </Dialog>
  );
}

/**
 * Snooze: the presets (a thank-you stays within today), then for the others
 * "Pick a date and time": the next 14 days and 4 times, never past a
 * post-interview follow-up's due date.
 */
export function SnoozeDialog({ nudge, onSnooze, onClose }: { nudge: FollowUpNudge; onSnooze: (until: Date) => void; onClose: () => void }) {
  const [now] = useState(() => new Date());
  const { options, canPick, limit, note } = fuSnoozeOptions(nudge, now);
  const days = pickDays(now, limit);
  const [picking, setPicking] = useState(false);
  const [moreDays, setMoreDays] = useState(false);
  const [day, setDay] = useState<Date | null>(days[0] ?? null);
  const [time, setTime] = useState<[number, number]>(PICK_TIMES[0]);
  const until = day ? picked(day, time, limit) : null;
  const shownDays = moreDays ? days : days.slice(0, WEEK);
  const choose = (d: Date) => {
    onClose();
    onSnooze(d);
  };

  return (
    <Dialog title="Snooze" onClose={onClose}>
      <p className="muted" style={{ margin: 0 }}>{fuNoun(nudge)}</p>
      <div className="card">
        {options.map((o) => (
          <button key={o.label} type="button" className={`row ${styles.preset}`} onClick={() => choose(o.until)}>
            <ClockIcon size={18} className={styles.presetIcon} />
            <span className="row-main">
              <span className="row-title">{o.label}</span>
              <span className="row-sub">{o.sub}</span>
            </span>
            <ChevronIcon className="chev" />
          </button>
        ))}
        {canPick && !picking && days.length > 0 && (
          <button type="button" className={`row ${styles.preset}`} aria-expanded={false} onClick={() => setPicking(true)}>
            <ClockIcon size={18} className={styles.presetIcon} />
            <span className="row-main">
              <span className="row-title">Pick a date and time</span>
            </span>
            <ChevronIcon className="chev" />
          </button>
        )}
      </div>
      {note && <p className={styles.note}>{note}</p>}
      {picking && (
        <section className={styles.stack} aria-labelledby="pick-title">
          <h3 id="pick-title" className={styles.pickTitle}>Pick a date and time</h3>
          <div>
            <p className={styles.question}>Day</p>
            <ChipRadios
              label="Day"
              options={shownDays.map((d) => ({ value: d, label: shortDay(d) }))}
              value={day}
              same={(a, b) => +a === +b}
              onChange={setDay}
            />
            {days.length > WEEK && (
              <button type="button" className="btn-link" onClick={() => setMoreDays(!moreDays)}>
                {moreDays ? 'Fewer days' : 'Later days'}
              </button>
            )}
          </div>
          <div>
            <p className={styles.question}>Time</p>
            <ChipRadios
              label="Time"
              options={PICK_TIMES.map((t) => {
                const sample = new Date(now);
                sample.setHours(t[0], t[1], 0, 0);
                return { value: t, label: clock(sample), disabled: !!day && !picked(day, t, limit) };
              })}
              value={time}
              onChange={setTime}
              className={styles.timeChips}
            />
          </div>
          <button type="button" className={`btn btn-primary ${styles.pickGo}`} disabled={!until} onClick={() => until && choose(until)}>
            {until ? `Snooze until ${shortDay(until)}, ${clock(until)}` : 'Pick an earlier time'}
          </button>
        </section>
      )}
    </Dialog>
  );
}

/** Day chips shown at first; the rest behind "Later days". */
const WEEK = 7;
