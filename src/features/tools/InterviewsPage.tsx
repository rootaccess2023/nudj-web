import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router';

import { api, ApiError, MESSAGES } from '@/api/client';
import { useApplications } from '@/api/queries';
import { CompanyMark, LoadError, Skeleton, StagePill } from '@/components/bits';
import { Dialog } from '@/components/Dialog';
import { BackIcon, ChevronIcon } from '@/components/icons';
import { focusFirstInvalid } from '@/components/forms';
import { fromInput } from '@/features/applications/dialog';
import { DateWords } from '@/features/applications/ui';
import type { InterviewFormat } from '@/types/job-application-update';
import type { JobApplication } from '@/types/job-application';
import { useTitle } from '@/components/useTitle';
import { logUpdate, undoUpdate, useInterviews } from './api';
import {
  interviewsAfter,
  interviewsEmpty,
  interviewsHero,
  interviewsPast,
  interviewsUpNext,
  ivTime,
  loggedLabel,
  PAST_TONES,
  toInterviewsModel,
  withMarkedDone,
  type InterviewsModel,
  type IvItem,
  type IvNudge,
} from './lib/interviews';
import { prepEntryLabels } from './lib/prep';
import { ActionPill, AppRow, Footnote, onRadioKeys, radioTab, SectionHeader, TickRow, ToolHead, ToolHero, useToast } from './ui';
import styles from './tools.module.css';
import own from './Interviews.module.css';

const PAST_SHOWN = 4;
/** Join call shows from 30 minutes before until the interview's 90 minutes are up. */
const inJoinWindow = (at: Date, now: Date) => now.getTime() >= at.getTime() - 30 * 60_000 && now.getTime() < at.getTime() + 90 * 60_000;
const prepPath = (item: IvItem) => `/interviews/${item.eventSlug}/prep`;

/** Interviews (Tools → Active): what's next behind the door, then up next, after the interview and past. */
export function InterviewsPage() {
  useTitle('Interviews');
  const { data, error, isPending, refetch } = useInterviews();
  const toast = useToast();
  const client = useQueryClient();
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());
  // Interviews marked done here: shown in Past at once, until Undo.
  const [done, setDone] = useState<ReadonlySet<string>>(new Set());
  const [adding, setAdding] = useState(false);
  // The interview just added here: highlighted in Up next for a moment.
  const [fresh, setFresh] = useState<string | null>(null);
  // Thank-yous just ticked: they stay, struck through, while their Undo is offered.
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  useEffect(() => {
    if (!fresh) return;
    const t = window.setTimeout(() => setFresh(null), 4000);
    return () => window.clearTimeout(t);
  }, [fresh]);
  const now = useMemo(() => new Date(), [data]); // eslint-disable-line react-hooks/exhaustive-deps
  const model = useMemo(() => (data ? toInterviewsModel(withMarkedDone(data, done), now, { hidden }) : null), [data, done, now, hidden]);
  const hide = (id: string, on: boolean) =>
    setHidden((current) => {
      const next = new Set(current);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  const tick = (id: string, on: boolean) =>
    setTicked((current) => {
      const next = new Set(current);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  const markLocally = (eventSlug: string, on: boolean) =>
    setDone((current) => {
      const next = new Set(current);
      if (on) next.add(eventSlug);
      else next.delete(eventSlug);
      return next;
    });

  /** Mark done: it moves to Past at once (with a thank-you to send), and Undo puts it back. */
  async function markDone(item: IvItem) {
    if (done.has(item.eventSlug)) return;
    markLocally(item.eventSlug, true);
    try {
      const event = await logUpdate(item.applicationSlug, { type: 'interview_completed' });
      client.invalidateQueries({ predicate: (q) => q.queryKey[0] !== 'tools' || q.queryKey[1] !== 'interviews' });
      toast({
        message: `${item.company} interview marked done`,
        action: {
          label: 'Undo',
          onClick: () => {
            markLocally(item.eventSlug, false);
            undoUpdate(item.applicationSlug, event.slug)
              .then(() => client.invalidateQueries())
              .catch((e) => {
                markLocally(item.eventSlug, true);
                toast({ message: e instanceof ApiError ? e.message : "Couldn't undo. Please try again.", tone: 'error' });
              });
          },
        },
      });
    } catch (e) {
      markLocally(item.eventSlug, false);
      toast({ message: e instanceof ApiError ? e.message : MESSAGES.generic, tone: 'error' });
    }
  }

  /** Add interview's save: logged on the application, and it shows in Up next; Undo takes it back. */
  async function addInterview(input: NewInterview): Promise<boolean> {
    try {
      const event = await logUpdate(input.slug, {
        type: 'interview_scheduled',
        scheduled_at: input.scheduledAt.toISOString(),
        interview_format: input.format,
        meeting_url: input.meetingUrl,
      });
      await client.invalidateQueries();
      setAdding(false);
      setFresh(event.slug);
      toast({
        message: `${input.company} interview added`,
        action: {
          label: 'Undo',
          onClick: () => {
            setFresh(null);
            undoUpdate(input.slug, event.slug)
              .then(() => client.invalidateQueries())
              .catch(() => toast({ message: "Couldn't undo. Please try again", tone: 'error' }));
          },
        },
      });
      return true;
    } catch (e) {
      toast({ message: e instanceof ApiError ? e.message : MESSAGES.generic, tone: 'error' });
      return false;
    }
  }

  /** Ticks off a thank-you or follow-up: it stays ticked while Undo is offered, then goes; it's logged on the application. */
  async function markSent(nudge: IvNudge) {
    const { id, job_application_slug: slug, title } = nudge.source;
    if (ticked.has(id)) return;
    tick(id, true);
    const leave = window.setTimeout(() => {
      hide(id, true);
      tick(id, false);
    }, 7000);
    const undoLocally = () => {
      window.clearTimeout(leave);
      tick(id, false);
      hide(id, false);
    };
    try {
      await api('/api/v1/nudge-dismissals', { method: 'POST', body: { nudge_dismissal: { nudge_key: id, kind: 'done', title, counted: true } } });
      const event = await logUpdate(slug, { type: nudge.kind === 'thank_you' ? 'thank_you_sent' : 'follow_up_sent' });
      toast({
        message: loggedLabel(nudge),
        action: {
          label: 'Undo',
          onClick: () => {
            undoLocally();
            api(`/api/v1/nudge-dismissals/${encodeURIComponent(id)}`, { method: 'DELETE' }).catch(() => {});
            undoUpdate(slug, event.slug).catch(() => {});
          },
        },
      });
    } catch (e) {
      undoLocally();
      toast({ message: e instanceof ApiError ? e.message : MESSAGES.generic, tone: 'error' });
    }
  }

  async function dismiss(nudge: IvNudge) {
    const { id } = nudge.source;
    hide(id, true);
    try {
      await api('/api/v1/nudge-dismissals', { method: 'POST', body: { nudge_dismissal: { nudge_key: id, kind: 'dismissed' } } });
      toast({
        message: 'Suggestion dismissed',
        action: {
          label: 'Undo',
          onClick: () => {
            hide(id, false);
            api(`/api/v1/nudge-dismissals/${encodeURIComponent(id)}`, { method: 'DELETE' }).catch(() => {});
          },
        },
      });
    } catch (e) {
      hide(id, false);
      toast({ message: e instanceof ApiError ? e.message : MESSAGES.generic, tone: 'error' });
    }
  }

  const add = (
    <button type="button" className="btn btn-secondary" onClick={() => setAdding(true)}>
      Add interview
    </button>
  );

  return (
    <div className={`page ${styles.page}`}>
      <ToolHead title="Interviews" action={add} />
      {isPending ? (
        <>
          <Skeleton height={280} />
          <Skeleton height={200} />
        </>
      ) : error || !model ? (
        <LoadError error={error} onRetry={() => refetch()} />
      ) : (
        <>
          <Hero model={model} onDone={markDone} onSent={markSent} />
          {interviewsEmpty(model) ? (
            <section className="section">
              <p className={styles.body}>When a company invites you, open the application and tap What happened? → Interview scheduled.</p>
              <Link to="/applications" className="btn btn-primary" style={{ alignSelf: 'flex-start' }}>
                Open applications
              </Link>
            </section>
          ) : (
            <div className={styles.cols}>
              <div className={styles.col}>
                <UpNext model={model} onDone={markDone} fresh={fresh} />
              </div>
              <div className={styles.col}>
                <After model={model} ticked={ticked} onSent={markSent} onDismiss={dismiss} />
                <Past model={model} />
              </div>
            </div>
          )}
          {!interviewsEmpty(model) && <Footnote>Open an interview to reschedule it, cancel it or mark it done.</Footnote>}
        </>
      )}
      {adding && <AddInterview onClose={() => setAdding(false)} onSave={addInterview} />}
    </div>
  );
}

function Hero({
  model,
  onDone,
  onSent,
}: {
  model: InterviewsModel;
  onDone: (item: IvItem) => void;
  onSent: (nudge: IvNudge) => void;
}) {
  const hero = interviewsHero(model);
  const { focus, action } = hero;
  const item = 'item' in focus ? focus.item : null;
  const prep = action?.kind === 'prepare' && item ? prepEntryLabels(item.prep) : null;
  const callUrl = item?.kind === 'interview' && item.meetingUrl && inJoinWindow(item.at, model.now) ? item.meetingUrl : null;

  let button = null;
  if (action && item && action.kind === 'prepare')
    button = (
      <Link to={prepPath(item)} className={`${styles.heroButton} ${callUrl ? styles.heroQuiet : ''}`} aria-label={prep?.spoken}>
        {prep?.ready && '✓ '}
        {prep?.pill ?? action.label}
      </Link>
    );
  else if (action && item && action.kind === 'open')
    button = (
      <Link to={`/applications/${item.applicationSlug}`} className={styles.heroButton}>
        {action.label}
      </Link>
    );
  else if (action && item && action.kind === 'done')
    button = (
      <button type="button" className={`${styles.heroButton} ${callUrl ? styles.heroQuiet : ''}`} onClick={() => onDone(item)}>
        {action.label}
      </button>
    );
  else if (action && 'nudge' in focus)
    button = (
      <button type="button" className={styles.heroButton} onClick={() => onSent(focus.nudge)}>
        {action.label}
      </button>
    );

  return (
    <ToolHero scene="interviews" focus="75% 68%" artClass={own.heroArt} label={hero.label} headline={hero.headline} line={[hero.line, hero.role].filter(Boolean).join(' · ')}>
      {!!hero.countdown && (!callUrl || hero.headline === 'Now') && <span className={styles.heroNote}>{hero.countdown}</span>}
      {(button || callUrl) && (
        <div className={styles.heroActions}>
          {callUrl && (
            <a href={callUrl} target="_blank" rel="noreferrer" className={`${styles.heroButton} ${styles.heroPrimary}`}>
              Join call
            </a>
          )}
          {button}
        </div>
      )}
    </ToolHero>
  );
}

/** What a saved interview needs to add itself: the application, the time, its format and link. */
type NewInterview = { slug: string; company: string; scheduledAt: Date; format: InterviewFormat | null; meetingUrl: string | null };
const FORMATS: { key: InterviewFormat; label: string }[] = [
  { key: 'video', label: 'Video' },
  { key: 'phone', label: 'Phone' },
  { key: 'onsite', label: 'In person' },
  { key: 'other', label: 'Other' },
];
const WEB_LINK = /^https?:\/\/[^\s/$.?#][^\s]*$/i;
/** A search field from this many applications up. */
const SEARCH_FROM = 7;

/**
 * Add interview, in one dialog over Interviews: pick the application (with a search once the list is long),
 * then its date, time and type. Saving closes it and stays here.
 */
function AddInterview({ onClose, onSave }: { onClose: () => void; onSave: (input: NewInterview) => Promise<boolean> }) {
  const { data, isPending, error, refetch } = useApplications();
  const [picked, setPicked] = useState<JobApplication | null>(null);
  const [query, setQuery] = useState('');
  // Ones that can still have an interview, most recently touched first.
  const open = (data ?? [])
    .filter((app) => !app.archived_at && ['applied', 'assessment', 'interview'].includes(app.stage))
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  const q = query.trim().toLowerCase();
  const shown = q ? open.filter((app) => `${app.company_name} ${app.job_title}`.toLowerCase().includes(q)) : open;

  if (picked) return <ScheduleStep app={picked} onBack={() => setPicked(null)} onClose={onClose} onSave={onSave} />;

  return (
    <Dialog title="Add an interview" onClose={onClose}>
      <p className={styles.body}>Which application is it for? Then add the date and time.</p>
      {isPending ? (
        <Skeleton height={160} />
      ) : error ? (
        <LoadError error={error} onRetry={() => refetch()} />
      ) : open.length === 0 ? (
        <div className={`card ${styles.cardPad}`}>
          <span className="row-title">No applications in progress</span>
          <span className={styles.body}>Add the job first, then its interview.</span>
          <Link to="/applications/new" className="btn btn-primary" style={{ alignSelf: 'flex-start' }}>
            Add application
          </Link>
        </div>
      ) : (
        <>
          {open.length >= SEARCH_FROM && (
            <input
              className="input"
              type="search"
              aria-label="Search your applications"
              placeholder="Search by company or role"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              data-autofocus=""
            />
          )}
          <div className="card" style={{ maxHeight: 360, overflowY: 'auto' }}>
            {shown.length === 0 && <p className={styles.cardPad} style={{ margin: 0 }}>No match for “{query.trim()}”.</p>}
            {shown.map((app, i) => (
              <button key={app.slug} type="button" className="row" style={{ minHeight: 56 }} onClick={() => setPicked(app)} data-autofocus={i === 0 && open.length < SEARCH_FROM ? '' : undefined}>
                <CompanyMark name={app.company_name} size={32} />
                <span className="row-main">
                  <span className="row-title">{app.company_name}</span>
                  <span className="row-sub">
                    {app.job_title} · {STAGE_WORDS[app.stage] ?? app.stage}
                  </span>
                </span>
                <ChevronIcon className="chev" />
              </button>
            ))}
          </div>
        </>
      )}
    </Dialog>
  );
}

const STAGE_WORDS: Record<string, string> = { applied: 'Applied', assessment: 'Assessment', interview: 'Interview' };

/** Step two: when, and how. The application stays named at the top, with a way back to the list. */
function ScheduleStep({ app, onBack, onClose, onSave }: { app: JobApplication; onBack: () => void; onClose: () => void; onSave: (input: NewInterview) => Promise<boolean> }) {
  const formRef = useRef<HTMLFormElement>(null);
  const [when, setWhen] = useState('');
  const [format, setFormat] = useState<InterviewFormat | null>(null);
  const [link, setLink] = useState('');
  const [errors, setErrors] = useState<{ when?: string; link?: string }>({});
  const [saving, setSaving] = useState(false);
  const checked = FORMATS.findIndex((f) => f.key === format);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (saving) return;
    const at = fromInput(when);
    const next = {
      when: !at ? 'Choose a date and time' : undefined,
      link: format === 'video' && link.trim() && !WEB_LINK.test(link.trim()) ? 'Paste the full link, starting with https://' : undefined,
    };
    setErrors(next);
    if (next.when || next.link || !at) return focusFirstInvalid(formRef.current);
    setSaving(true);
    const ok = await onSave({ slug: app.slug, company: app.company_name, scheduledAt: at, format, meetingUrl: (format === 'video' && link.trim()) || null });
    if (!ok) setSaving(false);
  }

  return (
    <Dialog
      title="Add an interview"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button type="submit" form="add-interview" className="btn btn-primary" disabled={saving}>
            {saving ? 'Saving…' : 'Add interview'}
          </button>
        </>
      }>
      <form id="add-interview" ref={formRef} onSubmit={submit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <button type="button" className="btn-link" style={{ alignSelf: 'flex-start', display: 'inline-flex', alignItems: 'center', gap: 4 }} onClick={onBack} disabled={saving}>
          <BackIcon size={16} /> Choose another
        </button>
        <div className={own.picked}>
          <CompanyMark name={app.company_name} size={40} />
          <span className="row-main">
            <span className="row-title">{app.company_name}</span>
            <span className="row-sub">{app.job_title}</span>
          </span>
        </div>
        <div className="field">
          <label htmlFor="add-interview-when">Date and time</label>
          <input
            id="add-interview-when"
            className="input"
            type="datetime-local"
            lang="en-GB"
            value={when}
            disabled={saving}
            data-autofocus=""
            aria-invalid={!!errors.when}
            aria-describedby={errors.when ? 'add-interview-when-error' : 'add-interview-when-words'}
            onChange={(e) => {
              setWhen(e.target.value);
              setErrors((p) => ({ ...p, when: undefined }));
            }}
          />
          {errors.when ? (
            <p className="field-error" id="add-interview-when-error">
              {errors.when}
            </p>
          ) : (
            <DateWords id="add-interview-when-words" value={when} empty="Shown here in words once you pick it." />
          )}
        </div>
        <div className="field">
          <span id="add-interview-type" className={own.fieldLabel}>
            Interview type <span className={own.optional}>(optional)</span>
          </span>
          <div className={own.formats} role="radiogroup" aria-labelledby="add-interview-type" onKeyDown={onRadioKeys}>
            {FORMATS.map((f, i) => (
              <button
                key={f.key}
                type="button"
                role="radio"
                aria-checked={format === f.key}
                tabIndex={radioTab(i, checked)}
                className={own.format}
                disabled={saving}
                onClick={() => setFormat(f.key)}>
                {f.label}
              </button>
            ))}
          </div>
        </div>
        {format === 'video' && (
          <div className="field">
            <label htmlFor="add-interview-link">
              Video call link <span className={own.optional}>(optional)</span>
            </label>
            <input
              id="add-interview-link"
              className="input"
              type="url"
              value={link}
              placeholder="Paste the call link"
              disabled={saving}
              aria-invalid={!!errors.link}
              aria-describedby={errors.link ? 'add-interview-link-error' : undefined}
              onChange={(e) => {
                setLink(e.target.value);
                setErrors((p) => ({ ...p, link: undefined }));
              }}
            />
            {errors.link && (
              <p className="field-error" id="add-interview-link-error">
                {errors.link}
              </p>
            )}
          </div>
        )}
      </form>
    </Dialog>
  );
}

/** "Due tomorrow, 5:00 PM", or "Due Fri 20 Nov, 5:00 PM · in 3 days". */
function deadlineMeta(row: IvItem & { countdown: string }, day: string) {
  const soon = day === 'Today' || day === 'Tomorrow';
  const due = `Due ${soon ? day.toLowerCase() : day}${row.dateOnly ? '' : `, ${ivTime(row.at)}`}`;
  return soon || !row.countdown ? due : `${due} · ${row.countdown}`;
}

/** UP NEXT: interviews after the hero's, by day; deadlines (assessments, offers) in their own list. */
function UpNext({ model, onDone, fresh }: { model: InterviewsModel; onDone: (item: IvItem) => void; fresh: string | null }) {
  const all = interviewsUpNext(model);
  const groups = all.map((group) => ({ ...group, rows: group.rows.filter((row) => row.kind === 'interview') })).filter((group) => group.rows.length);
  const deadlines = all.flatMap((group) => group.rows.filter((row) => row.kind !== 'interview').map((row) => ({ row, day: group.title })));
  return (
    <>
      <section className="section">
        <SectionHeader title="Up next" />
        {groups.length === 0 ? (
          <p className={styles.body}>Nothing else scheduled.</p>
        ) : (
          <div className="card">
            {groups.map((group) => (
              <div key={group.title}>
                <h3 className={styles.day}>
                  <span className={group.title === 'Today' ? styles.dayToday : undefined}>{group.title}</span>
                  {group.date && <span className={styles.dayDate}>{group.date}</span>}
                </h3>
                {group.rows.map((row) => {
                  const prep = prepEntryLabels(row.prep);
                  return (
                    <AppRow
                      key={row.eventSlug}
                      company={row.company}
                      role={row.role}
                      meta={[row.meta, row.countdown].filter(Boolean).join(' · ')}
                      faded={row.status === 'cancelled'}
                      highlight={row.eventSlug === fresh}
                      to={`/applications/${row.applicationSlug}/events/${row.eventSlug}`}
                      badge={row.badge ? <span className={styles.tag}>{row.badge}</span> : undefined}
                      trailing={
                        row.action === 'prepare' ? (
                          <Link to={prepPath(row)} className={styles.pill} aria-label={`${row.company}: ${prep.spoken}`}>
                            {prep.ready && '✓ '}
                            {prep.pill}
                          </Link>
                        ) : row.action === 'done' ? (
                          <ActionPill onClick={() => onDone(row)} label={`Mark the ${row.company} interview done`}>
                            Mark done
                          </ActionPill>
                        ) : undefined
                      }
                    />
                  );
                })}
              </div>
            ))}
          </div>
        )}
      </section>
      {deadlines.length > 0 && (
        <section className="section">
          <SectionHeader title="Deadlines" />
          <div className="card">
            {deadlines.map(({ row, day }) => (
              <AppRow
                key={row.eventSlug}
                company={row.company}
                role={row.role}
                meta={deadlineMeta(row, day)}
                faded={row.status === 'cancelled'}
                to={`/applications/${row.applicationSlug}/events/${row.eventSlug}`}
                badge={row.kind === 'assessment' || row.kind === 'offer' ? <StagePill stage={row.kind} /> : undefined}
              />
            ))}
          </div>
        </section>
      )}
    </>
  );
}

/** AFTER THE INTERVIEW: thank-yous and follow-ups to tick off. */
function After({
  model,
  ticked,
  onSent,
  onDismiss,
}: {
  model: InterviewsModel;
  ticked: ReadonlySet<string>;
  onSent: (n: IvNudge) => void;
  onDismiss: (n: IvNudge) => void;
}) {
  const rows = interviewsAfter(model);
  if (rows.length === 0) return null;
  return (
    <section className="section">
      <SectionHeader title="After the interview" />
      <div className="card">
        {rows.map((row) => (
          <TickRow
            key={row.nudge.source.id}
            title={row.title}
            meta={row.nudge.source.detail ?? undefined}
            checked={ticked.has(row.nudge.source.id)}
            onTick={() => onSent(row.nudge)}
            onDismiss={ticked.has(row.nudge.source.id) ? undefined : () => onDismiss(row.nudge)}
          />
        ))}
      </div>
    </section>
  );
}

/** PAST: how each interview stands now, newest first. */
function Past({ model }: { model: InterviewsModel }) {
  const [all, setAll] = useState(false);
  const rows = interviewsPast(model);
  if (rows.length === 0) return null;
  const shown = all ? rows : rows.slice(0, PAST_SHOWN);
  return (
    <section className="section">
      <SectionHeader title="Past" />
      <div className="card">
        {shown.map((row) => {
          const [background, color] = PAST_TONES[row.tone];
          return (
            <AppRow
              key={row.eventSlug}
              small
              company={row.company}
              role={row.role}
              meta={row.meta}
              to={`/applications/${row.applicationSlug}`}
              trailing={
                <span className={`${styles.status} ${row.tone === 'neutral' ? styles.statusOutline : ''}`} style={row.tone === 'neutral' ? undefined : { background, color }}>
                  {row.status}
                </span>
              }
            />
          );
        })}
      </div>
      {rows.length > PAST_SHOWN && (
        <button type="button" className={`btn-link ${styles.showAll}`} onClick={() => setAll(!all)}>
          {all ? 'Show less' : `Show all ${rows.length}`}
        </button>
      )}
    </section>
  );
}
