/**
 * Nudj Briefing: the single most relevant thing to know or do about one
 * application, worked out by the API (Briefings::Evaluator). The app only
 * renders it and carries out its action.
 */

/** Actions the app knows how to carry out. Unknown types are ignored (no button). */
export const BRIEFING_ACTION_TYPES = [
  'open_job_posting',
  'mark_applied',
  'set_reminder',
  'view_reminder',
  'plan_follow_up',
  'prepare_interview',
  'view_assessment',
  'review_offer',
  'add_offer_details',
  'add_reflection',
  'record_follow_up',
  'record_interview_outcome',
] as const;

export type BriefingActionType = (typeof BRIEFING_ACTION_TYPES)[number];

export type BriefingAction = {
  type: BriefingActionType | (string & {});
  label: string;
  /** open_job_posting only. */
  url?: string;
  /** prepare_interview, view_assessment, review_offer and record_interview_outcome: the event to open. */
  event_slug?: string;
};

/** How the card presents itself; it never changes what the briefing says. */
export type BriefingTone = 'calm' | 'attention' | 'celebrate' | 'neutral';

/** Whether anything needs the user, separate from the hiring stage. Derived by the API, never stored. */
export type AttentionState = 'action_needed' | 'coming_up' | 'all_caught_up';

/** How to read `due_at`: a deadline can become overdue; an event (an interview) can't. */
export type BriefingTiming = 'deadline' | 'event';

export type Briefing = {
  /** Identifies this recommendation opportunity; sent back to dismiss it. */
  key: string;
  /** The rule that produced it, e.g. "follow_up_due", "nothing_to_do". */
  type: string;
  /** 0 (most urgent) to 5. */
  priority: number;
  tone: BriefingTone;
  title: string;
  description: string;
  /** Factual explanation for "Why am I seeing this?". */
  reason: string;
  /** The deadline or interview time this is about, if any (ISO 8601 UTC). */
  due_at: string | null;
  action: BriefingAction | null;
  dismissible: boolean;
  source_event_slug: string | null;
  /** What it's about when that's a scheduled item ("event:<slug>", "reminder:<epoch>"); matches UpNext.subject. */
  subject: string | null;
  /** Used instead of `description` when Up Next already shows the subject's date. */
  brief_description: string | null;
  attention: AttentionState;
  /** The task or event itself, e.g. "Finish coding test". */
  headline: string;
  timing: BriefingTiming | null;
  /** Short factual line shown when there's no `due_at`, e.g. "Applied 2 days ago · No response recorded yet". */
  context: string | null;
  /** One sentence of advice that adds to the headline; null once the user dismissed it. */
  insight: string | null;
  /**
   * The user dismissed this suggestion. The card still shows the interview,
   * deadline or reminder and its action, without the advice.
   */
  suggestion_dismissed?: boolean;
};

/** The next confirmed interview, deadline or reminder on an application. Facts only. */
export type UpNext = {
  subject: string;
  kind: 'interview' | 'assessment' | 'offer' | 'reminder';
  title: string;
  /** e.g. "Video call". */
  detail: string | null;
  at: string | null;
  overdue: boolean;
  event_slug: string | null;
};

export type BriefingResponse = { briefing: Briefing | null; up_next?: UpNext | null };
