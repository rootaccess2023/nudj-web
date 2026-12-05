import type { ApplicationEvent } from '@/types/application-event';
import type { JobApplication, JobApplicationStage } from '@/types/job-application';

/** Structured updates accepted by POST /job-applications/:slug/updates. */
export const APPLICATION_UPDATE_TYPES = [
  'stage_changed',
  'assessment_received',
  'interview_scheduled',
  'interview_completed',
  'interview_cancelled',
  'follow_up_sent',
  'thank_you_sent',
  'recruiter_contacted',
  'offer_received',
  'rejected',
  'note_added',
  'withdrawn',
  'snoozed',
  'message_sent',
] as const;

export type ApplicationUpdateType = (typeof APPLICATION_UPDATE_TYPES)[number];

export type ApplicationUpdateInput = {
  type: ApplicationUpdateType;
  /** Required for `stage_changed`. */
  stage?: JobApplicationStage;
  notes?: string | null;
  /** When it happened (ISO 8601 UTC); the server uses "now" when omitted. */
  occurred_at?: string | null;
  /** Interview time or deadline (ISO 8601 UTC); required for `interview_scheduled`. */
  scheduled_at?: string | null;
  /** `recruiter_contacted`: how they got in touch. */
  channel?: ContactChannel | null;
  /** `interview_scheduled`: the interview's format. */
  interview_format?: InterviewFormat | null;
  /** `interview_scheduled`: the video call's link (http or https). */
  meeting_url?: string | null;
  /** `message_sent`: which message (Write a message's started kinds, except a withdrawal). */
  message_kind?: 'rejection_reply' | 'feedback_request' | 'offer_reply' | 'recruiter_reply' | null;
  /**
   * Assessment, interview and offer updates move the stage to match unless
   * this is false (the API defaults to true).
   */
  update_stage?: boolean;
};

export const CONTACT_CHANNELS = ['email', 'phone', 'video', 'linkedin', 'in_person', 'other'] as const;
export type ContactChannel = (typeof CONTACT_CHANNELS)[number];

export const INTERVIEW_FORMATS = ['phone', 'video', 'onsite', 'other'] as const;
export type InterviewFormat = (typeof INTERVIEW_FORMATS)[number];

export type ApplicationUpdateResponse = {
  job_application: JobApplication;
  application_event: ApplicationEvent;
};
