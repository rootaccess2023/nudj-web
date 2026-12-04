import { useEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';

import { useApplications, useFollowUps } from '@/api/queries';
import { useAuth } from '@/auth/auth';
import { CompanyMark, IconTile, LoadError, Skeleton } from '@/components/bits';
import { ChevronIcon, GhostIcon, MailIcon, PlusIcon } from '@/components/icons';
import { useTitle } from '@/components/useTitle';
import messagesArt from '@/assets/tools/messages.jpg';
import { useFollowUpActions, withChanges } from '@/features/messages/actions';
import { copyFor, copyKey, saveDraftCopy, sentCopiesSince, useCanWrite, useDraftAllowance, useDraftCopies, writtenCopies, type DraftCopy } from '@/features/messages/copies';
import { ItemDialog, SnoozeDialog } from '@/features/messages/FollowUpDialogs';
import {
  doneDetails,
  FU_CAUGHT_UP,
  FU_FOOTNOTE,
  FU_HOW,
  FU_TYPES,
  fuChecklist,
  fuDraftButton,
  fuDue,
  fuGroups,
  fuHero,
  fuNextUp,
  fuNoun,
  fuQuietSummary,
  fuSentRows,
  fuSentSummary,
  fuSnoozedSummary,
  messageSuggestions,
  offerReplyBy,
  replyLine,
  when,
  type FollowUpNudge,
  type FollowUpsData,
  type FuSentRow,
  type MessageSuggestion,
} from '@/features/messages/followups';
import { CheckIcon, ChevronDownIcon, ClockIcon, EyeOffIcon, MessageIcon, PenIcon, RefreshIcon, ReplyIcon } from '@/features/messages/icons';
import { draftRoute, isStartedKind, messageTitle, writeRoute } from '@/features/messages/kinds';
import { FreeMessagesLine, ProSparkle, Tag } from '@/features/messages/parts';
import { focusToastAction, showToast } from '@/features/messages/toast';
import { ago } from '@/lib/format';
import styles from './Messages.module.css';

/** After Undo: focus on what came back, once it's on the page (an undo the server had already saved comes back after a reload). */
function focusWhenBack(selector: string, tries = 20, delay = 100) {
  setTimeout(() => {
    const el = document.querySelector<HTMLElement>(selector);
    if (el) el.focus();
    else if (tries > 1) focusWhenBack(selector, tries - 1);
  }, delay);
}

/** Hyphenated words ("Thank-you") kept whole, so a line never breaks inside one. */
function keepHyphens(text: string): ReactNode {
  return text.split(/(\S+-\S+)/).map((part, i) => (i % 2 ? <span key={i} style={{ whiteSpace: 'nowrap' }}>{part}</span> : part));
}

/** Monday 00:00 this week ("Sent this week"). */
function weekStart(now: Date) {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  return start;
}

/**
 * Messages (the app's Follow-ups tool, tools/follow-ups): everything the user
 * owes someone. What's due (next up, then still to send), offers to answer,
 * what's written and not sent, what they could write (optional), then gone
 * quiet, snoozed and sent this week. Write a message for anything else.
 */
export function MessagesPage() {
  useTitle('Messages');
  const navigate = useNavigate();
  const { user } = useAuth();
  const followUps = useFollowUps();
  const apps = useApplications();
  const actions = useFollowUpActions();
  const copies = useDraftCopies();
  const canWrite = useCanWrite();
  const allowance = useDraftAllowance();
  const [now] = useState(() => new Date());
  const [item, setItem] = useState<FollowUpNudge | null>(null);
  const [snoozing, setSnoozing] = useState<FollowUpNudge | null>(null);
  /** Just after a pointer Mark sent: the next card's Mark sent, now under the pointer, waits a beat. */
  const [settling, setSettling] = useState(false);
  const [params, setParams] = useSearchParams();

  // With this session's changes, and each reminder's job title as the application has it (it may have been edited since).
  const data = useMemo(() => {
    if (!followUps.data) return null;
    const changed = withChanges(followUps.data as unknown as FollowUpsData, actions.changes);
    const titles = new Map((apps.data ?? []).map((a) => [a.slug, a.job_title]));
    const titled = <T extends { job_application_slug: string; job_title: string }>(n: T) => ({ ...n, job_title: titles.get(n.job_application_slug) ?? n.job_title });
    return { ...changed, nudges: changed.nudges.map(titled), snoozed: changed.snoozed.map(titled) };
  }, [followUps.data, apps.data, actions.changes]);

  // Messages beyond the reminders (the app's useMessages).
  const extra = useMemo(() => {
    const bySlug = new Map((apps.data ?? []).map((a) => [a.slug, a]));
    const written = writtenCopies(copies)
      .filter((c) => isStartedKind(c.kind))
      .map((copy) => {
        const app = copy.kind === 'offer_reply' ? bySlug.get(copy.slug) : undefined;
        return { copy, due: app ? offerReplyBy(app, now) : null };
      });
    const taken = (all: Record<string, DraftCopy>) => (slug: string, kind: DraftCopy['kind']) => !!all[copyKey(slug, kind)];
    const all = messageSuggestions(apps.data ?? [], taken(copies), now);
    const toAnswer = all.filter((s) => s.replyBy);
    const optional = all.filter((s) => !s.replyBy);
    const shown = new Set(all.map((s) => `${s.slug}:${s.kind}`));
    const undismissed = Object.fromEntries(Object.entries(copies).filter(([, c]) => !c.dismissedAt));
    const hidden = messageSuggestions(apps.data ?? [], taken(undismissed), now).filter((s) => !s.replyBy && !shown.has(`${s.slug}:${s.kind}`));
    const dueOffers = [
      ...toAnswer.map((s) => ({ company: s.company, when: s.replyBy! })),
      ...written.filter((w) => w.due).map((w) => ({ company: w.copy.company ?? '', when: w.due!.replyBy })),
    ];
    const notDue = written.filter((w) => !w.due);
    return {
      written,
      toAnswer,
      optional,
      hidden,
      extras: {
        due: dueOffers.length ? { count: dueOffers.length, first: dueOffers[0].company, when: dueOffers[0].when } : null,
        written: notDue.length ? { count: notDue.length, first: messageTitle(notDue[0].copy.kind, notDue[0].copy.company, { short: true }) } : null,
        optional: optional[0]
          ? { count: optional.length, first: `${optional[0].company}’s ${optional[0].kind === 'offer_reply' ? 'offer' : 'rejection'}` }
          : null,
      },
    };
  }, [apps.data, copies, now]);

  // From a link to one reminder (?item=<id>): its dialog opens once the list has it.
  const linked = params.get('item');
  const missed = useRef(false);
  useEffect(() => {
    if (!linked || !data) return;
    const found = data.nudges.find((n) => n.id === linked);
    // Follows the link (?item=), so it can't happen in an event handler.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (found) setItem(found);
    else if (!missed.current) showToast({ message: 'That one’s already done.' });
    missed.current = true;
    setParams({}, { replace: true });
  }, [linked, data, setParams]);

  if (followUps.isPending || apps.isPending) {
    return (
      <div className="page">
        <Skeleton height={200} />
        <Skeleton height={220} />
        <Skeleton height={140} />
      </div>
    );
  }
  if (followUps.error || !data) {
    return (
      <div className="page">
        <h1 className="page-title">Messages</h1>
        <LoadError error={followUps.error} onRetry={() => followUps.refetch()} />
      </div>
    );
  }

  const groups = fuGroups(data, now);
  const next = fuNextUp(groups);
  const checklist = fuChecklist(groups, now);
  const open = groups.today.length + groups.week.length;
  const hero = fuHero(data, now, extra.extras);
  // Nothing due: How this works moves under the list, so the left column isn't short.
  const howLeft = open === 0;

  const sentNudges = new Set(groups.sent.map((n) => n.id));
  const sentReplies: FuSentRow[] = sentCopiesSince(copies, weekStart(now))
    .filter((c) => isStartedKind(c.kind) || !c.nudge || !sentNudges.has(c.nudge))
    .map((c) => ({ id: copyKey(c.slug, c.kind), title: messageTitle(c.kind, c.company), at: c.sentAt! }));
  const sentRows = fuSentRows(groups, sentReplies);
  const sentSummary = fuSentSummary(sentRows, now, open === 0 && !groups.quiet.length && !groups.snoozed.length);

  /** Reminders whose message is written in this browser. */
  const isWritten = (n: FollowUpNudge) => !!copyFor(copies, n.job_application_slug, n.type, { nudge: n.id });
  const draftButton = (n: FollowUpNudge) => fuDraftButton({ allowed: canWrite, written: isWritten(n), allowance });
  // The Write and Draft pages' Back says where it goes.
  const fromHere = { state: { back: 'Messages' } };
  const openDraft = (n: FollowUpNudge) =>
    navigate(draftRoute(n.job_application_slug, { kind: n.type, company: n.company_name, nudge: n.id, ...doneDetails(n, now) }), fromHere);
  const openCopy = (c: DraftCopy) => navigate(draftRoute(c.slug, { kind: c.kind, intent: c.intent, company: c.company, nudge: c.nudge }), fromHere);
  const openWrite = (s: MessageSuggestion) => navigate(writeRoute(s.slug, { kind: s.kind, company: s.company }), fromHere);
  /** Mark sent from a card or a tick. From the keyboard, focus moves to the toast's Undo. */
  // After Undo from the toast, focus comes back to Next up rather than the top of the page.
  const refocusNext = () => focusWhenBack('#next');
  const markSent = (n: FollowUpNudge, keyboard: boolean) => {
    if (!actions.markSent(n, keyboard ? refocusNext : undefined)) return;
    if (keyboard) focusToastAction();
    else setSettling(true);
  };
  /** Not this one: from the keyboard, focus moves to the toast's Undo (the button has gone). */
  const notThis = (n: FollowUpNudge, keyboard: boolean) => {
    actions.notThis(n, keyboard ? refocusNext : undefined);
    if (keyboard) focusToastAction();
  };
  const fromKeyboard = (e: MouseEvent) => e.detail === 0;

  /** Not now. From the keyboard, focus moves to the hidden card's Show (it stays in place), and after Undo back to the restored row. */
  function dismissSuggestion(s: MessageSuggestion, keyboard: boolean) {
    if (!user) return;
    const at = new Date().toISOString();
    const id = `${s.slug}:${s.kind}`;
    saveDraftCopy(user.slug, s.slug, s.kind, {
      kind: s.kind, slug: s.slug, company: s.company, nudge: null, intent: null, subject: '', body: '', edited: false, at, dismissedAt: at,
    });
    const restore = () => {
      saveDraftCopy(user.slug, s.slug, s.kind, null);
      if (keyboard) focusWhenBack(`[data-suggestion="${id}"]`);
    };
    if (keyboard) focusWhenBack('[data-show-hidden]', 20, 0);
    showToast({ message: 'Suggestion hidden', action: { label: 'Undo', onPress: restore } });
  }
  /** Show: every hidden suggestion comes back, and focus goes to the first of them. */
  function showHidden() {
    if (!user || !extra.hidden.length) return;
    const first = extra.hidden[0];
    extra.hidden.forEach((s) => saveDraftCopy(user.slug, s.slug, s.kind, null));
    focusWhenBack(`[data-suggestion="${first.slug}:${first.kind}"]`);
  }

  const hiddenLine = extra.hidden.length > 0 && (
    <div className="card">
      <div className="row" style={{ cursor: 'default' }}>
        <IconTile tone="grey">
          <EyeOffIcon size={20} />
        </IconTile>
        <span className="row-main">
          <span className={styles.summary}>
            {extra.hidden.length} {extra.hidden.length === 1 ? 'suggestion' : 'suggestions'} hidden
          </span>
        </span>
        <button type="button" className="btn-link" data-show-hidden onClick={showHidden}>
          Show
        </button>
      </div>
    </div>
  );

  return (
    <div className={`page ${styles.wide}`}>
      <header className={`page-head ${styles.head}`}>
        <h1 className="page-title">Messages</h1>
        {data.has_applications && (
          <Link to="/messages/new" className="btn btn-primary">
            <PlusIcon width={18} height={18} /> Write a message
          </Link>
        )}
      </header>

      <section className={`${styles.hero} ${data.has_applications ? '' : styles.heroShort}`} aria-label="Summary">
        <img src={messagesArt} alt="" className={styles.heroArt} />
        <span className={styles.heroShade} />
        <div className={styles.heroText}>
          <span className={styles.heroLabel}>{hero.label}</span>
          <span className={styles.heroHeadline}>{hero.headline}</span>
          <span className={styles.heroLine}>{hero.line}</span>
          {hero.more && <span className={styles.heroMore}>{hero.more}</span>}
        </div>
      </section>

      {!data.has_applications ? (
        // The same frame as when there's something to send, so nothing jumps once there is.
        <div className={styles.layout}>
          <div className={styles.col}>
            <div className="card empty">
              <MailIcon width={28} height={28} />
              <p style={{ margin: '8px 0 0', fontWeight: 700, color: 'var(--text)' }}>No messages yet</p>
              <p style={{ margin: 0 }}>Reminders start once you’ve applied somewhere.</p>
              <Link to="/applications/new" className="btn btn-primary" style={{ marginTop: 14 }}>
                <PlusIcon width={18} height={18} /> Add an application
              </Link>
            </div>
          </div>
          <aside className={styles.col} aria-label="How this works">
            <section className={`section ${styles.railHow}`} aria-labelledby="how">
              <h2 id="how" className="label">How this works</h2>
              <HowItWorks />
            </section>
            <p className={styles.footnote}>{FU_FOOTNOTE}</p>
          </aside>
        </div>
      ) : (
        <div className={styles.layout}>
          <div className={styles.col}>
            <FreeMessagesLine allowance={allowance} />

            {next && (
              <section className="section" aria-labelledby="next">
                <h2 id="next" className="label" tabIndex={-1}>Next up</h2>
                <NextUpCard
                  nudge={next}
                  now={now}
                  draft={draftButton(next)}
                  onOpen={() => navigate(`/applications/${next.job_application_slug}`)}
                  onDraft={() => openDraft(next)}
                  key={next.id}
                  settling={settling}
                  onSettled={() => setSettling(false)}
                  onMarkSent={(e) => markSent(next, fromKeyboard(e))}
                  onSnooze={() => setSnoozing(next)}
                  onNotThis={(e) => notThis(next, fromKeyboard(e))}
                />
              </section>
            )}

            {extra.toAnswer.length > 0 && (
              <section className="section" aria-labelledby="answer">
                <h2 id="answer" className="label">To answer</h2>
                <div className="card">
                  {extra.toAnswer.map((s) => (
                    <button key={s.slug} type="button" className="row" onClick={() => openWrite(s)}>
                      <MessageIcon kind={s.kind} due />
                      <span className="row-main">
                        <span className="row-title">{s.title}</span>
                        <Tag text={replyLine(s.replyBy!, s.overdue)} tone={s.overdue ? 'amber' : s.soon ? 'green' : 'plain'} />
                      </span>
                      <ChevronIcon className="chev" />
                    </button>
                  ))}
                </div>
              </section>
            )}

            {open === 0 && !extra.toAnswer.length && !extra.written.length && !extra.optional.length && (
              <div className="card empty">
                <CheckIcon size={28} />
                <p style={{ margin: '8px 0 0', fontWeight: 700, color: 'var(--text)' }}>Nothing to send right now</p>
                <p style={{ margin: 0 }}>{FU_CAUGHT_UP}</p>
              </div>
            )}

            {checklist.length > 0 && (
              <section className="section" aria-labelledby="still">
                <h2 id="still" className="label">Still to send</h2>
                <div className="card">
                  {checklist.map((group) => (
                    <div key={group.key} className={styles.group}>
                      <h3 className={`${styles.deadline} ${group.warn ? styles.deadlineWarn : ''}`}>{group.title}</h3>
                      {group.items.map((n) => (
                        <div key={n.id} className={styles.checkRow}>
                          <button type="button" className="row" onClick={() => setItem(n)}>
                            <CompanyMark name={n.company_name} />
                            <span className="row-main">
                              <span className="row-title">{fuNoun(n)}</span>
                              <span className="row-sub">{n.detail}</span>
                              {isWritten(n) && (
                                <span className={styles.written}>
                                  <PenIcon size={12} /> Written, not sent yet
                                </span>
                              )}
                            </span>
                          </button>
                          <button
                            type="button"
                            className={styles.tick}
                            onClick={(e) => markSent(n, fromKeyboard(e))}
                            aria-label={`Mark ${fuNoun(n).toLowerCase()} as sent`}>
                            <CheckIcon size={16} />
                          </button>
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              </section>
            )}

            {extra.written.length > 0 && (
              <section className="section" aria-labelledby="written">
                <h2 id="written" className="label">Written, not sent</h2>
                <div className="card">
                  {extra.written.map(({ copy, due }) => {
                    const days = Math.floor((now.getTime() - new Date(copy.at).getTime()) / 86_400_000);
                    return (
                      <button key={copyKey(copy.slug, copy.kind)} type="button" className="row" onClick={() => openCopy(copy)}>
                        <MessageIcon kind={copy.kind} due={!!due} />
                        <span className="row-main">
                          <span className="row-title">{messageTitle(copy.kind, copy.company)}</span>
                          <span className="row-sub">
                            {copy.edited ? 'Edited' : 'Written'} {days <= 0 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`}
                          </span>
                          {due && <Tag text={replyLine(due.replyBy, due.overdue)} tone={due.overdue ? 'amber' : due.soon ? 'green' : 'plain'} />}
                        </span>
                        <ChevronIcon className="chev" />
                      </button>
                    );
                  })}
                </div>
              </section>
            )}

            {extra.optional.length > 0 ? (
              <section className="section" aria-labelledby="could">
                <h2 id="could" className={`label ${styles.labelStart}`}>
                  You could write <span className={styles.optional}>Optional</span>
                </h2>
                <div className="card">
                  {extra.optional.map((s) => (
                    <div key={`${s.slug}:${s.kind}`} className={styles.checkRow}>
                      <button type="button" className="row" data-suggestion={`${s.slug}:${s.kind}`} onClick={() => openWrite(s)}>
                        <MessageIcon kind={s.kind} />
                        <span className="row-main">
                          <span className="row-title">{s.title}</span>
                          <span className="row-sub">{s.line}</span>
                        </span>
                      </button>
                      <button type="button" className={styles.notNow} onClick={(e) => dismissSuggestion(s, fromKeyboard(e))} aria-label={`Not now: ${s.title}`}>
                        Not now
                      </button>
                    </div>
                  ))}
                </div>
                {hiddenLine}
              </section>
            ) : (
              hiddenLine
            )}

            {/* With nothing due, How this works fills the list's column (desktop; phones have the footnote). */}
            {howLeft && (
              <section className={`section ${styles.railHow}`} aria-labelledby="how">
                <h2 id="how" className="label">How this works</h2>
                <HowItWorks />
              </section>
            )}
          </div>

          <aside className={styles.col} aria-label="Gone quiet, snoozed and sent">
            {groups.quiet.length > 0 && (
              <Collapsible
                icon={<IconTile tone="grey"><GhostIcon /></IconTile>}
                title={fuQuietSummary(groups).title}
                summary={fuQuietSummary(groups).line}
                rows={groups.quiet.map((q) => (
                  <Link key={q.job_application_slug} to={`/applications/${q.job_application_slug}`} className="row">
                    <CompanyMark name={q.company_name} />
                    <span className="row-main">
                      <span className="row-title">{q.company_name}</span>
                      <span className="row-sub">
                        {q.job_title} · no news since {q.last_activity_at ? ago(q.last_activity_at) : 'you applied'}
                      </span>
                    </span>
                    <ChevronIcon className="chev" />
                  </Link>
                ))}
              />
            )}

            {groups.snoozed.length > 0 && (
              <Collapsible
                icon={<IconTile tone="grey"><ClockIcon /></IconTile>}
                title={fuSnoozedSummary(groups, now)!.title}
                summary={keepHyphens(fuSnoozedSummary(groups, now)!.line)}
                rows={groups.snoozed.map((n) => (
                  <div key={n.id} className="row" style={{ cursor: 'default' }}>
                    <CompanyMark name={n.company_name} />
                    <span className="row-main">
                      <span className="row-title">{fuNoun(n)}</span>
                      <span className="row-sub">Wakes {when(new Date(n.snoozed_until), now, true)}</span>
                    </span>
                    <button type="button" className="btn-link" onClick={() => actions.wake(n)}>
                      Wake now
                    </button>
                  </div>
                ))}
              />
            )}

            {sentRows.length > 0 && (
              <Collapsible
                icon={<IconTile><CheckIcon /></IconTile>}
                title={sentSummary!.title}
                summary={keepHyphens(sentSummary!.line)}
                initiallyOpen={open === 0}
                rows={sentRows.map((row) => (
                  <div key={row.id} className="row" style={{ cursor: 'default' }}>
                    <span className={styles.sentTick}>
                      <CheckIcon size={16} />
                    </span>
                    <span className="row-main">
                      <span className="row-title">{row.title}</span>
                      <span className="row-sub">Sent {when(new Date(row.at), now)}</span>
                    </span>
                  </div>
                ))}
              />
            )}

            {/* Beside what's due it's reference, so it stays folded (desktop; phones have the footnote). */}
            {!howLeft && (
              <div className={styles.desktopOnly}>
                <Collapsible
                  icon={<IconTile tone="grey"><MailIcon size={20} /></IconTile>}
                  title="How reminders work"
                  summary="Thank-yous, follow-ups, nudges and replies"
                  max={FU_HOW.length}
                  rows={howRows()}
                />
              </div>
            )}
            <p className={styles.footnote}>{FU_FOOTNOTE}</p>
          </aside>
        </div>
      )}

      {item && (
        <ItemDialog
          nudge={item}
          now={now}
          draft={draftButton(item)}
          onClose={() => setItem(null)}
          onDraft={() => openDraft(item)}
          onMarkSent={(keyboard) => markSent(item, keyboard)}
          onSnooze={() => setSnoozing(item)}
          onNotThis={(keyboard) => notThis(item, keyboard)}
          onOpenApplication={() => navigate(`/applications/${item.job_application_slug}`)}
        />
      )}
      {snoozing && <SnoozeDialog nudge={snoozing} onSnooze={(until) => actions.snooze(snoozing, until)} onClose={() => setSnoozing(null)} />}
    </div>
  );
}

const fromKeyboardPress = (e: MouseEvent) => e.detail === 0;

/** The one reminder in focus: who, about what, by when, the type's tip and what to do. */
function NextUpCard({
  nudge,
  now,
  draft,
  onOpen,
  onDraft,
  settling,
  onSettled,
  onMarkSent,
  onSnooze,
  onNotThis,
}: {
  nudge: FollowUpNudge;
  now: Date;
  draft: { label: string; pro: boolean };
  onOpen: () => void;
  onDraft: () => void;
  /**
   * Just after the card before it was marked sent: Mark sent waits until the pointer has left it
   * (and at least a second has passed), so a second click on the same spot doesn't tick this one too.
   */
  settling: boolean;
  onSettled: () => void;
  onMarkSent: (e: MouseEvent) => void;
  onSnooze: () => void;
  onNotThis: (e: MouseEvent) => void;
}) {
  const due = fuDue(nudge, now);
  const markRef = useRef<HTMLButtonElement>(null);
  const waited = useRef(false);
  const settled = useRef(onSettled);
  useEffect(() => {
    settled.current = onSettled;
  });
  useEffect(() => {
    if (!settling) return;
    waited.current = false;
    const t = setTimeout(() => {
      waited.current = true;
      if (!markRef.current?.matches(':hover')) settled.current();
    }, 1000);
    return () => clearTimeout(t);
  }, [settling]);
  return (
    <div className={`card ${styles.next}`}>
      <button type="button" className={styles.nextHead} onClick={onOpen}>
        <CompanyMark name={nudge.company_name} size={48} />
        <span className="row-main">
          <span className={styles.nextNoun}>{fuNoun(nudge)}</span>
          <span className="row-sub">{nudge.job_title}</span>
        </span>
        <ChevronIcon className="chev" />
      </button>
      <p className={styles.nextDetail}>{nudge.detail}</p>
      <Tag text={due.text} tone={due.warn ? 'green' : 'plain'} />
      <p className={styles.tip}>{FU_TYPES[nudge.type].tip.replace(/^Send it today\. /, '')}</p>
      <div className={styles.nextActions}>
        <button
          ref={markRef}
          type="button"
          onPointerLeave={() => settling && waited.current && onSettled()}
          className={`btn btn-primary ${settling ? styles.settling : ''}`}
          aria-disabled={settling || undefined}
          onClick={(e) => !(settling && !fromKeyboardPress(e)) && onMarkSent(e)}>
          Mark sent
        </button>
        <button type="button" className="btn btn-secondary" onClick={onDraft}>
          {draft.pro ? <ProSparkle /> : <PenIcon size={18} />} {draft.label}
        </button>
        <span className={styles.textActions}>
          <button type="button" className="btn-link" onClick={onSnooze}>
            Snooze
          </button>
          {nudge.type === 'follow_up_suggestion' && (
            <button type="button" className="btn-link" onClick={onNotThis}>
              Not this one
            </button>
          )}
        </span>
      </div>
    </div>
  );
}

/** A summary row (Gone quiet, Snoozed, Sent this week) that opens to its rows: 3, then "Show all N". */
function Collapsible({
  summary,
  title,
  icon,
  rows,
  initiallyOpen = false,
  max = 3,
}: {
  summary: ReactNode;
  title?: string;
  icon?: ReactNode;
  rows: ReactNode[];
  initiallyOpen?: boolean;
  /** Rows shown before "Show all N". */
  max?: number;
}) {
  const [open, setOpen] = useState(initiallyOpen);
  const [all, setAll] = useState(false);
  return (
    <div className="card">
      <button type="button" className={`row ${styles.foldHead}`} aria-expanded={open} onClick={() => setOpen(!open)}>
        {icon}
        <span className="row-main">
          {title && <span className="row-title">{title}</span>}
          <span className={title ? 'row-sub' : styles.summary}>{summary}</span>
        </span>
        <ChevronDownIcon className="chev" style={{ transform: open ? 'rotate(180deg)' : undefined }} />
      </button>
      {open && (
        <>
          {all ? rows : rows.slice(0, max)}
          {rows.length > max && (
            <button type="button" className={`row ${styles.showAll}`} onClick={() => setAll(!all)}>
              {all ? 'Show less' : `Show all ${rows.length}`}
            </button>
          )}
        </>
      )}
    </div>
  );
}

const HOW_ICONS = [MailIcon, RefreshIcon, ClockIcon, ReplyIcon];

/** What lands on Messages and when, a row each with its icon. */
const howRows = () =>
  FU_HOW.map(([title, body], i) => {
    const Glyph = HOW_ICONS[i];
    return (
      <div key={title} className="row" style={{ cursor: 'default' }}>
        <IconTile tone="grey">
          <Glyph size={20} />
        </IconTile>
        <span className="row-main">
          <span className="row-title">{title}</span>
          <span className="row-sub">{body}</span>
        </span>
      </div>
    );
  });

function HowItWorks() {
  return <div className="card">{howRows()}</div>;
}
