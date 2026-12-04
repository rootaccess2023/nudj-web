import type { Briefing, UpNext } from '@/types/briefing';

export const JOB_APPLICATION_STAGES = [
  'draft',
  'applied',
  'assessment',
  'interview',
  'offer',
  'rejected',
  'withdrawn',
] as const;

export type JobApplicationStage = (typeof JOB_APPLICATION_STAGES)[number];

/** A job application as returned by the API. Datetimes are ISO 8601 UTC strings. */
export type JobApplication = {
  slug: string;
  company_name: string;
  job_title: string;
  stage: JobApplicationStage;
  /** Free text, e.g. "London, UK" or "Remote". Missing from an older API. */
  location?: string | null;
  source: string | null;
  job_url: string | null;
  applied_at: string | null;
  next_action: string | null;
  next_action_at: string | null;
  notes: string | null;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
  /** The latest event (else when applied, else created). Editing isn't news. Missing from an older API. */
  last_news_at?: string | null;
  /** In progress, nothing planned ahead and no news for 21+ days (the API's rule, GoneQuiet). */
  gone_quiet?: boolean;
  // About the role and People. Not stored by nudj-rails yet: the job page's snapshot
  // (from Share jobs to Nudj's reader) and the people involved. Missing = not shown.
  /** e.g. "£85–95k". */
  salary?: string | null;
  work_mode?: WorkMode | null;
  /** A few sentences from the job post, kept when it was added (posts disappear). */
  job_summary?: string | null;
  contacts?: ApplicationContact[];
};

export type WorkMode = 'remote' | 'hybrid' | 'onsite';

export type ApplicationContact = { name: string; role?: string | null; email?: string | null; linkedin_url?: string | null };

/** Writable fields. `null` clears an optional field. */
export type JobApplicationInput = {
  company_name: string;
  job_title: string;
  stage: JobApplicationStage;
  location: string | null;
  source: string | null;
  job_url: string | null;
  applied_at: string | null;
  next_action: string | null;
  next_action_at: string | null;
  notes: string | null;
  salary?: string | null;
  work_mode?: WorkMode | null;
  job_summary?: string | null;
  contacts?: ApplicationContact[];
};

/** Fields changed through the Edit screen. Stage changes go through structured updates. */
export type JobApplicationEditInput = Omit<JobApplicationInput, 'stage'>;

export type JobApplicationResponse = { job_application: JobApplication };
/** GET /job-applications/:slug also includes the briefing (null when archived or unavailable). */
export type JobApplicationDetailResponse = JobApplicationResponse & { briefing?: Briefing | null; up_next?: UpNext | null };
export type JobApplicationListResponse = { job_applications: JobApplication[] };
