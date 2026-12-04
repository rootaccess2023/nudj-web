export const APPLICATION_EVENT_TYPES = [
  'application_created',
  'application_submitted',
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
  /** Gone quiet's "Keep waiting": counts as news, so it asks again after another 21 days. */
  'snoozed',
  /** Write a message's Mark sent for a reply to a rejection, offer or recruiter, or a feedback request (metadata.kind). */
  'message_sent',
] as const;

export type ApplicationEventType = (typeof APPLICATION_EVENT_TYPES)[number];

/** A timeline entry as returned by the API. Datetimes are ISO 8601 UTC strings. */
export type ApplicationEvent = {
  slug: string;
  event_type: ApplicationEventType;
  title: string;
  notes: string | null;
  occurred_at: string | null;
  scheduled_at: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
};

export type ApplicationEventListResponse = { application_events: ApplicationEvent[] };
