/**
 * The messages Nudj drafts (Rails' MessageDrafts::Kinds), their names and copy,
 * from the app's services/message-drafts.ts. Reminder kinds come from a due
 * reminder (thank-you, follow-up, nudge); started kinds the user starts from
 * an application (Write a message), some after choosing an intent.
 */
export const REMINDER_KINDS = ['interview_thank_you', 'post_interview_follow_up', 'follow_up_suggestion'] as const;
export type ReminderKind = (typeof REMINDER_KINDS)[number];
export const STARTED_KINDS = ['rejection_reply', 'feedback_request', 'offer_reply', 'recruiter_reply', 'withdrawal'] as const;
export type StartedKind = (typeof STARTED_KINDS)[number];
export type DraftKind = ReminderKind | StartedKind;

export type DraftIntent =
  | 'accept'
  | 'decline'
  | 'ask_for_time'
  | 'negotiate'
  | 'interested'
  | 'not_now'
  | 'not_interested'
  | 'other_offer'
  | 'not_a_fit'
  | 'no_reason';

export const MESSAGE_LABELS: Record<DraftKind, { label: string; detail: string }> = {
  interview_thank_you: { label: 'Thank-you for the interview', detail: 'Due on the day' },
  post_interview_follow_up: { label: 'Follow-up after the interview', detail: 'Due for 3 days after' },
  follow_up_suggestion: { label: 'Follow-up on your application', detail: 'After a week without news' },
  rejection_reply: { label: 'Reply to the rejection', detail: 'Thank them and keep the door open' },
  feedback_request: { label: 'Ask for feedback', detail: 'For your next applications' },
  offer_reply: { label: 'Reply to the offer', detail: 'Accept, decline, ask for time or discuss it' },
  recruiter_reply: { label: 'Reply to a recruiter', detail: 'Interested or not' },
  withdrawal: { label: 'Withdraw your application', detail: 'Politely step back' },
};

/** The noun for titles and toasts: "Thank-you to Stripe", "Reply marked sent". */
export const MESSAGE_NOUNS: Record<DraftKind, string> = {
  interview_thank_you: 'Thank-you',
  post_interview_follow_up: 'Follow-up',
  follow_up_suggestion: 'Follow-up',
  rejection_reply: 'Reply',
  feedback_request: 'Feedback request',
  offer_reply: 'Reply',
  recruiter_reply: 'Reply',
  withdrawal: 'Withdrawal',
};

const REPLY_TO: Partial<Record<DraftKind, string>> = { rejection_reply: 'rejection', offer_reply: 'offer', recruiter_reply: 'recruiter' };

/** "Thank-you to Stripe", "Reply to Monzo’s offer", "Withdrawal from Acme". `short`: "Reply to Monzo". */
export function messageTitle(kind: DraftKind, company?: string | null, { short = false } = {}): string {
  const noun = MESSAGE_NOUNS[kind];
  const what = REPLY_TO[kind];
  if (!company) return what && !short ? `Your reply to the ${what}` : `Your ${noun.toLowerCase()}`;
  if (what && !short) return `Reply to ${company}’s ${what}`;
  return `${noun} ${kind === 'withdrawal' ? 'from' : 'to'} ${company}`;
}

export const INTENT_LABELS: Record<DraftIntent, string> = {
  accept: 'Accept',
  decline: 'Decline',
  ask_for_time: 'Ask for more time',
  negotiate: 'Discuss the package',
  interested: 'Interested',
  not_now: 'Not right now',
  not_interested: 'Not interested',
  other_offer: 'I took another offer',
  not_a_fit: 'Not the right fit',
  no_reason: 'No reason given',
};

export const INTENT_QUESTIONS: Partial<Record<StartedKind, string>> = {
  offer_reply: 'Your answer',
  recruiter_reply: 'Your answer',
  withdrawal: 'The reason to give',
};

export const isStartedKind = (kind: string | null | undefined): kind is StartedKind =>
  !!kind && (STARTED_KINDS as readonly string[]).includes(kind);

export const isDraftKind = (kind: string | null | undefined): kind is DraftKind =>
  !!kind && [...REMINDER_KINDS, ...STARTED_KINDS].includes(kind as DraftKind);

/** The user's note for a started message, at most (the server's NOTE_MAX). */
export const DRAFT_NOTE_MAX = 1_000;

/** GET …/messages: what can be drafted for an application now. */
export type DraftOptions = {
  due: ReminderKind | null;
  due_nudge?: string | null;
  kinds: { kind: StartedKind; intents: DraftIntent[] }[];
};

export type MessageDraft = { job_application_slug: string; kind: DraftKind; subject: string; body: string; updated_at: string };

/** Drafts used against a limit: this month's free ones, or today's for everyone. */
export type DraftUsage = { used: number; limit: number };

/** Why a draft couldn't be made, from the server's `code` (see the app's draftProblem). */
export type DraftProblem = 'pro_required' | 'free_draft_limit' | 'nothing_to_send' | 'draft_limit' | 'unavailable' | 'offline';

/** The update logged on Mark sent. */
export function draftLog(kind: DraftKind): { type: string; message_kind?: DraftKind } {
  switch (kind) {
    case 'interview_thank_you':
      return { type: 'thank_you_sent' };
    case 'post_interview_follow_up':
    case 'follow_up_suggestion':
      return { type: 'follow_up_sent' };
    case 'withdrawal':
      return { type: 'withdrawn' };
    default:
      return { type: 'message_sent', message_kind: kind };
  }
}

/** "[name]", "[your name]": the gaps to fill in before sending. */
const PLACEHOLDER = /\[[^\]\n]{1,40}\]/g;
export const placeholdersIn = (text: string) => [...new Set(text.match(PLACEHOLDER) ?? [])];

/** A new email in the user's mail app; `to` when the application has a contact's address. */
export const mailtoUrl = (subject: string, body: string, to = '') =>
  `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

/** Where a free user stands this month; null = no limit (Pro, or the limit is off). */
export type DraftAllowance = { used: number; limit: number; left: number; low: boolean; out: boolean };

export function draftAllowance(usage: DraftUsage | null | undefined): DraftAllowance | null {
  if (!usage) return null;
  const left = Math.max(0, usage.limit - usage.used);
  return { ...usage, left, low: usage.used >= Math.ceil(usage.limit * 0.8), out: left === 0 };
}

export const draftsLeft = (left: number) => `${left} free ${left === 1 ? 'message' : 'messages'} left this month`;

/** When free messages start again: the 1st of next month (UTC, as the server counts), e.g. "1 December". */
export function draftsResetOn(now: Date): string {
  const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  return `1 ${next.toLocaleString('en-GB', { month: 'long', timeZone: 'UTC' })}`;
}

export const draftsMonth = (now: Date) => now.toLocaleString('en-GB', { month: 'long', timeZone: 'UTC' });

/** Routes. */
export const writeRoute = (slug: string, { kind, company }: { kind?: StartedKind; company?: string | null } = {}) =>
  `/applications/${encodeURIComponent(slug)}/write${query({ kind, company })}`;

export type DraftRouteParams = {
  kind?: DraftKind;
  intent?: DraftIntent | null;
  note?: string;
  company?: string | null;
  /** The reminder it's for. */
  nudge?: string | null;
  /** From a reminder: marking it sent ticks it off as done (Today's done list: title, counted). */
  title?: string;
  counted?: boolean;
};

export const draftRoute = (slug: string, p: DraftRouteParams) =>
  `/applications/${encodeURIComponent(slug)}/draft${query({
    kind: p.kind,
    intent: p.intent ?? undefined,
    note: p.note,
    company: p.company ?? undefined,
    nudge: p.nudge ?? undefined,
    title: p.title,
    counted: p.title ? (p.counted ? '1' : '0') : undefined,
  })}`;

function query(params: Record<string, string | null | undefined>) {
  const q = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => v && q.set(k, v));
  const s = q.toString();
  return s ? `?${s}` : '';
}
