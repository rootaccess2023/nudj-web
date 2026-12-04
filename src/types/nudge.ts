export type NudgeType =
  | 'next_action_overdue'
  | 'next_action_due'
  | 'next_action_upcoming'
  | 'interview_soon'
  | 'assessment_due'
  | 'offer_deadline'
  | 'follow_up_suggestion'
  | 'post_interview_follow_up'
  /** After an interview earlier today (server-side since the thank_you_sent update type). */
  | 'interview_thank_you'
  /** "Heard back from Acme?": a follow-up 7+ days or an interview 5+ days ago, nothing logged since. */
  | 'check_in';

export type NudgePriority = 'high' | 'medium' | 'low';

export type NudgeAction = 'open_application' | 'add_update';

/** A server-derived suggestion. `id` is deterministic, not a database id. */
export type Nudge = {
  id: string;
  type: NudgeType;
  priority: NudgePriority;
  job_application_slug: string;
  company_name: string;
  job_title: string;
  title: string;
  /** Already phrased for display in the device time zone, e.g. "Today at 10:00 AM". */
  detail: string;
  due_at: string | null;
  action: NudgeAction;
};
