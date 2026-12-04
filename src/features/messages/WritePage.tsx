import { useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router';

import { useApplication } from '@/api/queries';
import { LoadError, Skeleton } from '@/components/bits';
import { BackIcon, ChevronIcon, MailIcon } from '@/components/icons';
import { useTitle } from '@/components/useTitle';
import { useDraftOptions } from './api';
import { ChipRadios } from './ChipRadios';
import { copyFor, useDraftAllowance, useDraftCopies } from './copies';
import { CheckIcon, MessageIcon } from './icons';
import {
  DRAFT_NOTE_MAX,
  draftRoute,
  INTENT_LABELS,
  INTENT_QUESTIONS,
  isStartedKind,
  MESSAGE_LABELS,
  type DraftIntent,
  type DraftOptions,
  type StartedKind,
} from './kinds';
import { FreeMessagesLine, ProSparkle } from './parts';
import styles from './messages.module.css';

const NOTE = {
  recruiter: { label: 'What did they say? (optional)', placeholder: 'Paste their message, or the gist' },
  other: { label: 'Anything to mention? (optional)', placeholder: 'A detail, a date, a name' },
};

/**
 * Write a message (`/applications/:slug/write`, the app's sheet): what's due
 * for this application, then what the user could write for its stage.
 * Choosing one opens it in place (an answer as chips when it needs one, an
 * optional note), then its Write it opens the Draft page. `?kind=` preselects one.
 */
export function WritePage() {
  useTitle('Write a message');
  const { slug = '' } = useParams();
  const [params] = useSearchParams();
  const options = useDraftOptions(slug);
  const app = useApplication(slug);
  const company = params.get('company') ?? app.data?.job_application.company_name ?? null;
  const fromMessages = (useLocation().state as { back?: string } | null)?.back === 'Messages';

  return (
    <div className={`page ${styles.narrow}`}>
      <Link to={fromMessages ? '/messages' : `/applications/${slug}`} className={styles.back}>
        <BackIcon size={18} /> {fromMessages ? 'Messages' : (company ?? 'Application')}
      </Link>
      <header>
        <h1 className="page-title">Write a message</h1>
        {app.data && (
          <p className="page-sub" style={{ margin: 0 }}>
            {app.data.job_application.company_name} · {app.data.job_application.job_title}
          </p>
        )}
      </header>
      {options.isPending ? (
        <Skeleton height={260} />
      ) : options.error ? (
        <LoadError error={options.error} onRetry={() => options.refetch()} />
      ) : (
        <Chooser slug={slug} company={company} options={options.data} preset={params.get('kind')} />
      )}
    </div>
  );
}

function Chooser({ slug, company, options, preset }: { slug: string; company: string | null; options: DraftOptions; preset: string | null }) {
  const navigate = useNavigate();
  const { state } = useLocation();
  const copies = useDraftCopies();
  const allowance = useDraftAllowance();
  // The link's kind, else the thank-you after a rejection when it's the only thing to write (the guide recommends it).
  const [kind, setKind] = useState<StartedKind | null>(() =>
    isStartedKind(preset) && options.kinds.some((o) => o.kind === preset)
      ? preset
      : !options.due && options.kinds.some((o) => o.kind === 'rejection_reply')
        ? 'rejection_reply'
        : null,
  );
  const [intent, setIntentState] = useState<DraftIntent | null>(null);
  /** Write it was pressed without an answer chosen. */
  const [missing, setMissing] = useState(false);
  const setIntent = (value: DraftIntent | null) => {
    setIntentState(value);
    setMissing(false);
  };
  const [note, setNote] = useState('');
  const chosen = options.kinds.find((o) => o.kind === kind);
  const needsIntent = !!chosen && chosen.intents.length > 0;

  if (!options.due && options.kinds.length === 0) {
    return (
      <div className="card empty">
        <MailIcon width={28} height={28} />
        <p style={{ margin: '8px 0 0', fontWeight: 700, color: 'var(--text)' }}>Nothing to write yet</p>
        <p style={{ margin: 0 }}>Messages show up here as the application moves along.</p>
      </div>
    );
  }

  function choose(next: StartedKind) {
    setKind(next === kind ? null : next);
    setIntent(null);
  }

  // Reopening a written one is free; a new one needs a free message left (else the Draft page shows Pro).
  const written = !!chosen && !!copyFor(copies, slug, chosen.kind, { intent });
  const proNext = !!chosen && !written && !!allowance?.out;

  const main = [
    ...options.kinds.filter((o) => o.kind !== 'recruiter_reply' && o.kind !== 'withdrawal'),
    ...options.kinds.filter((o) => o.kind === 'recruiter_reply'),
  ];
  const stepBack = options.kinds.find((o) => o.kind === 'withdrawal');
  const toAnswer = main.find((o) => o.kind === 'offer_reply');
  const optional = main.filter((o) => o.kind !== 'offer_reply');
  const guide = optional.some((o) => o.kind === 'rejection_reply') ? 'Most people send a short thank-you. It keeps the door open.' : null;

  function renderOption(option: DraftOptions['kinds'][number]) {
    const selected = kind === option.kind;
    const hasCopy = !!copyFor(copies, slug, option.kind);
    const quiet = option.kind === 'withdrawal';
    const note_ = option.kind === 'recruiter_reply' ? NOTE.recruiter : NOTE.other;
    const question = INTENT_QUESTIONS[option.kind] ?? 'Choose one';
    return (
      <div key={option.kind} className={`${styles.option} ${selected ? styles.optionOn : ''}`}>
        <button type="button" aria-expanded={selected} className={styles.optionHead} onClick={() => choose(option.kind)}>
          <MessageIcon kind={option.kind} />
          <span className={styles.optionText}>
            <span className={quiet ? styles.optionQuiet : styles.optionLabel}>{MESSAGE_LABELS[option.kind].label}</span>
            <span className={styles.optionSub}>{MESSAGE_LABELS[option.kind].detail}</span>
            {hasCopy && <span className={styles.writtenText}>Written, not sent yet</span>}
          </span>
          <span className={`${styles.radio} ${selected ? styles.radioOn : ''}`} aria-hidden="true">{selected && <CheckIcon size={14} />}</span>
        </button>
        {selected && (
          <div className={styles.expanded}>
            {option.intents.length > 0 && (
              <div>
                <p className={styles.question}>{question}</p>
                <ChipRadios
                  label={question}
                  options={option.intents.map((value) => ({ value, label: INTENT_LABELS[value] }))}
                  value={intent}
                  onChange={setIntent}
                  errorId={missing ? 'intent-error' : undefined}
                />
                {/* Right under the chips it's about. */}
                {missing && (
                  <p className={`field-error ${styles.chipsError}`} id="intent-error">
                    Choose {question.toLowerCase().replace(/\?$/, '')} first
                  </p>
                )}
              </div>
            )}
            <div className="field">
              <label htmlFor="note">{note_.label}</label>
              <textarea
                id="note"
                className={`input ${styles.textarea}`}
                placeholder={note_.placeholder}
                maxLength={DRAFT_NOTE_MAX}
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </div>
            <p className={styles.privacy}>Sent to Nudj’s writer (OpenAI) with the application’s details. Leave out anything private.</p>
            <div className={styles.go}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={(e) => {
                  if (needsIntent && !intent) {
                    setMissing(true);
                    // The first chip: the group's own tab stop.
                    e.currentTarget.closest(`.${styles.expanded}`)?.querySelector<HTMLElement>('[role=radio][tabindex="0"]')?.focus();
                    return;
                  }
                  navigate(draftRoute(slug, { kind: option.kind, intent, note: note.trim() || undefined, company }), { replace: true, state });
                }}>
                {proNext && <ProSparkle />}
                {written && !note.trim() ? 'Open message' : 'Write it'}
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <>
      <FreeMessagesLine allowance={allowance} />
      {options.due && (
        <section className="section" aria-labelledby="due">
          <h2 id="due" className={styles.heading}>Due now</h2>
          <Link className={styles.due} replace state={state} to={draftRoute(slug, { kind: options.due, company, nudge: options.due_nudge })}>
            <MessageIcon kind={options.due} due />
            <span className={styles.optionText}>
              <span className={styles.optionLabel}>{MESSAGE_LABELS[options.due].label}</span>
              <span className={styles.dueTag}>Due now</span>
            </span>
            <ChevronIcon style={{ color: 'var(--primary)' }} />
          </Link>
        </section>
      )}
      {toAnswer && (
        <section className="section" aria-labelledby="answer">
          <h2 id="answer" className={styles.heading}>To answer</h2>
          {renderOption(toAnswer)}
        </section>
      )}
      {optional.length > 0 && (
        <section className="section" aria-labelledby="could">
          <h2 id="could" className={styles.heading}>
            {options.due || toAnswer ? 'You could also write' : 'You could write'} <span className={styles.optional}>Optional</span>
          </h2>
          {guide && <p className={styles.guide}>{guide}</p>}
          <div className={styles.stack}>{optional.map(renderOption)}</div>
        </section>
      )}
      {stepBack && (
        <section className="section" aria-labelledby="back">
          <h2 id="back" className={styles.heading}>Or step back</h2>
          {renderOption(stepBack)}
        </section>
      )}
    </>
  );
}
