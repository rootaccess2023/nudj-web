import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Link, Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router';

import { ApiError, MESSAGES } from '@/api/client';
import { useApplication } from '@/api/queries';
import { useAuth } from '@/auth/auth';
import { CompanyMark } from '@/components/bits';
import { Dialog } from '@/components/Dialog';
import { hideToast } from '@/components/Toast';
import { BackIcon, MailIcon } from '@/components/icons';
import { useTitle } from '@/components/useTitle';
import { forgetChange } from './actions';
import { DraftError, fetchDraft, markDraftSent, undismissNudge, undoUpdate, type StartedMessage } from './api';
import { copyFor, noteDailyDrafts, noteDraftUsage, saveDraftCopy, useCanWrite, useDailyDrafts, useDraftAllowance, useDraftCopies, type DraftCopy } from './copies';
import { FU_TYPES, type FollowUpType } from './followups';
import { AlertIcon, CheckCircleIcon, CloudOffIcon, CopyIcon, ExitIcon, MoonIcon, PenIcon, RefreshIcon } from './icons';
import {
  draftsMonth,
  draftsResetOn,
  INTENT_LABELS,
  INTENT_QUESTIONS,
  isDraftKind,
  isStartedKind,
  mailtoUrl,
  MESSAGE_NOUNS,
  messageTitle,
  placeholdersIn,
  type DraftIntent,
  type DraftKind,
  type DraftProblem,
  type DraftUsage,
  type MessageDraft,
  writeRoute,
} from './kinds';
import { FreeMessagesLine, ProCard } from './parts';
import { focusToastAction, showToast } from './toast';
import styles from './messages.module.css';

type Shown = Exclude<DraftProblem, 'pro_required' | 'free_draft_limit'>;
/** `ownWay`: the user can still write it themselves and mark it sent here. */
const PROBLEMS: Record<Shown, { title: string; message: string; retry: boolean; icon: ReactNode; ownWay: boolean }> = {
  offline: { title: 'No connection', message: 'Messages are written online. Check your connection and try again.', retry: true, icon: <CloudOffIcon size={24} />, ownWay: true },
  unavailable: { title: 'Couldn’t write it', message: 'Something went wrong on our side.', retry: true, icon: <AlertIcon size={24} />, ownWay: true },
  draft_limit: { title: 'That’s today’s messages', message: 'Nudj can write more from midnight. Or write this one yourself now.', retry: false, icon: <MoonIcon size={24} />, ownWay: true },
  nothing_to_send: { title: 'Nothing to send', message: 'There’s no thank-you or follow-up due for this application right now.', retry: false, icon: <CheckCircleIcon size={24} />, ownWay: false },
};

/** Write another that couldn't be written: said over the message they have, which stays. */
const WRITE_ANOTHER_PROBLEMS: Partial<Record<DraftProblem, { message: string; tone?: 'error' }>> = {
  draft_limit: { message: 'That’s today’s messages. You can write another tomorrow.' },
  offline: { message: 'No connection, so this one stays. Try again when you’re online.', tone: 'error' },
  unavailable: { message: 'Couldn’t write another just now. This one stays.', tone: 'error' },
};

type State = { status: 'loading'; regenerating: boolean } | { status: 'ready'; kind: DraftKind } | { status: 'problem'; problem: DraftProblem; limit: number | null };
/** A question before going on. `primary` is the safe, suggested choice; focus starts on it. */
type Confirm = { title: string; message: string; primary: { label: string; onClick: () => void }; secondary: { label: string; onClick: () => void } };

/**
 * The Draft page (`/applications/:slug/draft`, the app's Draft sheet): a
 * drafted thank-you, follow-up, nudge or reply, written as a letter to edit.
 * The user copies it or opens it in their mail app, and marks it sent here;
 * Nudj never sends anything itself. Edits are kept in this browser, so leaving
 * for Mail loses nothing. Opened from a reminder (`nudge`, `title`), Mark sent
 * also ticks it off.
 */
export function DraftPage() {
  const { slug = '' } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const app = useApplication(slug);
  const client = useQueryClient();
  const { user } = useAuth();
  const copies = useDraftCopies();
  const allowed = useCanWrite();
  const allowance = useDraftAllowance();
  const daily = useDailyDrafts();

  const company = params.get('company') ?? app.data?.job_application.company_name ?? null;
  const kindParam = isDraftKind(params.get('kind')) ? (params.get('kind') as DraftKind) : null;
  /** A kind in the link that isn't one Nudj writes: there's nothing to write. */
  const unknownKind = !!params.get('kind') && !kindParam;
  const intentParam = params.get('intent');
  const intent = intentParam && intentParam in INTENT_LABELS ? (intentParam as DraftIntent) : undefined;
  /** A reply that needs an answer (accept, decline…) without a valid one goes back to choosing it. */
  const needsAnswer = isStartedKind(kindParam) && !!INTENT_QUESTIONS[kindParam] && !intent;
  const nudge = params.get('nudge');
  const [started] = useState<StartedMessage | undefined>(() =>
    isStartedKind(kindParam) ? { kind: kindParam, intent, note: params.get('note') || undefined } : undefined,
  );
  const recipient = app.data?.job_application.contacts?.find((c) => c.email)?.email ?? undefined;
  const backTo = (location.state as { back?: string } | null)?.back;
  const done = nudge && params.get('title') ? { nudge, title: params.get('title')!, counted: params.get('counted') === '1' } : undefined;

  const [state, setState] = useState<State>(() =>
    unknownKind ? { status: 'problem', problem: 'nothing_to_send', limit: null } : { status: 'loading', regenerating: false },
  );
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [edited, setEdited] = useState(false);
  const [marking, setMarking] = useState(false);
  const [lastOne, setLastOne] = useState(false);
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const subjectRef = useRef<HTMLTextAreaElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const opened = useRef(false);
  const allowanceRef = useRef(allowance);
  useEffect(() => {
    allowanceRef.current = allowance;
  });

  // A question starts on its safe choice (the Dialog would pick the first footer button).
  useEffect(() => {
    if (confirm) confirmRef.current?.focus();
  }, [confirm]);

  const context = { slug, company, nudge, intent: started?.intent ?? null };
  const keep = (kind: DraftKind, copy: DraftCopy | null) => user && saveDraftCopy(user.slug, slug, kind, copy);

  function show(copy: DraftCopy, save: boolean) {
    setSubject(copy.subject);
    setBody(copy.body);
    setEdited(copy.edited);
    setState({ status: 'ready', kind: copy.kind });
    if (save) keep(copy.kind, copy);
  }

  function fromResponse({ draft, usage, daily: today }: { draft: MessageDraft; usage: DraftUsage | null; daily: DraftUsage | null }): DraftCopy {
    setLastOne(!!usage && usage.used >= usage.limit && !(allowanceRef.current?.out ?? false));
    if (user) {
      noteDraftUsage(user.slug, usage);
      noteDailyDrafts(user.slug, today);
    }
    return { kind: draft.kind, ...context, subject: draft.subject, body: draft.body, edited: false, at: new Date().toISOString() };
  }

  function fail(error: unknown) {
    const e = error instanceof DraftError ? error : new DraftError('unavailable', null, null);
    if (user) noteDailyDrafts(user.slug, e.daily);
    setState({ status: 'problem', problem: e.problem, limit: e.limit });
  }

  // Once, on opening: the copy kept in this browser (with any edits), else the server's.
  // A note asks for a new one written with it.
  useEffect(() => {
    if (!allowed || !user || opened.current || unknownKind || needsAnswer) return;
    opened.current = true;
    const saved = kindParam && !started?.note ? copyFor(copies, slug, kindParam, { nudge, intent: started?.intent }) : undefined;
    // Restores this browser's copy once, on opening: there's no event to do it in.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (saved) return show(saved, false);
    fetchDraft(slug, { message: started }).then((result) => show(fromResponse(result), true), fail);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allowed, user]);

  function load(regenerate: boolean) {
    const kept = state.status === 'ready' ? state.kind : null;
    const before: DraftCopy | null = kept ? { kind: kept, ...context, subject, body, edited, at: new Date().toISOString() } : null;
    hideToast(); // e.g. "Message copied" is about the old version
    setState({ status: 'loading', regenerating: regenerate });
    fetchDraft(slug, { regenerate, message: started }).then(
      (result) => {
        show(fromResponse(result), true);
        // A new version replaces this one: the old one is a tap away for a while.
        if (regenerate && before) showToast({ message: 'New version written', action: { label: 'Undo', onPress: () => show(before, true) } });
      },
      (error) => {
        const instead = kept && error instanceof DraftError ? WRITE_ANOTHER_PROBLEMS[error.problem] : undefined;
        if (kept && instead) {
          setState({ status: 'ready', kind: kept });
          showToast(instead);
          return;
        }
        fail(error);
      },
    );
  }

  function edit(kind: DraftKind, field: 'subject' | 'body', value: string) {
    if (field === 'subject') setSubject(value);
    else setBody(value);
    setEdited(true);
    keep(kind, { kind, ...context, subject, body, [field]: value, edited: true, at: new Date().toISOString() });
  }

  const hasHistory = !!(window.history.state as { idx?: number } | null)?.idx;
  function leave() {
    // Back where they came from (Messages, the application), or Messages when opened directly.
    if (hasHistory) navigate(-1);
    else navigate('/messages');
  }
  const backLabel = backTo ?? (hasHistory ? 'Back' : 'Messages');

  /** `keyboard`: focus moves to the toast's Undo once back on the list, so the user keeps their place. */
  async function markSent(kind: DraftKind, copyNow: DraftCopy | null, keyboard = false) {
    if (marking) return;
    setMarking(true);
    try {
      const eventSlug = await markDraftSent(slug, kind, done);
      if (done) forgetChange(done.nudge);
      const at = new Date().toISOString();
      keep(kind, { ...(copyNow ?? { kind, ...context, subject: '', body: '', edited: false }), at, sentAt: at });
      void client.invalidateQueries();
      leave();
      showToast({
        message:
          kind === 'withdrawal'
            ? `Withdrawal sent. ${company ?? 'The application'} moved to Withdrawn`
            : `${MESSAGE_NOUNS[kind]} marked sent`,
        action: {
          label: 'Undo',
          onPress: () => {
            undoUpdate(slug, eventSlug)
              .then(() => done && undismissNudge(done.nudge))
              .then(
                () => {
                  keep(kind, copyNow);
                  void client.invalidateQueries();
                },
                () => showToast({ message: 'Couldn’t undo that. Please try again.', tone: 'error' }),
              );
          },
        },
      });
      if (keyboard) focusToastAction(300);
    } catch (error) {
      setMarking(false);
      showToast({ message: error instanceof ApiError ? error.message : MESSAGES.generic, tone: 'error' });
    }
  }

  // Nothing to send: the page is about the application, not a message that doesn't exist.
  const nothingHere = state.status === 'problem' && state.problem === 'nothing_to_send';
  const title = nothingHere ? (company ?? 'Nothing to send') : kindParam ? messageTitle(kindParam, company) : 'Your message';
  useTitle(title);
  const header = (
    <>
      <button type="button" className={styles.back} onClick={leave}>
        <BackIcon size={18} /> {backLabel}
      </button>
      <h1 className="page-title">{title}</h1>
    </>
  );
  const noun = kindParam ? MESSAGE_NOUNS[kindParam].toLowerCase() : 'message';
  // Said once while it's written and once when it's ready (the letter itself is aria-busy meanwhile).
  const announce = state.status === 'loading' ? `Writing your ${noun}…` : state.status === 'ready' ? `Your ${noun} is ready` : '';
  /** `isProblem`: a problem, upsell or fallback state; its cards start at the same place under the title in every state. */
  const page = (children: ReactNode, isProblem = false) => (
    <div className={`page ${styles.narrow}`}>
      {header}
      <p className={styles.srOnly} role="status" aria-live="polite">
        {announce}
      </p>
      {isProblem ? <div className={styles.problemArea}>{children}</div> : children}
      {confirm && (
        <Dialog
          title={confirm.title}
          onClose={() => setConfirm(null)}
          footer={
            <>
              <button type="button" className="btn btn-secondary" onClick={() => { setConfirm(null); confirm.secondary.onClick(); }}>
                {confirm.secondary.label}
              </button>
              <button ref={confirmRef} type="button" className="btn btn-primary" onClick={() => { setConfirm(null); confirm.primary.onClick(); }}>
                {confirm.primary.label}
              </button>
            </>
          }>
          <p style={{ margin: 0 }}>{confirm.message}</p>
        </Dialog>
      )}
    </div>
  );
  const openMail = (s: string, b: string) => window.location.assign(mailtoUrl(s, b, recipient));

  /** When Nudj can't write it: the user writes it in their own mail app, then ticks it off here. */
  // The same reminder of what to write sits above the steps in every state that offers them.
  const tipText = kindParam && kindParam in FU_TYPES ? FU_TYPES[kindParam as FollowUpType].tip : null;
  const tip = tipText && (
    <div className={styles.context}>
      {company && <CompanyMark name={company} />}
      <p className={styles.contextTip}>{tipText}</p>
    </div>
  );
  const ownWay = (lead: boolean) => (
    <OwnWay
      lead={lead}
      tip={tip}
      onWrite={() => openMail(kindParam ? messageTitle(kindParam, company, { short: true }) : '', '')}
      onMarkSent={kindParam ? (keyboard) => markSent(kindParam, null, keyboard) : undefined}
      marking={marking}
    />
  );

  // Offline: try again by itself once the connection is back.
  const offline = state.status === 'problem' && state.problem === 'offline';
  useEffect(() => {
    if (!offline) return;
    const retry = () => load(false);
    window.addEventListener('online', retry);
    return () => window.removeEventListener('online', retry);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [offline]);

  if (needsAnswer) return <Navigate replace to={writeRoute(slug, { kind: kindParam, company })} state={location.state} />;

  if (!allowed || (state.status === 'problem' && state.problem === 'pro_required')) {
    return page(
      <>
        <ProCard
          title="Writing messages is part of Nudj Pro"
          body="Nudj writes your thank-yous, follow-ups and replies from what you’ve logged. You edit them and send them yourself."
        />
        {ownWay(false)}
      </>,
      true,
    );
  }

  // Out of free drafts: a reason to upgrade, not an error. The user can still write it themselves and mark it sent.
  if (state.status === 'problem' && state.problem === 'free_draft_limit') {
    const now = new Date();
    const limit = state.limit ?? allowance?.limit;
    return page(
      <>
        <ProCard
          title="Keep writing with Nudj Pro"
          body={`That’s your ${limit ? `${limit} ` : ''}free messages for ${draftsMonth(now)}. Pro writes every message you need. Free ones start again on ${draftsResetOn(now).replace(' ', '\u00a0')}.`}
        />
        {ownWay(false)}
      </>,
      true,
    );
  }

  if (state.status === 'loading') {
    // The actions wait under the letter, so nothing jumps when it arrives.
    return page(
      <>
        <Writing regenerating={state.regenerating} noun={noun} />
        <div className={`${styles.actions} ${styles.actionsWaiting}`} aria-hidden="true">
          <button type="button" className="btn btn-secondary" disabled tabIndex={-1}>
            <CopyIcon size={18} /> Copy
          </button>
          <button type="button" className="btn btn-secondary" disabled tabIndex={-1}>
            <MailIcon width={18} height={18} /> Open in Mail
          </button>
          <button type="button" className="btn btn-primary" disabled tabIndex={-1}>
            Mark sent
          </button>
        </div>
      </>,
    );
  }

  if (state.status === 'problem') {
    const problem = PROBLEMS[state.problem as Shown];
    const nothing = state.problem === 'nothing_to_send';
    return page(
      <>
        <div className={`${styles.letter} ${styles.problem}`} role="alert">
          <span className={styles.problemIcon}>{problem.icon}</span>
          <h2 className={styles.problemTitle}>{problem.title}</h2>
          <p className={styles.problemText}>
            {nothing && unknownKind
              ? 'There’s nothing for Nudj to write from this link.'
              : nothing && started
                ? 'This message doesn’t fit where the application is now.'
                : problem.message}
          </p>
          {problem.retry && (
            <button type="button" className={`btn btn-primary ${styles.problemButton}`} onClick={() => load(false)}>
              <RefreshIcon size={18} /> Try again
            </button>
          )}
          {nothing && (
            <>
              <button type="button" className={`btn btn-primary ${styles.problemButton}`} onClick={() => navigate(writeRoute(slug, { company }), { replace: true, state: location.state })}>
                <PenIcon size={18} /> Write a different message
              </button>
              <Link to="/messages" className="btn-link">
                Back to Messages
              </Link>
            </>
          )}
        </div>
        {problem.ownWay && ownWay(!problem.retry)}
      </>,
      true,
    );
  }

  const { kind } = state;
  const gaps = placeholdersIn(`${subject}\n${body}`);

  /** Selects a gap in the letter, so typing replaces it. */
  function fillIn(gap: string) {
    const inBody = body.indexOf(gap);
    const field = inBody >= 0 ? bodyRef.current : subjectRef.current;
    const start = inBody >= 0 ? inBody : subject.indexOf(gap);
    if (!field || start < 0) return;
    field.focus();
    field.setSelectionRange(start, start + gap.length);
  }

  /** Before it leaves the page: a gap still in it is the likeliest mistake, so ask first. */
  function checkGaps(verb: string, then: () => void) {
    if (!gaps.length) return then();
    const list = gaps.length === 1 ? gaps[0] : `${gaps.slice(0, -1).join(', ')} and ${gaps.at(-1)}`;
    setConfirm({
      title: gaps.length === 1 ? 'There’s a gap to fill in' : `There are ${gaps.length} gaps to fill in`,
      message: `It still says ${list}.`,
      primary: { label: gaps.length === 1 ? 'Fill it in' : 'Fill them in', onClick: () => setTimeout(() => fillIn(gaps[0])) },
      secondary: { label: `${verb} anyway`, onClick: then },
    });
  }

  function copy() {
    checkGaps('Copy', () =>
      navigator.clipboard.writeText(subject.trim() ? `${subject.trim()}\n\n${body}` : body).then(
        () => showToast({ message: 'Message copied' }),
        () => showToast({ message: 'Couldn’t copy it. Try Open in Mail instead.', tone: 'error' }),
      ),
    );
  }

  function writeAnother() {
    if (!edited) return load(true);
    setConfirm({
      title: 'Write a new one?',
      message: 'Your edits go with this version. You can undo it for a few seconds after.',
      primary: { label: 'Write a new one', onClick: () => load(true) },
      secondary: { label: 'Keep this one', onClick: () => {} },
    });
  }

  return page(
    <>
      <FreeMessagesLine allowance={allowance} lastOne={lastOne} />
      {gaps.length > 0 ? (
        <div className={styles.gaps} role="group" aria-label={`Fill in ${gaps.join(', ')} before sending`}>
          <span className={styles.gapsLabel}>Fill in</span>
          {gaps.map((gap) => (
            <button key={gap} type="button" className={styles.gap} onClick={() => fillIn(gap)} aria-label={`Fill in ${gap.slice(1, -1)}`}>
              {gap.slice(1, -1)}
            </button>
          ))}
        </div>
      ) : (
        <p className={styles.ready}>
          <CheckCircleIcon size={18} /> No gaps left. Ready to send.
        </p>
      )}

      <div className={styles.letter}>
        <div className={styles.letterTop}>
          <GapField
            inputRef={subjectRef}
            className={styles.subject}
            value={subject}
            placeholder="Subject"
            aria-label="Subject"
            onChange={(v) => edit(kind, 'subject', v.replace(/\n/g, ' '))}
          />
          {company && (
            <span className={styles.stamp} aria-hidden="true">
              <CompanyMark name={company} size={32} />
            </span>
          )}
        </div>
        <div className={styles.rule} />
        <GapField inputRef={bodyRef} className={styles.body} value={body} aria-label="Message" onChange={(v) => edit(kind, 'body', v)} />
      </div>
      {started?.note && <p className={styles.footnote}>Written with your note. Anything personal in it is left out of the letter on purpose.</p>}

      <div className={styles.letterFoot}>
        {daily?.out ? (
          <span className={`${styles.link} ${styles.linkOff}`}>
            <RefreshIcon size={16} /> More tomorrow
          </span>
        ) : (
          <button type="button" className={styles.link} onClick={writeAnother}>
            <RefreshIcon size={16} /> Write another
            {daily && <span className={styles.muted}> · {daily.left} more today</span>}
          </button>
        )}
        {/* The gaps are named once, in the Fill in row above the letter. */}
        {edited && <span className={styles.muted}>Your edits are saved</span>}
      </div>

      <p className={styles.footnote}>
        {kind === 'withdrawal'
          ? `Nudj doesn’t send it. Send it from your own email, then click Mark sent and withdraw: ${company ?? 'the application'} moves to Withdrawn.`
          : 'Nudj doesn’t send it. Send it from your own email, then click Mark sent.'}
      </p>

      <div className={styles.actions}>
        <button type="button" className="btn btn-secondary" onClick={copy}>
          <CopyIcon size={18} /> Copy
        </button>
        <button type="button" className="btn btn-secondary" onClick={() => checkGaps('Open', () => openMail(subject, body))}>
          <MailIcon width={18} height={18} /> Open in Mail
        </button>
        <button
          type="button"
          className={`btn btn-primary ${styles.markSent}`}
          disabled={marking}
          onClick={(e) => markSent(kind, { kind, ...context, subject, body, edited, at: new Date().toISOString() }, e.detail === 0)}>
          {kind === 'withdrawal' && <ExitIcon size={18} />}
          {kind === 'withdrawal' ? 'Mark sent and withdraw' : 'Mark sent'}
        </button>
      </div>
      {app.data && !recipient && (
        <p className={styles.noContact}>
          No email for {company ?? 'this application'} yet, so you’ll add who it’s to in Mail.{' '}
          <Link to={`/applications/${slug}/person`} className="btn-link">
            Add a contact
          </Link>
        </p>
      )}
    </>,
  );
}

/** A textarea that grows with its text, so the whole letter scrolls as one. */
function AutoTextarea({
  inputRef: ref,
  value,
  onChange,
  ...props
}: {
  inputRef: RefObject<HTMLTextAreaElement | null>;
  value: string;
  onChange: (value: string) => void;
  className: string;
  placeholder?: string;
  'aria-label': string;
}) {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [ref, value]);
  return <textarea ref={ref} rows={1} value={value} onChange={(e) => onChange(e.target.value)} {...props} />;
}

/** A textarea with its gaps ("[name]") marked in place: a copy of the text sits behind it with the gaps tinted. */
function GapField({ className, value, ...props }: Parameters<typeof AutoTextarea>[0]) {
  const parts = value.split(/(\[[^\]\n]{1,40}\])/g);
  return (
    <div className={styles.gapField}>
      <div className={`${className} ${styles.mirror}`} aria-hidden="true">
        {parts.map((part, i) => (i % 2 ? <mark key={i} className={styles.gapMark}>{part}</mark> : part))}
        {'\u200b'}
      </div>
      <AutoTextarea className={`${className} ${styles.over}`} value={value} {...props} />
    </div>
  );
}

/** Write it yourself in Mail (1), then Mark sent here (2). `lead`: Write it yourself is the page's main action. */
function OwnWay({
  lead,
  tip,
  onWrite,
  onMarkSent,
  marking,
}: {
  lead: boolean;
  tip?: ReactNode;
  onWrite: () => void;
  onMarkSent?: (keyboard: boolean) => void;
  marking: boolean;
}) {
  return (
    <section className={styles.ownWay} aria-labelledby="own-way">
      <h2 id="own-way" className={styles.ownWayTitle}>
        Or write this one yourself
      </h2>
      {tip}
      <ol className={styles.steps}>
        <li>
          <span className={styles.stepNo}>1</span>
          <button type="button" className={`btn ${lead ? 'btn-primary' : 'btn-secondary'}`} onClick={onWrite}>
            <MailIcon width={18} height={18} /> Write it in Mail
          </button>
        </li>
        {onMarkSent && (
          <li>
            <span className={styles.stepNo}>2</span>
            <button type="button" className="btn btn-secondary" disabled={marking} onClick={(e) => onMarkSent(e.detail === 0)}>
              <CheckCircleIcon size={18} /> Mark sent
            </button>
          </li>
        )}
      </ol>
    </section>
  );
}

/** While it's written (usually a few seconds): a letter whose lines fill in, and a note if it runs long. */
function Writing({ regenerating, noun }: { regenerating: boolean; noun: string }) {
  const [long, setLong] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setLong(true), 10_000);
    return () => clearTimeout(timer);
  }, []);
  return (
    <div className={`${styles.letter} ${styles.writing}`} aria-busy="true">
      <p className={styles.writingTitle}>{`${regenerating ? 'Writing a new' : 'Writing your'} ${noun}…`}</p>
      {[0.62, 1, 0.94, 1, 0.48].map((w, i) => (
        <span key={i} className={styles.line} style={{ width: `${w * 100}%`, animationDelay: `${i * 0.15}s` }} />
      ))}
      <p className="muted" style={{ margin: 0, fontSize: 14 }}>
        {long ? 'Still writing. Longer ones can take up to half a minute.' : 'Usually a few seconds.'}
      </p>
    </div>
  );
}
