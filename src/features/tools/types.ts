/* API shapes for the tools (copied from nudj-expo src/services/*). */
import type { JobApplicationStage } from '@/types/job-application';
import type { Nudge } from '@/types/nudge';

// --- interviews ---

export type InterviewFormat = 'phone' | 'video' | 'onsite' | 'other';

/** An interview, assessment deadline or offer deadline. `at` is ISO 8601 UTC; `date_only` = no time of day. */
export type InterviewItem = {
  kind: 'interview' | 'assessment' | 'offer';
  event_slug: string;
  job_application_slug: string;
  company_name: string;
  job_title: string;
  stage: JobApplicationStage;
  at: string;
  date_only: boolean;
  /** Cancelled interviews stay in `upcoming` for the rest of their day. */
  status: 'scheduled' | 'cancelled';
  /** Interviews only, when the user picked one. */
  format: InterviewFormat | null;
  /** Interviews only: prep progress, or null before prep is opened. Missing from an older API. */
  prep?: PrepProgress | null;
  /** Interviews only: the video call link, when one was saved. Missing from an older API. */
  meeting_url?: string | null;
};

/** An after-interview nudge (thank-you note or follow-up), with the interview it's about. */
export type InterviewNudge = Nudge & {
  kind: 'thank_you' | 'follow_up';
  interview_at: string | null;
  format: InterviewFormat | null;
};

/** An interview that has happened, with the application's current stage and next round. */
export type PastInterview = {
  event_slug: string;
  job_application_slug: string;
  company_name: string;
  job_title: string;
  stage: JobApplicationStage;
  at: string;
  format: InterviewFormat | null;
  next_at: string | null;
};

/** GET /api/v1/interviews. `upcoming` soonest first, `after`: thank-yous and follow-ups due, `past` newest first. */
export type InterviewsResponse = {
  upcoming: InterviewItem[];
  after: InterviewNudge[];
  past: PastInterview[];
};

// --- ghosted ---

export type GhostedReason = 'followed_up_no_reply' | 'long_silence';

/** A ghosted application. Datetimes are ISO 8601. */
export type GhostedRow = {
  slug: string;
  company_name: string;
  job_title: string;
  /** The user has logged a follow-up (so "One last nudge" isn't offered). */
  followed_up: boolean;
  reason: GhostedReason;
  /** Local days since the last news. */
  quiet_days: number;
  /** followed_up_no_reply only: when the ignored follow-up was sent. */
  followed_up_at: string | null;
};

/** Quiet for 3+ weeks, not ghosted yet. */
export type FadingRow = { slug: string; company_name: string; job_title: string; followed_up: boolean; quiet_days: number };

/** A ghosted application that got news in the last 7 days. */
export type CameBackRow = {
  slug: string;
  company_name: string;
  job_title: string;
  at: string;
  /** The reply's event type (e.g. interview_scheduled). */
  event_type: string;
  /** Local days of silence before the reply. */
  silent_days: number;
};

export type ClosedRow = { slug: string; company_name: string; job_title: string; archived_at: string };

export type GhostedShareCount = { count: number; names: string[] };

/**
 * GET /api/v1/ghosted: the Ghosted tool (see GhostedInsights in nudj-rails).
 * `ghosted`: followed up and ignored first, then long silence, longest quiet
 * first; `fading`: longest quiet first; `came_back`: newest first.
 */
export type Ghosted = {
  now: string;
  live_count: number;
  healthy_live: [number, number];
  soft_mode: boolean;
  has_applications: boolean;
  /** Fewer than 5 applications, none older than 3 weeks. */
  early: boolean;
  ghosted: GhostedRow[];
  fading: FadingRow[];
  came_back: CameBackRow[];
  closed_this_month: ClosedRow[];
  share: { month: GhostedShareCount; year: GhostedShareCount };
};

// --- weekly-goal ---

export type WeeklyGoal = {
  /** Applications per week, 1–100. */
  target: number;
  paused: boolean;
};

export const GOAL_MIN = 1;
export const GOAL_MAX = 100;
export const DEFAULT_WEEKLY_GOAL: WeeklyGoal = { target: 5, paused: false };

// --- Progress (GET /api/v1/weekly_goal) ----------------------------------------

/** An application sent this week. `applied_at` is ISO 8601 UTC. */
export type GoalApplication = { slug: string; company_name: string; job_title: string; applied_at: string };
export type GoalDraft = { slug: string; company_name: string; job_title: string };
/** A completed week. `goal` is the goal that week (null if none was set yet). */
export type GoalWeekSummary = { week_start: string; count: number; goal: number | null };

/**
 * This week's progress. Weeks run Monday to Sunday in the user's time zone;
 * dates are "YYYY-MM-DD". `today_index`: 0 = Monday … 6 = Sunday.
 */
export type WeeklyGoalProgress = {
  set: boolean;
  target: number | null;
  /** Paused in Weekly goal, or because the search is paused. */
  paused: boolean;
  /** The search is paused (Profile), which pauses the goal; older APIs leave it out. */
  paused_by_search?: boolean;
  week_start: string;
  week_end: string;
  today_index: number;
  /** Newest first. */
  sent: GoalApplication[];
  /** Most recently updated first, at most 3. */
  drafts: GoalDraft[];
  /** null for an account that signed up this week. */
  last_week: { count: number; goal: number | null } | null;
  /** Up to 7 completed weeks before this one, oldest first. */
  history: GoalWeekSummary[];
};

/** A completed week and what was sent in it (GET /api/v1/weekly_goal/weeks/:week_start). */
export type GoalWeek = {
  week_start: string;
  week_end: string;
  goal: number | null;
  count: number;
  /** Newest first, with each application's current stage. */
  applications: (GoalApplication & { stage: JobApplicationStage })[];
};

// --- search-insights ---

export type SearchRange = '30d' | '90d' | 'all';
/** Where an application sits in the harbour: in progress, waiting (at sea), a no, or gone quiet / withdrawn (horizon). */
export type Place = 'moving' | 'sea' | 'no' | 'horizon';
/** The furthest an application got. */
export type SearchResultKey = 'offer' | 'interview' | 'rejected' | 'withdrawn' | 'quiet' | 'waiting';
export type NextStepKind =
  | 'offer'
  | 'interview'
  | 'assessment'
  | 'interviewed'
  | 'interview_undated'
  | 'assessment_undated'
  | 'in_touch';

/** A counted application. Datetimes are ISO 8601. */
export type SearchRow = {
  slug: string;
  company_name: string;
  job_title: string;
  applied_at: string;
  last_activity_at: string;
  archived: boolean;
  result: SearchResultKey;
  followed_up: boolean;
  /** In progress (`moving`) only. `due`: interview time, assessment deadline or offer reply-by; `at`: when interviewed. */
  next_step: { kind: NextStepKind; at: string | null; due: string | null } | null;
};

export type SearchQuietRow = {
  slug: string;
  company_name: string;
  job_title: string;
  applied_at: string;
  last_activity_at: string;
  /** Whole days since the last activity. */
  days: number;
  followed_up: boolean;
};

export type SearchSourceCount = { key: string; name: string; sent: number; replied: number; interviews: number };

/**
 * GET /api/v1/search-insights?range=: the Your search tool. Only applications
 * with an applied date in the range count; drafts never do. A reply is the
 * first answer of any kind, a no included; gone quiet is 21 days without news.
 */
export type SearchInsights = {
  range: SearchRange;
  /**
   * Free users while Your search's insights are Pro-only: always all time,
   * with no funnel, weeks, sources or reply times (Rails leaves them out).
   * Older APIs leave it out.
   */
  locked?: boolean;
  generated_at: string;
  first_applied_at: string | null;
  sent: number;
  results: Record<SearchResultKey, number>;
  groups: Record<Place, SearchRow[]>;
  /** The same rows as groups.moving. */
  in_progress: SearchRow[];
  replies: {
    count: number;
    rejections: number;
    /** Null below 3 replies. */
    median_days: number | null;
    each: { slug: string; company_name: string; days: number; kind: 'yes' | 'no' }[];
  };
  /** Null while locked. */
  funnel: { sent: number; replied: number; interview: number; offer: number } | null;
  /** Eight weeks, oldest first; the last is this week. `start` is its Monday (yyyy-mm-dd, local). */
  weeks: { start: string; sent: number; replies: number; interviews?: number }[];
  /** key 'none' = no source entered. */
  sources: SearchSourceCount[];
  /** Not archived, longest quiet first. */
  gone_quiet: SearchQuietRow[];
  /** Every counted application, newest first. */
  boats: { place: Place; offer: boolean }[];
};

// --- tidy-up ---

/** An application as Tidy up shows it. Datetimes are ISO 8601. */
export type TidyApp = {
  slug: string;
  company_name: string;
  job_title: string;
  stage: JobApplicationStage;
  applied_at: string | null;
  source: string | null;
  job_url: string | null;
  location: string | null;
  events_count: number;
};

export type TidyDiffField = 'job_title' | 'applied_at' | 'source' | 'job_url' | 'stage';

/** Two applications for the same job: the same link, or the same company and title. */
export type DuplicateIssue = {
  type: 'duplicate';
  /** "dup:<slugA>:<slugB>", slugs sorted. */
  id: string;
  match: 'link' | 'similar';
  apps: [TidyApp, TidyApp];
  /** The slug to keep: furthest along, then more events, then the older. */
  keep: string;
  differs: TidyDiffField[];
};

/** A logged event implies a later stage than the application has (Pro). */
export type StageIssue = {
  type: 'stage';
  id: string;
  app: TidyApp;
  suggested: JobApplicationStage;
  event: { type: string; logged_at: string; scheduled_at: string | null };
};

/** An interview whose time has passed with nothing logged since (Pro). */
export type OutcomeIssue = { type: 'outcome'; id: string; app: TidyApp; interview_at: string };

export type MissingField = 'applied_at' | 'job_url';
/** No applied date (drafts are exempt) and/or no job link. */
export type MissingIssue = { type: 'missing'; id: string; app: TidyApp; missing: MissingField[] };

export type TidyIssue = DuplicateIssue | StageIssue | OutcomeIssue | MissingIssue;
export type TidyIssueType = TidyIssue['type'];

/**
 * GET /api/v1/tidy-up (TidyUpIssues in nudj-rails). Every issue whatever the
 * plan: the app hides the Pro ones. `quiet_count`: gone quiet, for Ghosted.
 */
export type TidyUp = {
  issues: TidyIssue[];
  quiet_count: number;
  /** Rounded %: as counted now, and once every issue is fixed. */
  stats: { response_rate: { now: number; tidied: number } };
  /** Free slots merging every duplicate would free. */
  slots_freed: number;
};

// --- prep ---

export type PrepNoteKey = 'questions' | 'stories' | 'bring' | 'notes';

export type PrepItem = {
  id: string;
  /** The default item's key; null for the user's own. */
  key: string | null;
  text: string;
  done: boolean;
  done_at: string | null;
  /** The note that ticks it when filled in. */
  link: 'questions' | 'stories' | 'bring' | null;
};

export type PrepProgress = { done: number; total: number; ready: boolean; started: boolean };

export type Prep = {
  slug: string;
  round: number;
  /** Only when the interview has no format: the user's pick for the checklist. */
  format: InterviewFormat | null;
  items: PrepItem[];
  removed_defaults: string[];
  notes: Record<PrepNoteKey, string>;
  /** Set whenever it's ready: every item ticked, or "I'm ready". */
  ready_at: string | null;
  /** Only the user's own "I'm ready". Missing from an older API (see prepMarkedReady). */
  marked_ready_at?: string | null;
  /** The interview's time before a reschedule moved this prep with it. */
  moved_from_at: string | null;
  copied_from_slug: string | null;
  updated_at: string;
  progress: PrepProgress;
};

export type PrepInterview = {
  event_slug: string;
  job_application_slug: string;
  company_name: string;
  job_title: string;
  at: string;
  date_only: boolean;
  format: InterviewFormat | null;
  status: 'scheduled' | 'cancelled' | 'completed';
  round: number;
  notes: string | null;
  thank_you_sent: boolean;
  /** The video call link, when one was saved (the day card's Join call). */
  meeting_url?: string | null;
};

export type PrepEarlier = {
  event_slug: string;
  round: number;
  at: string;
  format: InterviewFormat | null;
  prep_slug: string | null;
  progress: PrepProgress | null;
  copyable: boolean;
  /** What "Copy questions and stories" copies (null before that round's prep was opened). */
  notes?: { questions: string; stories: string } | null;
};

/** "Use your earlier prep": a cancelled interview's prep on the same application, until used. */
export type ReusablePrep = {
  slug: string;
  at: string;
  progress: PrepProgress;
  items: PrepItem[];
  notes: Record<PrepNoteKey, string>;
};

/** GET /api/v1/interviews/:event_slug/prep, and every prep write's response. */
export type PrepPayload = {
  /** null until the prep is first opened (created). */
  prep: Prep | null;
  interview: PrepInterview;
  /** has_job_post: a job post is saved with it (Keep the whole job post); missing from older APIs. */
  application: { notes: string | null; job_url: string | null; source: string | null; has_job_post?: boolean };
  earlier: PrepEarlier[];
  reusable_prep?: ReusablePrep | null;
  /** Notes, own items and earlier rounds are Pro (Control Center). */
  locked: boolean;
  /** Passed or cancelled: kept, but can't change. */
  read_only: boolean;
};

/** One save: any of these, applied in this order by the API. */
export type PrepChange = {
  format?: InterviewFormat;
  items_done?: Record<string, boolean>;
  add_item?: string;
  remove_item?: string;
  item_order?: string[];
  notes?: Partial<Record<PrepNoteKey, string>>;
  copy_from?: string;
  /** A ReusablePrep's slug. */
  reuse_from?: string;
  /** "I'm ready" (Today): ready without ticking every item; false undoes it. */
  ready?: boolean;
};

