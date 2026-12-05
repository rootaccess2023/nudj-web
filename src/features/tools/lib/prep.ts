import { daysBetween, ivCountdown, ivDate, ivDayName, ivTime } from './interviews';
import type { InterviewFormat, Prep, PrepChange, PrepEarlier, PrepItem, PrepNoteKey, PrepProgress, ReusablePrep } from '../types';

const getNow = () => new Date();

/**
 * Interview prep's logic, ported from the design prototype (numbers kept).
 * Pure: the screen, the entry points and the Debug previews share it.
 */

const FORMATS: Record<InterviewFormat, string> = { phone: 'Phone', video: 'Video', onsite: 'Onsite', other: 'Other' };
const STARTED_MS = 90 * 60_000;

type Default = [key: string, text: string, link?: PrepItem['link']];

/** Default checklists (the API has the same ones; these build previews and offline changes). */
export const PREP_DEFAULTS: Record<InterviewFormat, Default[]> = {
  video: [
    ['tech', 'Test your camera, mic and connection'],
    ['spot', 'Find a quiet spot with good light'],
    ['invite', 'Find the invite and the joining link'],
    ['post', 'Read the job post again'],
    ['stories', 'Pick 2 or 3 stories that fit the role', 'stories'],
    ['questions', 'Write down a few questions to ask', 'questions'],
  ],
  phone: [
    ['number', 'Check the number and who calls whom'],
    ['charge', 'Charge your phone and find a quiet spot'],
    ['post', 'Read the job post again'],
    ['stories', 'Pick 2 or 3 stories that fit the role', 'stories'],
    ['notesnear', 'Keep your notes in front of you'],
    ['questions', 'Write down a few questions to ask', 'questions'],
  ],
  onsite: [
    ['route', 'Check the address and how long it takes to get there'],
    ['early', 'Plan to arrive 10 minutes early'],
    ['bring', 'Pack what to bring', 'bring'],
    ['post', 'Read the job post again'],
    ['stories', 'Pick 2 or 3 stories that fit the role', 'stories'],
    ['questions', 'Write down a few questions to ask', 'questions'],
  ],
  other: [
    ['how', "Check the time and how you'll join"],
    ['post', 'Read the job post again'],
    ['stories', 'Pick 2 or 3 stories that fit the role', 'stories'],
    ['questions', 'Write down a few questions to ask', 'questions'],
    ['notesnear', 'Get your notes ready'],
  ],
};
/** Added at the top from round 2. */
const EARLIER_ROUND: Default = ['earlier', 'Look back at your notes from round {n}'];

/** The free-text sections, in order. Placeholders are examples, not advice. */
export const PREP_NOTES: { key: PrepNoteKey; title: string; placeholder: string | Record<InterviewFormat, string> }[] = [
  { key: 'questions', title: 'Questions to ask', placeholder: 'What does a good first three months look like?' },
  { key: 'stories', title: 'Stories to tell', placeholder: 'A time you shipped something under pressure' },
  {
    key: 'bring',
    title: 'What to bring',
    placeholder: { video: 'Notes, a glass of water', phone: 'Notes, a charged phone', onsite: 'ID, a printed CV, a pen', other: 'Notes' },
  },
  { key: 'notes', title: 'Notes', placeholder: 'Anything else worth remembering' },
];

export const notePlaceholder = (key: PrepNoteKey, format: InterviewFormat) => {
  const { placeholder } = PREP_NOTES.find((note) => note.key === key)!;
  return typeof placeholder === 'string' ? placeholder : placeholder[format];
};

export const EMPTY_NOTES: Record<PrepNoteKey, string> = { questions: '', stories: '', bring: '', notes: '' };
export const PREP_ITEM_MAX = 120;
export const PREP_NOTE_MAX = 4000;

/** The interview, as prep needs it. */
export type PrepInterviewModel = {
  company: string;
  role: string;
  at: Date;
  format: InterviewFormat | null;
  dateOnly: boolean;
  status: 'scheduled' | 'cancelled' | 'completed';
  round: number;
};

export type PrepModel = { now: Date; interview: PrepInterviewModel; prep: Pick<Prep, 'items' | 'notes' | 'format'> | null; locked: boolean };

/** The format the checklist uses: the interview's, else the user's pick, else 'other'. */
export const prepFormat = (interview: Pick<PrepInterviewModel, 'format'>, prep: Pick<Prep, 'format'> | null): InterviewFormat =>
  interview.format ?? prep?.format ?? 'other';

/** The default checklist for a format and round, leaving out removed keys. */
export function prepDefaultItems(format: InterviewFormat, round: number, removed: readonly string[] = []): PrepItem[] {
  const defaults: Default[] = round > 1 ? [[EARLIER_ROUND[0], EARLIER_ROUND[1].replace('{n}', String(round - 1))], ...PREP_DEFAULTS[format]] : PREP_DEFAULTS[format];
  return defaults
    .filter(([key]) => !removed.includes(key))
    .map(([key, text, link]) => ({ id: key, key, text, done: false, done_at: null, link: link ?? null }));
}

/** What a new prep holds (what the API creates). */
export function prepCreate(interview: PrepInterviewModel): Pick<Prep, 'items' | 'notes' | 'format' | 'removed_defaults'> {
  return { items: prepDefaultItems(prepFormat(interview, null), interview.round), notes: { ...EMPTY_NOTES }, format: null, removed_defaults: [] };
}

type ReadyFields = Partial<Pick<Prep, 'ready_at' | 'marked_ready_at'>>;

const allTicked = (items: readonly PrepItem[]) => items.length > 0 && items.every((item) => item.done);

/**
 * Whether you said "I'm ready" yourself. The API's `ready_at` is set by a
 * fully ticked list too, so it only counts when `marked_ready_at` is missing
 * (an older API), and then only while something is still unticked.
 */
export function prepMarkedReady(prep: Pick<Prep, 'items'> & ReadyFields): boolean {
  if (prep.marked_ready_at !== undefined) return !!prep.marked_ready_at;
  return !!prep.ready_at && !allTicked(prep.items);
}

/** Progress. Ready = every item done (and at least one item), or "I'm ready"; started = something done or written. */
export function prepProgress(prep: (Pick<Prep, 'items' | 'notes'> & ReadyFields) | null): PrepProgress {
  if (!prep) return { done: 0, total: 0, ready: false, started: false };
  const total = prep.items.length;
  const done = prep.items.filter((item) => item.done).length;
  const marked = prepMarkedReady(prep);
  const started = done > 0 || Object.values(prep.notes).some((text) => text.trim()) || marked;
  // Ready when every item is ticked, or when you said so ("I'm ready").
  return { done, total, ready: allTicked(prep.items) || marked, started };
}

/** Move a to-do item up (-1) or down (+1) past its neighbouring to-do item; done items keep their places. */
export function prepMove<P extends Pick<Prep, 'items'>>(prep: P, id: string, delta: -1 | 1): P {
  const todo = prep.items.filter((item) => !item.done);
  const i = todo.findIndex((item) => item.id === id);
  const j = i + delta;
  if (i < 0 || j < 0 || j >= todo.length) return prep;
  return prepMoveTo(prep, id, j);
}

/** Move a to-do item to `toIndex` among the to-do items (drag). Done items don't move. */
export function prepMoveTo<P extends Pick<Prep, 'items'>>(prep: P, id: string, toIndex: number): P {
  const todo = prep.items.filter((item) => !item.done);
  const moving = todo.find((item) => item.id === id);
  if (!moving) return prep;
  const rest = todo.filter((item) => item.id !== id);
  const target = Math.max(0, Math.min(rest.length, toIndex));
  const ordered = [...rest.slice(0, target), moving, ...rest.slice(target)];
  let k = 0;
  // The to-do items go back into the slots to-do items held.
  return { ...prep, items: prep.items.map((item) => (item.done ? item : ordered[k++])) };
}

/** "Read the job post again, 2 of 4" (reorder mode). */
export function prepPositionLabel(prep: Pick<Prep, 'items'>, id: string): string {
  const todo = prep.items.filter((item) => !item.done);
  const i = todo.findIndex((item) => item.id === id);
  return `${todo[i].text}, ${i + 1} of ${todo.length}`;
}

/** Linked items tick themselves when their note gets text; never unticks. */
export function prepAutoTick<P extends Pick<Prep, 'items' | 'notes'>>(prep: P, noteKey: PrepNoteKey, now = getNow()): P {
  if (!prep.notes[noteKey].trim()) return prep;
  return {
    ...prep,
    items: prep.items.map((item) => (item.link === noteKey && !item.done ? { ...item, done: true, done_at: now.toISOString() } : item)),
  };
}

export type PrepPhase = 'before' | 'today' | 'started' | 'passed' | 'cancelled';

/** Where the interview is in time. */
export function prepPhase(interview: Pick<PrepInterviewModel, 'at' | 'dateOnly' | 'status'>, now: Date): PrepPhase {
  if (interview.status === 'cancelled') return 'cancelled';
  if (
    interview.status === 'completed' ||
    (!interview.dateOnly && now.getTime() - interview.at.getTime() >= STARTED_MS) ||
    (interview.dateOnly && daysBetween(now, interview.at) < 0)
  )
    return 'passed';
  if (!interview.dateOnly && interview.at <= now) return 'started';
  if (daysBetween(now, interview.at) === 0) return 'today';
  return 'before';
}

export type PrepEntry = { chip: string; pill: string; button: string; ready?: boolean; locked?: boolean; spoken: string };

/**
 * Labels for every entry point, from a prep's progress:
 * chip (Today's task row), button (Today's focus card, the interview sheet),
 * pill (Interviews hero and rows).
 */
export function prepEntryLabels(progress: PrepProgress | null | undefined, { locked = false } = {}): PrepEntry {
  const p = progress ?? { done: 0, total: 0, ready: false, started: false };
  if (locked) return { chip: 'Prep', pill: 'Prepare', button: 'Prepare with Pro', locked: true, spoken: 'Interview prep, part of Nudj Pro' };
  if (p.ready) return { chip: 'Ready', pill: 'Ready', button: 'Review prep', ready: true, spoken: `Prep ready, ${p.done} of ${p.total} done` };
  if (p.started) return { chip: `Prep ${p.done}/${p.total}`, pill: `Prep ${p.done}/${p.total}`, button: 'Continue prep', spoken: `Prep ${p.done} of ${p.total} done` };
  return { chip: 'Prep', pill: 'Prepare', button: 'Start prep', spoken: 'Start interview prep' };
}

export type PrepTone = 'mint' | 'amber' | 'plain';

/** The hero's label, headline, line and status. */
export function prepHero(m: PrepModel) {
  const { interview, now } = m;
  const phase = prepPhase(interview, now);
  const p = prepProgress(m.prep);
  const format = interview.format ? FORMATS[interview.format] : 'Interview';
  const day = ivDayName(interview.at, now, true);
  const when = interview.dateOnly ? 'time not set' : ivTime(interview.at);
  const lead = interview.format ? `${format} · ` : '';
  const base = {
    phase,
    label: interview.round > 1 ? `${interview.company} · Round ${interview.round}` : `${interview.company} · ${interview.role}`,
    // Marked ready with items left: both, so the chip agrees with the list.
    status: m.locked ? 'Part of Nudj Pro' : p.ready ? (p.done < p.total ? `${p.done} of ${p.total} · Ready` : 'Ready') : p.started ? `${p.done} of ${p.total} done` : 'Not started',
    statusTone: (p.ready ? 'mint' : 'plain') as PrepTone,
  };
  if (phase === 'started')
    return { ...base, headline: 'Now', line: `${format} · started ${ivTime(interview.at)}`, status: 'Your questions are below', statusTone: 'mint' as PrepTone };
  if (phase === 'passed') {
    const dayName = ivDayName(interview.at, now).replace(/^(Today|Yesterday)$/, (d) => d.toLowerCase());
    // One status, never contradicted below: what prep there is, or that none was written.
    const status = !m.prep ? 'No prep written' : p.ready ? 'Prep ready' : p.started ? `Prep · ${p.done} of ${p.total} done` : 'Prep saved';
    return { ...base, headline: 'Interviewed', line: `${format} · ${dayName}${interview.dateOnly ? '' : ` at ${ivTime(interview.at)}`}`, status, statusTone: 'plain' as PrepTone };
  }
  if (phase === 'cancelled')
    return { ...base, headline: 'Cancelled', line: `${format} · was ${ivDate(interview.at)}`, status: 'Prep kept', statusTone: 'plain' as PrepTone };
  if (phase === 'today')
    return {
      ...base,
      headline: interview.dateOnly ? 'Today' : ivTime(interview.at),
      line: `${format} · ${interview.dateOnly ? 'time not set' : ivCountdown(interview.at, now)}`,
      // Amber is kept for the free-plan limit and drafts.
      statusTone: (p.ready ? 'mint' : 'plain') as PrepTone,
    };
  return {
    ...base,
    headline: ivCountdown(interview.at, now, interview.dateOnly).replace(/^./, (c) => c.toUpperCase()),
    line: `${lead}${day === 'Tomorrow' ? (interview.format ? 'tomorrow' : 'Tomorrow') : ivDate(interview.at)}${interview.dateOnly ? ', all day' : `, ${when}`}`,
  };
}

/** The hero's spoken summary. */
export function prepHeroSpoken(m: PrepModel): string {
  const hero = prepHero(m);
  const p = prepProgress(m.prep);
  const what = `${m.interview.company} ${m.interview.format ? `${FORMATS[m.interview.format].toLowerCase()} ` : ''}interview prep`;
  const progress = m.locked ? 'part of Nudj Pro' : p.ready ? 'ready' : `${p.done} of ${p.total} done`;
  return `${hero.label}. ${hero.headline}. ${hero.line}. ${what}, ${progress}`;
}

const lines = (text: string) =>
  text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

/** On the day: the few things that matter in the last hours. */
export function prepDaySummary(m: PrepModel) {
  const { interview, now } = m;
  const prep = m.prep ?? prepCreate(interview);
  const format = prepFormat(interview, prep);
  const how = {
    video: 'Video · use the link in your invite',
    phone: 'Phone · check who calls whom',
    onsite: 'Onsite · leave time to get there',
    other: 'Check how you join',
  }[format];
  const left = prep.items.filter((item) => !item.done);
  return {
    when: interview.dateOnly ? 'Today · time not set' : `${ivTime(interview.at)} · ${ivCountdown(interview.at, now)}`,
    how,
    bring: prep.notes.bring.trim() || 'Nothing noted',
    questions: lines(prep.notes.questions),
    stories: lines(prep.notes.stories),
    stillToDo: left.map((item) => item.text),
    spoken: `${interview.company} ${interview.format ? `${FORMATS[interview.format].toLowerCase()} ` : ''}interview today${
      interview.dateOnly ? '' : ` at ${ivTime(interview.at)}, ${ivCountdown(interview.at, now)}`
    }. ${left.length} left to do.`,
  };
}

/** "Video checklist · 2 notes" (the interview sheet's prep row). */
export function prepSummaryLine(prep: Pick<Prep, 'notes' | 'format'> | null, interviewFormat: InterviewFormat | null): string {
  const format = interviewFormat ?? prep?.format;
  const notes = prep ? Object.values(prep.notes).filter((text) => text.trim()).length : 0;
  return [`${format ? FORMATS[format] : 'Interview'} checklist`, notes ? `${notes} ${notes === 1 ? 'note' : 'notes'}` : null]
    .filter(Boolean)
    .join(' · ');
}

let ownItems = 0;

export type PrepChangeContext = {
  round: number;
  interviewFormat: InterviewFormat | null;
  now?: Date;
  /** Earlier rounds (copy_from) and a cancelled interview's prep (reuse_from). */
  earlier?: PrepEarlier[];
  reusable?: ReusablePrep | null;
  /** The id prefix for items this change adds (stable, so later changes can refer to them). */
  localId?: string;
};

const appendNote = (current: string, added: string) => [current.trim(), added.trim()].filter(Boolean).join('\n');

/**
 * A change applied on the phone, the same way the API applies it (so edits
 * show at once and can wait offline, and Debug previews work in memory).
 */
export function applyPrepChange<
  P extends Pick<Prep, 'items' | 'notes' | 'format' | 'removed_defaults'> & ReadyFields & { copied_from_slug?: string | null; progress?: PrepProgress },
>(
  prep: P,
  change: PrepChange,
  { round, interviewFormat, now = getNow(), earlier = [], reusable = null, localId = `local${++ownItems}` }: PrepChangeContext,
): P {
  let next: P = { ...prep, items: prep.items.map((item) => ({ ...item })), notes: { ...prep.notes } };
  // "I'm ready" is kept apart from the ticks (from an older API, worked out
  // before this change), so unticking a full list stops it being ready.
  const marked = prepMarkedReady(prep);
  next.marked_ready_at = marked ? (prep.marked_ready_at ?? prep.ready_at ?? now.toISOString()) : null;
  if (change.ready !== undefined) next.marked_ready_at = change.ready ? (next.marked_ready_at ?? now.toISOString()) : null;
  if (change.format && !interviewFormat) {
    const done = new Map(next.items.filter((item) => item.done).map((item) => [item.key, item.done_at]));
    const defaults = prepDefaultItems(change.format, round, next.removed_defaults).map((item) =>
      done.has(item.key) ? { ...item, done: true, done_at: done.get(item.key) ?? null } : item,
    );
    next = { ...next, format: change.format, items: [...defaults, ...next.items.filter((item) => item.key === null)] };
  }
  for (const [id, done] of Object.entries(change.items_done ?? {})) {
    next.items = next.items.map((item) => (item.id === id ? { ...item, done, done_at: done ? (item.done_at ?? now.toISOString()) : null } : item));
  }
  if (change.add_item?.trim()) {
    next.items = [...next.items, { id: localId, key: null, text: change.add_item.trim(), done: false, done_at: null, link: null }];
  }
  if (change.remove_item) {
    const removed = next.items.find((item) => item.id === change.remove_item);
    if (removed?.key) next.removed_defaults = [...new Set([...next.removed_defaults, removed.key])];
    next.items = next.items.filter((item) => item.id !== change.remove_item);
  }
  if (change.item_order) {
    const byId = new Map(next.items.map((item) => [item.id, item]));
    const ordered = change.item_order.map((id) => byId.get(id)).filter((item): item is PrepItem => !!item);
    if (ordered.length === next.items.length) next.items = ordered;
  }
  for (const [key, text] of Object.entries(change.notes ?? {}) as [PrepNoteKey, string][]) {
    next.notes = { ...next.notes, [key]: text };
    next = prepAutoTick(next, key, now);
  }
  const copied = change.copy_from ? earlier.find((round) => round.prep_slug === change.copy_from) : undefined;
  if (copied?.notes) {
    for (const key of ['questions', 'stories'] as const) {
      if (!copied.notes[key].trim()) continue;
      next.notes = { ...next.notes, [key]: appendNote(next.notes[key], copied.notes[key]) };
      next = prepAutoTick(next, key, now);
    }
    next.copied_from_slug = copied.prep_slug;
  }
  if (change.reuse_from && reusable?.slug === change.reuse_from) {
    const done = new Map(reusable.items.filter((item) => item.done && item.key).map((item) => [item.key, item.done_at]));
    next.items = [
      ...next.items.map((item) => (!item.done && done.has(item.key) ? { ...item, done: true, done_at: done.get(item.key) ?? null } : item)),
      ...reusable.items.filter((item) => item.key === null).map((item, index) => ({ ...item, id: `${localId}-${index}` })),
    ];
    for (const [key, text] of Object.entries(reusable.notes) as [PrepNoteKey, string][]) {
      if (text.trim()) next.notes = { ...next.notes, [key]: appendNote(next.notes[key], text) };
    }
    next.copied_from_slug = reusable.slug;
  }
  // Ready, worked out like the API does: set when it becomes ready, cleared when it stops.
  const progress = prepProgress(next);
  next.ready_at = progress.ready ? (prep.ready_at ?? now.toISOString()) : null;
  if (next.progress) next.progress = progress;
  return next;
}
