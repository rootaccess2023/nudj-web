import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';

import { ApiError } from '@/api/client';
import { keys, useApplication, useEvents } from '@/api/queries';
import { CompanyMark, LoadError, Skeleton, StagePill } from '@/components/bits';
import { Dialog } from '@/components/Dialog';
import { useTitle } from '@/components/useTitle';
import { BackIcon, ChevronIcon, LinkIcon, MailIcon, PlusIcon } from '@/components/icons';
import { useApplicationActions, useArchiveActions, usePrep } from '@/features/applications/data';
import {
  aboutMode, alsoDue, applicationPeople, bookedInterviews, currentInterview, formatDate, hasAbout, isClosedStage, listModel, meetingUrl, nextCardState,
  parseDate, reopenStage, toListed, roleFacts, safeWebUrl, savedLine, stageLabel, stepAction, STEP_BUTTON, timelineFolded, timelineRows,
  type AboutMode, type Application,
} from '@/features/applications/model';
import { NextCard } from '@/features/applications/NextCard';
import {
  ArchiveIcon, BellIcon, DocIcon, DownIcon, EditIcon, ExternalIcon, HelpIcon, KindTile, Menu, MoreIcon, UndoIcon,
  type MenuItem,
} from '@/features/applications/ui';
import { day, time } from '@/lib/format';
import type { ApplicationContact, JobApplication } from '@/types/job-application';
import f from '@/features/applications/applications.module.css';
import styles from './ApplicationDetail.module.css';

/**
 * One application (the app's DetailV3), in the Applications pane: who and
 * which stage, the one thing to do next (the Next card), "What happened?",
 * then About the role, People and the Timeline.
 */
export function ApplicationDetail({ slug }: { slug: string }) {
  const { data, error, isPending, refetch } = useApplication(slug);
  const events = useEvents(slug);

  if (isPending) {
    return (
      <div className={styles.wrap}>
        <Skeleton height={80} />
        <Skeleton height={160} />
        <Skeleton height={240} />
      </div>
    );
  }
  if (error) {
    return (
      <div className={styles.wrap}>
        <BackLink />
        {error instanceof ApiError && error.status === 404 ? (
          <div className="card empty">
            <p style={{ margin: '0 0 4px', fontWeight: 700, color: 'var(--text)' }}>Application not found</p>
            <p style={{ margin: '0 0 16px' }}>It may have been removed, or the link is no longer valid.</p>
            <Link to="/applications" className="btn btn-secondary">Back to applications</Link>
          </div>
        ) : (
          <LoadError error={error} onRetry={() => refetch()} />
        )}
      </div>
    );
  }
  return (
    <Detail
      application={data.job_application as Application}
      reason={data.briefing?.reason?.trim() || null}
      events={events.data ?? null}
      eventsError={events.error}
      onRetryEvents={() => events.refetch()}
    />
  );
}

const BackLink = () => (
  <Link to="/applications" className={styles.back}>
    <BackIcon size={18} /> Applications
  </Link>
);

function Detail({ application, reason, events, eventsError, onRetryEvents }: {
  application: Application;
  reason: string | null;
  events: import('@/types/application-event').ApplicationEvent[] | null;
  eventsError: Error | null;
  onRetryEvents: () => void;
}) {
  const navigate = useNavigate();
  const client = useQueryClient();
  const [why, setWhy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [alsoOpen, setAlsoOpen] = useState(false);
  const { archive, restore } = useArchiveActions();
  const now = new Date();
  const list = events ?? [];
  const archived = !!application.archived_at;
  const base = `/applications/${application.slug}`;

  const interview = currentInterview(list, now);
  const prep = usePrep(interview?.event.slug ?? null).data ?? null;
  const actions = useApplicationActions(application, prep?.slug ?? null);
  const ready = !!interview && (actions.readyFor === interview.event.slug || !!prep?.progress.ready);
  const computed = events ? nextCardState(application, list, now, prep?.progress ?? null) : null;
  const card = actions.debrief?.card ?? computed;
  const about = aboutMode(application, card);
  const people = applicationPeople(application, list);
  const also = alsoDue(application, card, now);
  // Another interview booked after the one the card is about.
  const nextRound = card && (card.kind === 'prep' || card.kind === 'soon')
    ? bookedInterviews(list).filter((b) => b.status === 'scheduled' && b.at > card.interview.at).sort((a, b) => a.at.getTime() - b.at.getTime())[0]?.at ?? null
    : null;
  const jobUrl = safeWebUrl(application.job_url);
  const hasPost = !!application.has_job_post;
  const call = card?.kind === 'soon' ? meetingUrl(card.interview.event) : null;
  // Under a dialog route (…/edit), the dialog names the tab.
  const { pathname, state } = useLocation();
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if ((state as { focus?: string } | null)?.focus === 'detail') headingRef.current?.focus();
  }, [state]);
  useTitle(pathname === base ? application.company_name : undefined);
  const showAbout = about === 'lead' || hasAbout(application) || about === 'open';
  // The saved post has its row in About the role; the header link is for the bare job link.
  const headerJobLink = (jobUrl || hasPost) && !(hasPost && showAbout);
  const contactName = people.find((p) => p.name.trim())?.name.trim().split(/\s+/)[0];

  const openPrep = (eventSlug: string) => navigate(`/interviews/${eventSlug}/prep`);
  const openJobPost = () => (hasPost ? navigate(`${base}/job-post`) : jobUrl && window.open(jobUrl, '_blank', 'noopener'));
  const logUpdate = (type?: string) => navigate(`${base}/update${type ? `?type=${type}` : ''}`);

  /** Archive at once (the toast has Undo), then open the next application in the list, as the list orders them. */
  async function doArchive() {
    setBusy(true);
    const next = nextInList(client.getQueryData<JobApplication[]>(keys.applications) ?? [], application.slug);
    if (!(await archive(application))) return setBusy(false);
    const phone = window.matchMedia('(max-width: 860px)').matches;
    // Focus follows: to the next application's name, or the list heading.
    navigate(next && !phone ? `/applications/${next}` : '/applications', { state: { focus: next && !phone ? 'detail' : 'list' } });
  }
  async function doRestore() {
    setBusy(true);
    await restore(application);
    setBusy(false);
  }

  const whyItem: MenuItem[] = reason ? [{ label: 'Why this suggestion?', icon: <HelpIcon size={18} />, onSelect: () => setWhy(true) }] : [];
  const menu: MenuItem[] = archived
    ? [{ label: 'Restore', icon: <UndoIcon size={18} />, onSelect: doRestore }, ...whyItem]
    : [
        { label: 'Edit details', icon: <EditIcon size={18} />, onSelect: () => navigate(`${base}/edit`) },
        { label: application.next_action ? 'Edit reminder' : 'Set reminder', icon: <BellIcon size={18} />, onSelect: () => navigate(`${base}/reminder`) },
        ...whyItem,
        { label: 'Archive', icon: <ArchiveIcon size={18} />, destructive: true, divider: true, onSelect: doArchive },
      ];

  const aboutSection = (mode: AboutMode) => (
    <AboutRole
      key={mode}
      application={application}
      mode={mode}
      editable={!archived}
      onOpenJobPost={() => navigate(`${base}/job-post`)}
    />
  );

  return (
    <article className={styles.wrap}>
      <BackLink />

      <header className={styles.head}>
        <CompanyMark name={application.company_name} size={52} />
        <div className={styles.headText}>
          <h1 ref={headingRef} tabIndex={-1} className={styles.company}>{application.company_name}</h1>
          <p className={styles.role}>{application.job_title}</p>
        </div>
        <Menu label="More actions" items={menu}>
          <MoreIcon />
        </Menu>
          <div className={styles.meta}>
            {archived ? (
              <StagePill stage={application.stage} />
            ) : (
              <Link to={`${base}/status`} className={styles.stageLink} aria-label={`Status: ${stageLabel(application.stage)}. Change status`}>
                <StagePill stage={application.stage} />
                <DownIcon className={styles.stageChevron} />
              </Link>
            )}
            {headerJobLink && (
              <button type="button" className={styles.metaLink} onClick={openJobPost}>
                {hasPost ? <DocIcon size={16} /> : <LinkIcon />} Job post
              </button>
            )}
            {!archived && (
              <Link to={`${base}/write`} className={styles.metaLink}>
                <MailIcon width={16} height={16} /> Message
              </Link>
            )}
          </div>
      </header>

      {about === 'lead' && aboutSection('open')}

      {archived ? (
        <div className={styles.archived}>
          <ArchiveIcon />
          <div className={styles.archivedText}>
            <span>Archived{parseDate(application.archived_at) ? ` ${formatDate(parseDate(application.archived_at)!)}` : ''}. Its history is kept below. Restore it to put it back in your lists.</span>
            <div>
              <button type="button" className="btn btn-primary" onClick={doRestore} disabled={busy}>{busy ? 'Restoring…' : 'Restore'}</button>
            </div>
          </div>
        </div>
      ) : (
        card && (
          <NextCard
            card={card}
            also={also}
            nextRound={nextRound}
            onOpenAlso={() => setAlsoOpen(true)}
            actions={{
              ready,
              debriefed: actions.debrief?.answer ?? null,
              onContinuePrep: () => (card.kind === 'prep' || card.kind === 'soon') && openPrep(card.interview.event.slug),
              onReady: () => card.kind === 'prep' && actions.markReady(card.interview.event.slug),
              onDebrief: (answer) => actions.answerDebrief(card, answer),
              onAddDeadline: () => navigate(`${base}/reminder?preset=deadline`),
              onReviewOffer: () =>
                card.kind === 'offer' && card.offerEvent ? navigate(`${base}/events/${card.offerEvent.slug}`) : logUpdate('offer_received'),
              onAskForTime: () => navigate(`${base}/write?kind=offer_reply&intent=ask_for_time`),
              onKeepWaiting: () => card.kind === 'quiet' && actions.keepWaiting(card.snoozeUntil),
              onCloseIt: () => actions.moveStage('rejected', 'Closed'),
              onChangeReminder: () => navigate(`${base}/reminder`),
              onFinishStep: () => card.kind === 'step' && actions.finishStep(card.action),
              onFollowedUp: () => actions.record({ type: 'follow_up_sent' }, 'Follow-up logged'),
              onRemindOn: actions.remindOn,
              onApplied: () => actions.moveStage('applied', 'Marked as applied'),
              onOpenJobPost: jobUrl || hasPost ? openJobPost : null,
              onThankYou: () => actions.record({ type: 'thank_you_sent' }, 'Thank-you logged'),
              onJoinCall: call ? () => window.open(call, '_blank', 'noopener') : null,
              onOpenNotes: () => card.kind === 'soon' && openPrep(card.interview.event.slug),
              onReopen: () => {
                const to = reopenStage(application, list);
                actions.moveStage(to, `Reopened · ${stageLabel(to)}`);
              },
              reply:
                application.stage === 'rejected'
                  ? { label: contactName ? `Reply to ${contactName}` : 'Reply to the rejection', onClick: () => navigate(`${base}/write?kind=rejection_reply`) }
                  : null,
            }}
          />
        )
      )}

      {/* Logging is the most common reason to open an application: always here, under the card. */}
      {!archived && card?.kind !== 'after' && (
        <button type="button" className={styles.logRow} onClick={() => logUpdate()}>
          <span className={styles.logPlus}><PlusIcon size={16} /></span>
          What happened?
        </button>
      )}

      {about !== 'lead' && showAbout && aboutSection(about)}

      <People
        people={people}
        savedCount={application.contacts?.length ?? 0}
        onEdit={archived ? undefined : (index) => navigate(`${base}/person${index === null ? '' : `?index=${index}`}`)}
        showEmpty={about === 'open' && (application.stage === 'interview' || application.stage === 'offer')}
      />

      <Timeline application={application} events={events} error={eventsError} onRetry={onRetryEvents} onOpen={(event) => navigate(`${base}/events/${event}`)} />

      <p className="muted" style={{ fontSize: 13, margin: 0 }}>Updated {day(application.updated_at)} at {time(application.updated_at)}</p>

      {why && reason && (
        <Dialog title="Why this suggestion?" onClose={() => setWhy(false)} footer={<button type="button" className="btn btn-primary" onClick={() => setWhy(false)}>OK</button>}>
          <p style={{ margin: 0 }}>{reason}</p>
        </Dialog>
      )}
      {alsoOpen && application.next_action && (
        <Dialog
          title="Also due"
          onClose={() => setAlsoOpen(false)}
          footer={
            <>
              <button type="button" className="btn btn-secondary" onClick={() => navigate(`${base}/reminder`)}>Change date</button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  setAlsoOpen(false);
                  actions.finishStep(stepAction(application.next_action!, application.stage));
                }}>
                {STEP_BUTTON[stepAction(application.next_action, application.stage)]}
              </button>
            </>
          }>
          <p style={{ margin: 0 }}>{application.next_action}</p>
        </Dialog>
      )}
    </article>
  );
}

/** About the role: the facts, the job post's summary, the saved post, your notes. Open, or one line that opens. */
function AboutRole({ application, mode, editable, onOpenJobPost }: { application: Application; mode: AboutMode; editable: boolean; onOpenJobPost: () => void }) {
  const [open, setOpen] = useState(mode !== 'collapsed');
  const [more, setMore] = useState(false);
  const base = `/applications/${application.slug}`;
  const facts = roleFacts(application);
  const summary = application.job_summary?.trim();
  const notes = application.notes?.trim();
  const hasPost = !!application.has_job_post;
  const empty = !facts.length && !summary && !notes;
  const postRow = hasPost || editable ? (
    <button type="button" className={styles.aboutRow} onClick={onOpenJobPost}>
      <DocIcon size={18} />
      {hasPost ? (
        <span className="row-main">
          <span className="row-title">Job post</span>
          {application.job_post_captured_at && <span className="row-sub">{savedLine(application.job_post_captured_at, application.job_url)}</span>}
        </span>
      ) : (
        <span className={styles.addLabel}>Save the job post</span>
      )}
      {hasPost && <ChevronIcon className="chev" />}
    </button>
  ) : null;

  return (
    <section className="section" aria-labelledby="about">
      <h2 id="about" className={styles.h2}>About the role</h2>
      <div className="card">
        {empty ? (
          <>
            {editable && (
              <Link to={`${base}/edit`} className={styles.aboutRow}>
                <PlusIcon size={18} /> <span className={styles.addLabel}>Add salary and notes</span>
              </Link>
            )}
            {postRow}
          </>
        ) : !open ? (
          <button type="button" className={styles.aboutRow} onClick={() => setOpen(true)} aria-expanded={false}>
            <span className="row-main" style={{ fontWeight: 600 }}>{facts.join(' · ') || (summary ? 'Summary of the job post' : 'Your notes')}</span>
            <DownIcon />
          </button>
        ) : (
          <>
            {(facts.length > 0 || summary) && (
              <div className={styles.aboutBlock}>
                {facts.length > 0 && <strong>{facts.join(' · ')}</strong>}
                {summary && (
                  <>
                    <p className={`${styles.summary} ${more ? '' : styles.clamp}`}>{summary}</p>
                    {summary.length > 180 && (
                      <button type="button" className="btn-link" style={{ alignSelf: 'flex-start', minHeight: 28 }} onClick={() => setMore(!more)}>
                        {more ? 'Less' : 'More'}
                      </button>
                    )}
                  </>
                )}
              </div>
            )}
            {postRow}
            {notes ? (
              editable ? (
                <Link to={`${base}/edit?focus=notes`} className={`${styles.aboutBlock} ${styles.notesLink}`} title="Edit your notes">
                  <span className={styles.notesHead}>Your notes <EditIcon size={15} /></span>
                  <span className={styles.summary}>{notes}</span>
                </Link>
              ) : (
                <div className={styles.aboutBlock}>
                  <span className={styles.notesHead}>Your notes</span>
                  <span className={styles.summary}>{notes}</span>
                </div>
              )
            ) : (
              editable && (
                <Link to={`${base}/edit?focus=notes`} className={styles.aboutRow}>
                  <PlusIcon size={18} /> <span className={styles.addLabel}>Add your notes</span>
                </Link>
              )
            )}
          </>
        )}
      </div>
    </section>
  );
}

const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join('');

/** People: who's involved, with ways to reach them, and Edit for those saved. */
function People({ people, savedCount, onEdit, showEmpty }: {
  people: ApplicationContact[];
  savedCount: number;
  onEdit?: (index: number | null) => void;
  showEmpty: boolean;
}) {
  if (!people.length && !(onEdit && showEmpty)) return null;
  return (
    <section className="section" aria-labelledby="people">
      <h2 id="people" className={styles.h2}>People</h2>
      <div className="card">
        {people.map((person, i) => {
          const linkedin = safeWebUrl(person.linkedin_url);
          return (
            <div key={`${person.name}-${i}`} className="row" style={{ cursor: 'default' }}>
              <span className={styles.avatar}>{initials(person.name)}</span>
              <span className="row-main">
                <span className="row-title">{person.name}</span>
                {person.role && <span className="row-sub">{person.role}</span>}
              </span>
              <span className={styles.personLinks}>
                {person.email && <a href={`mailto:${person.email}`} aria-label={`Email ${person.name}`}><MailIcon width={15} height={15} /> Email</a>}
                {linkedin && <a href={linkedin} target="_blank" rel="noreferrer">LinkedIn <ExternalIcon size={13} /></a>}
                {onEdit && i < savedCount && <button type="button" className="btn-link" onClick={() => onEdit(i)}>Edit</button>}
              </span>
            </div>
          );
        })}
        {onEdit && (
          <button type="button" className="row" onClick={() => onEdit(null)}>
            <span className={`${styles.avatar} ${styles.addAvatar}`}><PlusIcon size={18} /></span>
            <span className={styles.addLabel}>{people.length ? 'Add person' : 'Add the recruiter or hiring manager'}</span>
          </button>
        )}
      </div>
    </section>
  );
}

/** Timeline: newest first; a long one folded to the rows that matter, then "See all n". */
function Timeline({ application, events, error, onRetry, onOpen }: {
  application: Application;
  events: import('@/types/application-event').ApplicationEvent[] | null;
  error: Error | null;
  onRetry: () => void;
  onOpen: (eventSlug: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const rows = events ? timelineRows(events, new Date(), application) : null;
  const folded = rows ? timelineFolded(rows) : [];
  const visible = expanded ? (rows ?? []) : folded;
  return (
    <section className="section" aria-labelledby="timeline">
      <h2 id="timeline" className={styles.h2}>Timeline</h2>
      {!rows ? (
        error ? <LoadError error={error} onRetry={onRetry} /> : <Skeleton height={160} />
      ) : rows.length === 0 ? (
        <p className="muted" style={{ margin: 0 }}>Nothing logged yet.</p>
      ) : (
        <div className="card">
          {visible.map((row) => {
            const content = (
              <>
                <KindTile kind={row.icon} size={32} />
                <span className="row-main">
                  <span className={styles.eventTitle}>
                    {row.title}
                    {row.reply && <span className={f.tag}>REPLY</span>}
                  </span>
                  {row.sub && <span className="row-sub" style={row.isNote ? { color: 'var(--text)' } : undefined}>{row.sub}</span>}
                </span>
                {row.date && <span className={styles.eventDate}>{row.date}</span>}
              </>
            );
            return row.openable ? (
              <button key={row.slug} type="button" className={`row ${styles.event}`} onClick={() => onOpen(row.slug)}>
                {content}
                <ChevronIcon className="chev" />
              </button>
            ) : (
              <div key={row.slug} className={`row ${styles.event}`} style={{ cursor: 'default' }}>
                {content}
                <span className={styles.chevSpace} aria-hidden="true" />
              </div>
            );
          })}
          {folded.length < rows.length && (
            <button type="button" className={`row ${styles.more}`} onClick={() => setExpanded(!expanded)} aria-expanded={expanded}>
              {expanded ? 'Show less' : `See all ${rows.length}`}
              <DownIcon style={expanded ? { transform: 'rotate(180deg)' } : undefined} />
            </button>
          )}
        </div>
      )}
    </section>
  );
}

/** The application after this one in the list's order (else the one before), to open after archiving it. */
function nextInList(applications: JobApplication[], slug: string): string | null {
  const open = listModel(applications.filter((a) => !a.archived_at && !isClosedStage(a.stage)).map((a) => toListed(a))).groups.flatMap((g) => g.rows);
  const at = open.findIndex((a) => a.slug === slug);
  if (at < 0) return null;
  return (open[at + 1] ?? open[at - 1])?.slug ?? null;
}
