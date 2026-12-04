import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';

import { ApiError } from '@/api/client';
import { CompanyMark } from '@/components/bits';
import { Dialog } from '@/components/Dialog';
import { archiveApplication, logUpdate, restoreApplication, undoUpdate } from './api';
import { useToast } from './ui';
import styles from './Review.module.css';

/** What the review shows for one application: who, one line about it, and a tip. */
export type ReviewItem = { slug: string; company_name: string; job_title: string; review: string; tip: string };
export type ReviewChoice<A extends string> = { key: A; label: string; hint: string };

/**
 * Gone quiet, one at a time (the app's sheet, as a dialog): the company, a line, a tip and the
 * choices. Each choice applies at once and moves on, saying what it did on the next card; after
 * the last it ends on a summary ("2 closed · 1 kept waiting") and Done. Not now closes early.
 * `onDone` gets the ones dealt with, for the "N reviewed · Undo" toast.
 */
export function QuietReview<T extends ReviewItem, A extends string>({
  items,
  choices,
  doneWord,
  eyebrow,
  onChoose,
  onDone,
  onClose,
}: {
  items: T[];
  choices: (item: T) => ReviewChoice<A>[];
  /** What a choice did, in a word or two ("closed", "kept waiting"). */
  doneWord: (action: A) => string;
  eyebrow: (index: number, total: number, item: T) => string;
  onChoose: (item: T, action: A) => void;
  onDone: (slugs: string[]) => void;
  onClose: () => void;
}) {
  const [index, setIndex] = useState(0);
  const [done, setDone] = useState<{ slug: string; company: string; action: A }[]>([]);
  const finished = index >= items.length;
  const item = items[Math.min(index, items.length - 1)];
  if (!item) return null;

  const finish = () => {
    onClose();
    onDone(done.map((d) => d.slug));
  };
  const choose = (action: A) => {
    onChoose(item, action);
    setDone([...done, { slug: item.slug, company: item.company_name, action }]);
    setIndex(index + 1);
  };
  const last = done[done.length - 1];

  if (finished) {
    // "2 closed · 1 kept waiting", in the order they were first chosen.
    const counts = new Map<string, number>();
    done.forEach((d) => counts.set(doneWord(d.action), (counts.get(doneWord(d.action)) ?? 0) + 1));
    return (
      <Dialog
        title="All reviewed"
        onClose={finish}
        footer={
          <button type="button" className="btn btn-primary" style={{ width: '100%' }} onClick={finish}>
            Done
          </button>
        }>
        <div className={styles.card}>
          <p className={styles.eyebrow}>{done.length === 1 ? '1 REVIEWED' : `${done.length} REVIEWED`}</p>
          <span className={styles.company}>{[...counts].map(([word, n]) => `${n} ${word}`).join(' · ')}</span>
          <p className={styles.meta}>Changed your mind? Undo them all from the message after you close this.</p>
        </div>
      </Dialog>
    );
  }

  return (
    <Dialog title="Go through them" onClose={finish}>
      <div className={styles.body}>
        <div key={item.slug} className={styles.card}>
          <p className={styles.eyebrow}>{eyebrow(index, items.length, item)}</p>
          <div className={styles.who}>
            <CompanyMark name={item.company_name} />
            <div className="row-main">
              <span className={styles.company}>{item.company_name}</span>
              <span className="row-sub">{item.job_title}</span>
            </div>
          </div>
          <p className={styles.meta}>{item.review}</p>
          <p className={styles.tip}>{item.tip}</p>
        </div>
        <div className={styles.actions}>
          {choices(item).map((choice, i) => (
            <button key={choice.key} type="button" className={`btn ${i === 0 ? 'btn-primary' : 'btn-secondary'}`} title={choice.hint} onClick={() => choose(choice.key)}>
              {choice.label}
            </button>
          ))}
          <button type="button" className="btn-link" style={{ alignSelf: 'center' }} onClick={finish}>
            Not now
          </button>
        </div>
        {/* What the last choice did: under the choices, so nothing above them moves. */}
        <p className={styles.confirm} aria-live="polite">
          {last ? `✓ ${last.company} ${doneWord(last.action)}` : ''}
        </p>
      </div>
    </Dialog>
  );
}

/** A choice in a gone-quiet review: Your search's (follow, wait, close) and Ghosted's (replied, nudge). */
export type ReviewAction = 'follow' | 'wait' | 'close' | 'replied' | 'nudge';
export type Reviewed = { slug: string; company: string; action: ReviewAction; eventSlug: string | null };

const UPDATE_TYPE = { follow: 'follow_up_sent', nudge: 'follow_up_sent', wait: 'snoozed', replied: 'recruiter_contacted' } as const;

/**
 * The review's choices: shown as made at once, sent to the API (Close it archives; the rest log
 * an update), and undone together from the toast.
 */
export function useQuietReview() {
  const client = useQueryClient();
  const toast = useToast();
  const [reviewed, setReviewed] = useState<Map<string, Reviewed>>(() => new Map());
  // Undo runs from a toast made before the saves came back: it reads the latest choices.
  const latest = useRef(reviewed);
  useEffect(() => {
    latest.current = reviewed;
  });

  const choose = useCallback(
    (choice: Omit<Reviewed, 'eventSlug'>) => {
      setReviewed((prev) => new Map(prev).set(choice.slug, { ...choice, eventSlug: null }));
      const request =
        choice.action === 'close'
          ? archiveApplication(choice.slug).then(() => null)
          : logUpdate(choice.slug, { type: UPDATE_TYPE[choice.action] }).then((event) => event.slug);
      request
        .then((eventSlug) => {
          setReviewed((prev) => (prev.has(choice.slug) ? new Map(prev).set(choice.slug, { ...choice, eventSlug }) : prev));
          client.invalidateQueries({ predicate: (q) => q.queryKey[0] !== 'tools' });
        })
        .catch((e) => {
          setReviewed((prev) => {
            const next = new Map(prev);
            next.delete(choice.slug);
            return next;
          });
          toast({ message: e instanceof ApiError ? e.message : `Couldn't save ${choice.company}. Please try again.`, tone: 'error' });
        });
    },
    [client, toast],
  );

  const undo = useCallback(
    (slugs: string[]) => {
      slugs.forEach((slug) => {
        const item = latest.current.get(slug);
        if (!item) return;
        if (item.action === 'close') restoreApplication(slug).catch(() => {});
        else if (item.eventSlug) undoUpdate(slug, item.eventSlug).catch(() => {});
      });
      setReviewed((prev) => {
        const next = new Map(prev);
        slugs.forEach((slug) => next.delete(slug));
        return next;
      });
      client.invalidateQueries({ predicate: (q) => q.queryKey[0] !== 'tools' });
    },
    [client],
  );

  return { reviewed, choose, undo };
}
