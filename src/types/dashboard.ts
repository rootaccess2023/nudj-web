import type { PrepProgress } from '@/types/shared';
import type { InterviewFormat } from '@/types/job-application-update';
import type { Nudge } from '@/types/nudge';

export type UpcomingEvent = {
  slug: string;
  type: 'interview_scheduled' | 'assessment_received' | 'offer_received';
  job_application_slug: string;
  company_name: string;
  job_title: string;
  title: string;
  scheduled_at: string;
  /** Interviews only: prep progress, or null before prep is opened. Missing from an older API. */
  prep?: PrepProgress | null;
  /** Interviews only: phone, video, onsite or other; null when not given. Missing from an older API. */
  format?: InterviewFormat | null;
  /** Interviews only: the video call's link, when logged. Missing from an older API. */
  meeting_url?: string | null;
  /** Interviews only: an interview_completed was logged after it. Missing from an older API. */
  completed?: boolean | null;
};

export type DashboardSummary = {
  /** Not archived, rejected or withdrawn. */
  active: number;
  interviews: number;
  offers: number;
  /** All non-archived applications, including rejected/withdrawn. */
  total: number;
  /** Archived applications. Missing from older servers (read as 0). */
  archived?: number;
};

export type Dashboard = {
  nudges: Nudge[];
  /** Events from now on, at most 5 (what the App Store app reads). */
  upcoming: UpcomingEvent[];
  /**
   * Every event today in the user's time zone (including ones that have
   * started, and date-only deadlines), then up to 5 later ones. Missing from
   * an API deployed before it was added.
   */
  schedule?: { today: UpcomingEvent[]; upcoming: UpcomingEvent[] };
  summary: DashboardSummary;
  /** Ids of nudges ticked off (still hidden); the API's own nudges already leave them out. */
  dismissed_nudge_keys: string[];
  /** Nudges ticked off today (user's time zone), oldest first. Missing from an older API. */
  done_today?: DoneToday[];
};

/** A tick from today, as Today's plan counts and lists it. */
export type DoneToday = { nudge_key: string; title: string; counted: boolean; done_at: string };
