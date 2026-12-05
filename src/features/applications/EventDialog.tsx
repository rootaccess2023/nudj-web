import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';

import { useEvents } from '@/api/queries';
import { LoadError, Skeleton } from '@/components/bits';
import { Dialog } from '@/components/Dialog';
import { useTitle } from '@/components/useTitle';
import type { ApplicationEvent } from '@/types/application-event';
import { usePrep } from './data';
import { useTarget } from './dialog';
import {
  dayAndTime, eventDate, formatDate, formatDateTime, inJoinWindow, INTERVIEW_FORMAT_LABELS, meetingUrl, metaFormat, offerDeadline, parseDate,
  prepButton, safeWebUrl, scheduledLabel, type Application,
} from './model';
import { BulbIcon, ExternalIcon, SheetContext } from './ui';
import styles from './applications.module.css';

const TITLES: Record<string, string> = { interview_scheduled: 'Prepare for interview', offer_received: 'Your offer', assessment_received: 'Assessment' };

/** One scheduled event in detail (an interview, an offer, an assessment), with what to do next. */
export function EventDialog() {
  const { event: eventSlug = '' } = useParams();
  const { slug, query, application, close } = useTarget();
  const events = useEvents(slug);
  const event = events.data?.find((e) => e.slug === eventSlug) ?? null;
  const loading = query.isPending || events.isPending;
  const error = query.error ?? events.error;
  const title = (event && TITLES[event.event_type]) ?? 'Details';
  useTitle(title);

  return (
    <Dialog title={title} onClose={close}>
      {application && events.data && event ? (
        <EventDetail application={application} events={events.data} event={event} />
      ) : loading ? (
        <Skeleton height={200} />
      ) : error ? (
        <LoadError error={error} onRetry={() => { query.refetch(); events.refetch(); }} />
      ) : (
        <div className="empty" style={{ padding: '16px 0' }}>
          <p style={{ margin: '0 0 4px', fontWeight: 700, color: 'var(--text)' }}>Not found</p>
          <p style={{ margin: 0 }}>This event may have been removed or replaced.</p>
        </div>
      )}
    </Dialog>
  );
}

function EventDetail({ application, events, event }: { application: Application; events: ApplicationEvent[]; event: ApplicationEvent }) {
  const navigate = useNavigate();
  const base = `/applications/${application.slug}`;
  const isOffer = event.event_type === 'offer_received';
  // An offer's deadline can be changed later (as a reminder), so read it the way the Next card does.
  const at = isOffer ? offerDeadline(application, events) : parseDate(event.scheduled_at);
  const now = new Date();
  const passed = !!at && at < now;
  const readOnly = !!application.archived_at;
  const isInterview = event.event_type === 'interview_scheduled';
  const outcome = isInterview
    ? events.filter((e) => e.created_at > event.created_at).sort((a, b) => a.created_at.localeCompare(b.created_at))
        .find((e) => e.event_type === 'interview_completed' || e.event_type === 'interview_cancelled')
    : undefined;
  const format = metaFormat(event);
  const jobUrl = safeWebUrl(application.job_url);
  const prep = usePrep(isInterview ? event.slug : null).data ?? null;
  const callUrl = isInterview && at && inJoinWindow(at, now) ? meetingUrl(event) : null;
  const prepCount = prep && !prep.progress.ready && prep.progress.total > 0 ? ` · ${prep.progress.done} of ${prep.progress.total}` : '';
  const update = (type: string, extra = '') => navigate(`${base}/update?type=${type}&from=event&event=${event.slug}${extra}`, { replace: true });
  const changeDeadline = () => navigate(`${base}/reminder?preset=deadline`, { replace: true });
  const prepPath = `/interviews/${event.slug}/prep`;
  const [tipsOpen, setTipsOpen] = useState(false);

  return (
    <>
      <SheetContext application={application} />
      <dl className="card" style={{ margin: 0 }}>
        <Fact label={at ? scheduledLabel(event.event_type) : isOffer ? 'Respond by' : 'Recorded'}
          value={at ? `${dayAndTime(at)}${passed ? ' (passed)' : ''}` : isOffer ? 'No deadline yet' : formatDate(new Date(eventDate(event)))}
          detail={at ? formatDateTime(at) : undefined}
          action={isOffer && !readOnly ? { label: at ? 'Change' : 'Add', onClick: changeDeadline } : undefined} />
        {isInterview && format && <Fact label="Format" value={INTERVIEW_FORMAT_LABELS[format]} />}
        {isInterview && jobUrl && (
          <div className="row" style={{ cursor: 'default' }}>
            <span className="row-main">
              <dt className="row-sub">Job post</dt>
              <dd style={{ margin: 0 }}>
                <a href={jobUrl} target="_blank" rel="noreferrer" style={{ fontWeight: 700, textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  Open the posting <ExternalIcon size={14} />
                </a>
              </dd>
            </span>
          </div>
        )}
        {outcome && <Fact label={outcome.event_type === 'interview_completed' ? 'Completed' : 'Cancelled'} value={formatDate(new Date(eventDate(outcome)))} />}
      </dl>

      <section className="section">
        <h3 className="label">{isOffer ? 'What you recorded' : isInterview ? 'About this interview' : 'Notes'}</h3>
        <p style={{ margin: 0, whiteSpace: 'pre-line' }} className={event.notes ? undefined : 'muted'}>
          {event.notes ?? (isOffer ? 'No offer details recorded yet.' : 'No notes yet.')}
        </p>
      </section>

      {isInterview && !!application.notes?.trim() && (
        <section className="section">
          <h3 className="label">Your notes</h3>
          <p style={{ margin: 0, whiteSpace: 'pre-line' }}>{application.notes.trim()}</p>
        </section>
      )}

      {isOffer && !outcome && (
        <section className={styles.tips} aria-labelledby="offer-tips">
          <h3 id="offer-tips" className={styles.tipsHead}><BulbIcon size={16} /> Before you decide</h3>
          {/* On phones it folds to one line, with More. */}
          <p className={`${styles.tipsText} ${tipsOpen ? '' : styles.tipsFolded}`}>Get the details in writing (pay, start date, benefits), compare it with your other applications, and note any questions for the recruiter.</p>
          {!tipsOpen && <button type="button" className={`btn-link ${styles.tipsMore}`} onClick={() => setTipsOpen(true)}>More</button>}
        </section>
      )}

      {!readOnly && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, paddingTop: 4 }}>
          {isInterview && !outcome ? (
            <>
              {callUrl ? (
                <a href={callUrl} target="_blank" rel="noreferrer" className="btn btn-primary" autoFocus>Join call</a>
              ) : (
                <button type="button" className="btn btn-primary" autoFocus onClick={() => (passed ? update('interview_completed') : navigate(prepPath))}>
                  {passed ? 'Mark interview completed' : `${prepButton(prep?.progress ?? null, false)}${prepCount}`}
                </button>
              )}
              <div className={styles.outcomes} role="group" aria-label="What happened to it">
                <button type="button" className="btn btn-secondary" onClick={() => update('interview_scheduled', `&reschedules=${event.slug}`)}>Reschedule</button>
                {(!passed || callUrl) && (
                  <button type="button" className="btn btn-secondary" onClick={() => update('interview_completed')}>{at && at > now ? 'Done early' : 'Mark done'}</button>
                )}
                <button type="button" className="btn btn-secondary" onClick={() => update('interview_cancelled')}>It was cancelled</button>
              </div>
            </>
          ) : isOffer && !outcome ? (
            <>
              <button type="button" className="btn btn-primary" autoFocus onClick={() => navigate(`${base}/write?kind=offer_reply`)}>Write a reply</button>
              <button type="button" className="btn btn-secondary" onClick={() => navigate(`${base}/write?kind=offer_reply&intent=ask_for_time`)}>Need more time?</button>
            </>
          ) : (
            <>
              <button type="button" className="btn btn-primary" autoFocus onClick={() => update('note_added')}>Add a note</button>
              {!isInterview && (
                <button type="button" className="btn btn-secondary" onClick={() => navigate(`${base}/reminder`, { replace: true })}>
                  {application.next_action ? 'Mark done or reschedule' : 'Set a reminder'}
                </button>
              )}
            </>
          )}
        </div>
      )}
    </>
  );
}

function Fact({ label, value, detail, action }: { label: string; value: string; detail?: string; action?: { label: string; onClick: () => void } }) {
  return (
    <div className="row" style={{ cursor: 'default', minHeight: 56 }} title={detail}>
      <span className="row-main">
        <dt className="row-sub">{label}</dt>
        <dd style={{ margin: 0, fontWeight: 600 }}>{value}</dd>
      </span>
      {action && <button type="button" className="btn-link" style={{ minHeight: 44 }} onClick={action.onClick}>{action.label}</button>}
    </div>
  );
}
