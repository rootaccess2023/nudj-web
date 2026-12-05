import { useRef, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router';

import { ApiError } from '@/api/client';
import { Dialog } from '@/components/Dialog';
import { focusFirstInvalid } from '@/components/forms';
import { useTitle } from '@/components/useTitle';
import { errorMessage, patchApplication, postUpdate, undoUpdate, useRefresh } from './data';
import { fromInput, TargetState, toLocalInput, useDiscard, useTarget } from './dialog';
import { formatDateTime, ivTime, parseDate, type Application } from './model';
import { showToast } from './toast';
import { DateWords, radioKeys, SheetContext } from './ui';
import styles from './applications.module.css';

const MAX_TEXT = 200;
const FOLLOW_UP = /follow[\s-]?up/i;
const REPLY = /offer|reply|respond|decide|deadline/i;
const QUICK_PICKS = [
  { label: 'Tomorrow', days: 1 },
  { label: 'In 3 days', days: 3 },
  { label: 'Next week', days: 7 },
] as const;

function daysFromNowAt9(days: number): Date {
  const d = new Date();
  d.setDate(d.getDate() + days);
  d.setHours(9, 0, 0, 0);
  return d;
}

/**
 * Sets, changes or completes the application's reminder: its next action and
 * when it's due, which drive Today. `?preset=follow_up` plans a follow-up.
 */
export function ReminderDialog() {
  const { query, close } = useTarget();
  const [params] = useSearchParams();
  const followUp = params.get('preset') === 'follow_up';
  const deadline = params.get('preset') === 'deadline';
  const [dirty, setDirty] = useState(false);
  const discard = useDiscard(dirty, close, 'Discard this reminder?', 'Your changes won’t be saved.');
  const title = followUp ? 'Plan follow-up' : deadline ? 'Offer deadline' : 'Reminder';
  useTitle(title);
  return (
    <>
      <Dialog title={title} onClose={discard.requestClose}>
        <TargetState query={query} archivedMessage="Archived applications are read-only, so reminders can’t be set.">
          {(application) => <ReminderForm application={application} followUp={followUp} deadline={deadline} onDirty={() => setDirty(true)} close={close} />}
        </TargetState>
      </Dialog>
      {discard.confirm}
    </>
  );
}

function ReminderForm({ application, followUp, deadline, onDirty, close }: {
  application: Application;
  followUp: boolean;
  deadline: boolean;
  onDirty: () => void;
  close: () => void;
}) {
  const [openedAt] = useState(Date.now);
  const refresh = useRefresh();
  const current = application.next_action ?? '';
  const currentAt = parseDate(application.next_action_at);
  // Planning a follow-up over an unrelated reminder replaces it (one per application).
  const replacing = (followUp && !!current && !FOLLOW_UP.test(current)) || (deadline && !!current && !REPLY.test(current));
  const editingCurrent = !!current && !replacing;
  const [text, setText] = useState(() =>
    editingCurrent ? current : followUp ? `Follow up with ${application.company_name}` : deadline ? `Reply to the ${application.company_name} offer` : '',
  );
  const [when, setWhen] = useState(() => toLocalInput(editingCurrent ? currentAt : followUp ? daysFromNowAt9(1) : null));
  const [errors, setErrors] = useState<{ text?: string; when?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSavingState] = useState<'save' | 'done' | 'remove' | null>(null);
  const inFlight = useRef(false);
  const formRef = useRef<HTMLFormElement>(null);
  const setSaving = (next: typeof saving) => {
    inFlight.current = next !== null;
    setSavingState(next);
  };

  /** Saves, closes, and toasts; when `work` returns an undo, the toast offers it. */
  async function run(kind: 'save' | 'done' | 'remove', work: () => Promise<unknown>, message?: string) {
    if (inFlight.current) return;
    setSaving(kind);
    setFormError(null);
    try {
      const undo = await work();
      refresh();
      close();
      if (message) {
        showToast({
          message,
          action:
            typeof undo === 'function'
              ? { label: 'Undo', onPress: () => (undo as () => Promise<unknown>)().then(refresh, (e) => showToast({ message: errorMessage(e), tone: 'error' })) }
              : undefined,
        });
      }
    } catch (e) {
      const field = e instanceof ApiError ? (e.fieldErrors.next_action?.[0] ?? e.fieldErrors.next_action_at?.[0]) : null;
      setFormError(field ?? errorMessage(e));
      setSaving(null);
    }
  }

  function save(e: FormEvent) {
    e.preventDefault();
    const trimmed = text.trim();
    const date = fromInput(when);
    const next = {
      text: !trimmed ? 'Say what to do' : trimmed.length > MAX_TEXT ? `Keep it under ${MAX_TEXT} characters` : undefined,
      when: !date ? 'Choose when to be reminded' : date.getTime() <= Date.now() ? 'That’s in the past. Pick a time after now' : undefined,
    };
    setErrors(next);
    if (next.text || next.when) return focusFirstInvalid(formRef.current);
    run('save', () => patchApplication(application.slug, { next_action: trimmed, next_action_at: date!.toISOString() }), deadline ? 'Deadline saved' : 'Reminder saved');
  }

  // Same as ticking it off on Today: a follow-up is logged as sent, anything else as the step done.
  const step = { next_action: application.next_action, next_action_at: application.next_action_at };
  const putBack = () => patchApplication(application.slug, step);
  const markDone = () =>
    run(
      'done',
      async () => {
        const followUp = FOLLOW_UP.test(current);
        const { application_event: event } = await postUpdate(application.slug, followUp ? { type: 'follow_up_sent' } : { type: 'next_action_done', action: current });
        if (followUp) await patchApplication(application.slug, { next_action: null, next_action_at: null });
        return () => undoUpdate(application.slug, event.slug).then(putBack);
      },
      FOLLOW_UP.test(current) ? 'Follow-up logged' : 'Marked done',
    );
  // Clears it without logging anything: plans change.
  const remove = () =>
    run('remove', () => patchApplication(application.slug, { next_action: null, next_action_at: null }).then(() => putBack), 'Reminder removed');

  const overdue = editingCurrent && currentAt && currentAt.getTime() < openedAt;
  const whenDate = fromInput(when);

  const followedUpLabel = FOLLOW_UP.test(current) ? 'I’ve followed up' : 'Mark as done';
  const doneButton = (primary: boolean) => (
    <button type="button" className={`btn ${primary ? 'btn-primary' : 'btn-secondary'}`} onClick={markDone} disabled={!!saving} autoFocus={primary}>
      {saving === 'done' ? 'Saving…' : followedUpLabel}
    </button>
  );

  return (
    <form ref={formRef} onSubmit={save} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <SheetContext application={application} />
      {overdue && currentAt && <p className={`${styles.notice} ${styles.noticeOverdue}`} style={{ margin: 0 }}>Overdue since {formatDateTime(currentAt)}</p>}
      {replacing && <p className={styles.notice} style={{ margin: 0 }}>This replaces your current reminder, “{current}”.</p>}

      {/* Overdue: doing it is the likely answer, so it comes first; a new date is the other way. */}
      {overdue && (
        <>
          {doneButton(true)}
          <h3 className="label" style={{ marginTop: 4 }}>Or pick a new date</h3>
        </>
      )}

      <div className="field">
        <label htmlFor="reminder-text">Remind me to</label>
        <input id="reminder-text" className="input" value={text} maxLength={MAX_TEXT + 20} placeholder="e.g. Email the recruiter" disabled={!!saving} autoFocus={!overdue}
          aria-invalid={!!errors.text} aria-describedby={errors.text ? 'reminder-text-error' : undefined}
          onChange={(e) => { setText(e.target.value); onDirty(); setErrors((p) => ({ ...p, text: undefined })); }} />
        {errors.text && <p className="field-error" id="reminder-text-error">{errors.text}</p>}
      </div>

      <div className="field">
        <span className={styles.fieldLabel} id="reminder-when-label">When</span>
        <div className={styles.chips} role="radiogroup" aria-labelledby="reminder-when-label" onKeyDown={(e) => radioKeys(e, true)}>
          {QUICK_PICKS.map((pick, i) => {
            const date = daysFromNowAt9(pick.days);
            const selected = !!whenDate && whenDate.getTime() === date.getTime();
            const anySelected = QUICK_PICKS.some((p) => whenDate?.getTime() === daysFromNowAt9(p.days).getTime());
            return (
              <button key={pick.label} type="button" role="radio" aria-checked={selected} tabIndex={selected || (!anySelected && i === 0) ? 0 : -1}
                className={styles.chip} disabled={!!saving}
                onClick={() => { setWhen(toLocalInput(date)); onDirty(); setErrors((p) => ({ ...p, when: undefined })); }}>
                {selected ? `${pick.label} · ${ivTime(date).replace(':00', '')}` : pick.label}
              </button>
            );
          })}
        </div>
      </div>
      <div className="field">
        <label htmlFor="reminder-when">Date and time</label>
        <input id="reminder-when" className="input" type="datetime-local" lang="en-GB" value={when} disabled={!!saving}
          aria-invalid={!!errors.when} aria-describedby={errors.when ? 'reminder-when-error' : 'reminder-when-words'}
          onChange={(e) => { setWhen(e.target.value); onDirty(); setErrors((p) => ({ ...p, when: undefined })); }} />
        {errors.when ? <p className="field-error" id="reminder-when-error">{errors.when}</p> : <DateWords id="reminder-when-words" value={when} />}
      </div>

      {followUp && <p className={styles.hint}>Nudj won’t contact anyone for you. When you’ve followed up, mark it done so Nudj knows.</p>}
      {formError && <p className="form-error" style={{ margin: 0 }}>{formError}</p>}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <button type="submit" className={`btn ${overdue ? 'btn-secondary' : 'btn-primary'}`} disabled={!!saving && saving !== 'save'}>
          {saving === 'save' ? 'Saving…' : overdue ? 'Save new date' : 'Save reminder'}
        </button>
        {editingCurrent && !overdue && doneButton(false)}
        {editingCurrent && (
          <button type="button" className={`btn-link ${styles.danger}`} style={{ alignSelf: 'center', minHeight: 44 }} onClick={remove} disabled={!!saving}>
            {saving === 'remove' ? 'Removing…' : 'Remove reminder'}
          </button>
        )}
      </div>
    </form>
  );
}
