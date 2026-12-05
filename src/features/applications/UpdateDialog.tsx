import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';

import { ApiError } from '@/api/client';
import { Dialog } from '@/components/Dialog';
import { focusFirstInvalid } from '@/components/forms';
import { useTitle } from '@/components/useTitle';
import { BackIcon, ChevronIcon } from '@/components/icons';
import { JOB_APPLICATION_STAGES, type JobApplicationStage } from '@/types/job-application';
import {
  APPLICATION_UPDATE_TYPES, CONTACT_CHANNELS, INTERVIEW_FORMATS,
  type ApplicationUpdateInput, type ApplicationUpdateType, type ContactChannel, type InterviewFormat,
} from '@/types/job-application-update';
import { postUpdate, undoUpdate, useRefresh } from './data';
import { fromInput, TargetState, toLocalInput, useDiscard, useTarget } from './dialog';
import {
  CHANNEL_LABELS, INTERVIEW_FORMAT_LABELS, savedUpdateMessage, STAGE_LABELS, TIMELINE_ICONS, STATUS_DESCRIPTIONS, stageLabel, suggestStageMove, UNDOABLE_UPDATES,
  updateOption, updateOptionsFor, type Application, type UpdateOption,
} from './model';
import { showToast } from './toast';
import { AutoTextarea, ChoiceChips, DateWords, KindTile, SheetContext } from './ui';
import styles from './applications.module.css';

const WEB_LINK = /^https?:\/\/[^\s/$.?#][^\s]*$/i;
const MAX_NOTES = 5000;
type Errors = Partial<Record<'stage' | 'scheduled_at' | 'occurred_at' | 'notes' | 'meeting_url', string>>;
const ERROR_FIELDS = ['stage', 'scheduled_at', 'occurred_at', 'notes', 'meeting_url'] as const;
const FROM_STATUS_TITLES: Partial<Record<ApplicationUpdateType, string>> = {
  interview_scheduled: 'Add the interview date',
  offer_received: 'Add the response deadline',
};

/** Log update: what happened (step 1), then only the fields that update needs (step 2). `?type=` starts at step 2. */
export function UpdateDialog() {
  const { query, close, slug } = useTarget();
  const refresh = useRefresh();
  const [params] = useSearchParams();
  const [type, setType] = useState<ApplicationUpdateType | null>(() => APPLICATION_UPDATE_TYPES.find((t) => t === params.get('type')) ?? null);
  const [dirty, setDirty] = useState(false);
  // Straight after Change status: just the date it asked for. From an event: that event's outcome.
  const fromStatus = params.get('from') === 'status';
  const fromEvent = params.get('from') === 'event' ? params.get('event') : null;
  const fixedType = fromStatus || params.get('from') === 'event';
  const moved = fromStatus ? params.get('moved') : null;
  /** Left without adding the date: the move stays, and its Undo moves to a toast. */
  const leave = () => {
    const stage = query.data?.job_application.stage;
    if (moved && stage) {
      showToast({
        message: `Moved to ${stageLabel(stage)}`,
        action: { label: 'Undo', onPress: () => undoUpdate(slug, moved).then(refresh, () => showToast({ message: 'Couldn’t undo. Please try again', tone: 'error' })) },
      });
    }
    close();
  };
  const discard = useDiscard(dirty, leave, 'Discard this update?', 'It won’t be added to the timeline.');
  const option = type ? updateOption(type) : undefined;
  const reschedules = params.get('reschedules');
  const title = (fromStatus && option && FROM_STATUS_TITLES[option.type]) || option?.label || 'What happened?';
  useTitle(title);

  return (
    <>
      <Dialog
        title={title}
        onClose={discard.requestClose}>
        <TargetState query={query} archivedMessage="Archived applications are read-only, so updates can’t be added.">
          {(application) =>
            option ? (
              <UpdateForm key={option.type} application={application} option={option} onChangeType={fixedType ? null : () => { setType(null); setDirty(false); }}
                moved={moved} reschedules={reschedules} onSkip={moved ? discard.requestClose : null} backToEvent={fromEvent}
                onDirty={() => setDirty(true)} close={close} />
            ) : (
              <TypePicker application={application} onSelect={setType} />
            )
          }
        </TargetState>
      </Dialog>
      {discard.confirm}
    </>
  );
}

/** Step 1: the everyday updates first, the rest under More; only those that fit the stage. */
function TypePicker({ application, onSelect }: { application: Application; onSelect: (type: ApplicationUpdateType) => void }) {
  const navigate = useNavigate();
  const options = updateOptionsFor(application.stage);
  const first = useRef<HTMLDivElement>(null);
  // The dialog opened while this loaded: start on the first option.
  useEffect(() => first.current?.querySelector<HTMLElement>('button')?.focus(), []);
  const pick = (type: ApplicationUpdateType) =>
    // One place to change the status: its own dialog, with Undo.
    type === 'stage_changed' ? navigate(`/applications/${application.slug}/status`, { replace: true }) : onSelect(type);
  const group = (items: UpdateOption[], grid = false) => (
    <div className={`card ${grid ? styles.pickGrid : ''}`}>
      {items.map((o) => (
        <button key={o.type} type="button" className="row" style={{ minHeight: 56 }} onClick={() => pick(o.type)} title={grid ? o.description : undefined}>
          <KindTile kind={TIMELINE_ICONS[o.type] ?? 'note'} size={32} />
          <span className="row-main">
            <span className="row-title">{o.label}</span>
            <span className="row-sub">{o.description}</span>
          </span>
          <ChevronIcon className="chev" />
        </button>
      ))}
    </div>
  );
  return (
    <>
      <SheetContext application={application} showStage />
      <div ref={first}>{group(options.filter((o) => o.group === 'common'))}</div>
      <h3 className="label">More</h3>
      {group(options.filter((o) => o.group === 'more'), true)}
    </>
  );
}

/** Step 2: only the fields this update type needs. */
function UpdateForm({ application, option, onChangeType, moved, reschedules, onSkip, backToEvent, onDirty, close }: {
  application: Application;
  option: UpdateOption;
  /** The Change status event this form follows, so its Undo stays in view. */
  moved: string | null;
  /** Reschedule: the interview this booking moves. */
  reschedules: string | null;
  onChangeType: (() => void) | null;
  /** After Change status: leave without adding the date ("Not now"). */
  onSkip: (() => void) | null;
  /** Opened from this interview's event: a way back to it. */
  backToEvent: string | null;
  onDirty: () => void;
  close: () => void;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const refresh = useRefresh();
  const { fields } = option;
  const [stage, setStage] = useState<JobApplicationStage | null>(null);
  const [scheduledAt, setScheduledAt] = useState('');
  const [occurredAt, setOccurredAt] = useState('');
  const [notes, setNotes] = useState('');
  const [channel, setChannel] = useState<ContactChannel | null>(null);
  const [format, setFormat] = useState<InterviewFormat | null>(null);
  const [meetingUrl, setMeetingUrl] = useState('');
  const askStageMove = !!option.impliedStage && option.impliedStage !== application.stage;
  const [moveStage, setMoveStage] = useState(() => (option.impliedStage ? suggestStageMove(application.stage, option.impliedStage) : false));
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const inFlight = useRef(false);
  const changed = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    onDirty();
  };

  const showMeetingUrl = !!fields.meetingUrl && format === 'video';
  const invalid = (key: keyof Errors) => ({ 'aria-invalid': !!errors[key], 'aria-describedby': errors[key] ? `update-${key}-error` : undefined });
  const errorText = (key: keyof Errors) => errors[key] && <p className="field-error" id={`update-${key}-error`}>{errors[key]}</p>;

  function validate(): Errors {
    return {
      stage: fields.stage && !stage ? 'Choose the new stage' : undefined,
      scheduled_at: fields.scheduledAt?.required && !fromInput(scheduledAt) ? 'Choose a date and time' : undefined,
      meeting_url: showMeetingUrl && meetingUrl.trim() && !WEB_LINK.test(meetingUrl.trim()) ? 'Paste the full link, starting with https://' : undefined,
      notes: fields.notes.required && !notes.trim() ? 'Write a note' : notes.trim().length > MAX_NOTES ? `Keep it under ${MAX_NOTES} characters` : undefined,
    };
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (inFlight.current) return;
    const next = validate();
    setErrors(next);
    setFormError(null);
    if (Object.values(next).some(Boolean)) return focusFirstInvalid(formRef.current);
    const input: ApplicationUpdateInput = {
      type: option.type,
      notes: notes.trim() || null,
      ...(fields.stage && stage && { stage }),
      ...(fields.scheduledAt && { scheduled_at: fromInput(scheduledAt)?.toISOString() ?? null }),
      ...(fields.occurredAt && { occurred_at: fromInput(occurredAt)?.toISOString() ?? null }),
      ...(fields.channel && { channel }),
      ...(fields.interviewFormat && { interview_format: format }),
      ...(fields.meetingUrl && { meeting_url: (showMeetingUrl && meetingUrl.trim()) || null }),
      ...(askStageMove && { update_stage: moveStage }),
      ...(reschedules && option.type === 'interview_scheduled' && { reschedules }),
    } as ApplicationUpdateInput;
    inFlight.current = true;
    setSubmitting(true);
    try {
      const { application_event: event } = await postUpdate(application.slug, input);
      refresh();
      close();
      showToast({
        message: savedUpdateMessage(option.type, stage),
        ...(UNDOABLE_UPDATES.has(option.type) && {
          action: {
            label: 'Undo',
            onPress: () => undoUpdate(application.slug, event.slug).then(refresh, () => showToast({ message: 'Couldn’t undo. Please try again', tone: 'error' })),
          },
        }),
      });
    } catch (err) {
      if (err instanceof ApiError) {
        const fieldErrors: Errors = {};
        for (const field of ERROR_FIELDS) if (err.fieldErrors[field]?.[0]) fieldErrors[field] = err.fieldErrors[field][0];
        setErrors(fieldErrors);
        focusFirstInvalid(formRef.current);
        setFormError(Object.keys(fieldErrors).length ? 'Fix the highlighted fields' : (err.fieldErrors.type?.[0] ?? err.fieldErrors.base?.[0] ?? err.message));
      } else setFormError('Something went wrong. Please try again');
      inFlight.current = false;
      setSubmitting(false);
    }
  }

  const moveTo =
    option.type === 'stage_changed' ? stage && stageLabel(stage) : option.impliedStage && askStageMove && moveStage ? stageLabel(option.impliedStage) : null;

  const notesField = (
    <div className="field">
      <label htmlFor="update-notes">{option.fields.notes.label}</label>
      <AutoTextarea id="update-notes" className={`input ${styles.autoText}`} rows={3} value={notes} placeholder={fields.notes.placeholder} disabled={submitting}
        autoFocus={fields.notes.required} {...invalid('notes')}
        onChange={(e) => { changed(setNotes)(e.target.value); setErrors((p) => ({ ...p, notes: undefined })); }} />
      {errorText('notes')}
    </div>
  );

  return (
    <form id="update-form" ref={formRef} onSubmit={submit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <SheetContext application={application} showStage />
      {moved && <MovedLine application={application} eventSlug={moved} close={close} />}
      {backToEvent && (
        <Link to={`/applications/${application.slug}/events/${backToEvent}`} replace className="btn-link"
          style={{ alignSelf: 'flex-start', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
          <BackIcon size={16} /> {option.type.startsWith('interview_') ? 'Interview' : 'Back'}
        </Link>
      )}
      {onChangeType && (
        <button type="button" className="btn-link" style={{ alignSelf: 'flex-start', display: 'inline-flex', alignItems: 'center', gap: 4 }} onClick={onChangeType} disabled={submitting}>
          <BackIcon size={16} /> Other update
        </button>
      )}
      <p className={styles.hint}>{option.hint({ company: application.company_name, moveTo, hasDate: !!scheduledAt })}</p>
      {fields.notes.required && notesField}
      {fields.stage && (
        <>
          <ChoiceChips label="New status" options={JOB_APPLICATION_STAGES.filter((s) => s !== application.stage)} labels={STAGE_LABELS}
            value={stage} onChange={changed(setStage)} disabled={submitting} required />
          {errors.stage && <p className="field-error" id="update-stage-error">{errors.stage}</p>}
        </>
      )}
      {fields.scheduledAt && (
        <div className="field">
          <label htmlFor="update-when">{fields.scheduledAt.label}</label>
          <input id="update-when" className="input" type="datetime-local" lang="en-GB" value={scheduledAt} disabled={submitting} {...invalid('scheduled_at')}
            aria-describedby={errors.scheduled_at ? 'update-scheduled_at-error' : 'update-when-words'}
            onChange={(e) => { changed(setScheduledAt)(e.target.value); setErrors((p) => ({ ...p, scheduled_at: undefined })); }} />
          {errors.scheduled_at ? errorText('scheduled_at') : <DateWords id="update-when-words" value={scheduledAt} />}
        </div>
      )}
      {fields.interviewFormat && (
        <ChoiceChips label="Interview type" options={INTERVIEW_FORMATS} labels={INTERVIEW_FORMAT_LABELS} value={format} onChange={changed(setFormat)} disabled={submitting} />
      )}
      {showMeetingUrl && (
        <div className="field">
          <label htmlFor="update-link">Video call link</label>
          <input id="update-link" className="input" type="url" value={meetingUrl} placeholder="Paste the call link" disabled={submitting} {...invalid('meeting_url')}
            onChange={(e) => { changed(setMeetingUrl)(e.target.value); setErrors((p) => ({ ...p, meeting_url: undefined })); }} />
          {errorText('meeting_url')}
        </div>
      )}
      {fields.channel && (
        <ChoiceChips label="How did they get in touch?" options={CONTACT_CHANNELS} labels={CHANNEL_LABELS} value={channel} onChange={changed(setChannel)} disabled={submitting} />
      )}
      {askStageMove && option.impliedStage && (
        <label className={styles.switchRow}>
          <span className="row-main">
            <span className="row-title">Move to {stageLabel(option.impliedStage)}</span>
            <span className="row-sub">Currently {stageLabel(application.stage)} · {STATUS_DESCRIPTIONS[option.impliedStage]}</span>
          </span>
          <input type="checkbox" checked={moveStage} onChange={(e) => changed(setMoveStage)(e.target.checked)} disabled={submitting} />
        </label>
      )}
      {fields.occurredAt && (
        <div className="field">
          <label htmlFor="update-occurred">{fields.occurredAt.label}</label>
          <input id="update-occurred" className="input" type="datetime-local" lang="en-GB" value={occurredAt} max={toLocalInput(new Date())} disabled={submitting}
            aria-describedby="update-occurred-words" onChange={(e) => changed(setOccurredAt)(e.target.value)} />
          <DateWords id="update-occurred-words" value={occurredAt} empty="Leave it empty for now." />
        </div>
      )}
      {!fields.notes.required && notesField}
      {formError && <p className="form-error" style={{ margin: 0 }}>{formError}</p>}
      <div className={onSkip ? styles.formFoot : undefined} style={onSkip ? undefined : { display: 'flex', flexDirection: 'column' }}>
        {onSkip && <button type="button" className="btn btn-secondary" onClick={onSkip} disabled={submitting}>Not now</button>}
        <button type="submit" className={`btn ${option.destructive ? styles.btnDanger : 'btn-primary'}`} disabled={submitting}>
          {submitting ? 'Saving…' : option.submitLabel}
        </button>
      </div>
    </form>
  );
}

/** After Change status → Add date: the move, with its Undo, stays in view while the date is added. */
function MovedLine({ application, eventSlug, close }: { application: Application; eventSlug: string; close: () => void }) {
  const refresh = useRefresh();
  const [busy, setBusy] = useState(false);
  return (
    <p className={styles.notice} style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
      <span style={{ flex: 1 }}>Moved to {stageLabel(application.stage)}</span>
      <button
        type="button"
        className="btn-link"
        disabled={busy}
        onClick={() => {
          setBusy(true);
          undoUpdate(application.slug, eventSlug).then(
            () => {
              refresh();
              close();
              showToast({ message: 'Move undone' });
            },
            () => {
              setBusy(false);
              showToast({ message: 'Couldn’t undo. Please try again', tone: 'error' });
            },
          );
        }}>
        Undo
      </button>
    </p>
  );
}
