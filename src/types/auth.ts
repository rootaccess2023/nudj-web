import type { SearchStatus } from '@/types/shared';

/**
 * The user's plan and free-limit usage, worked out by Rails (Entitlements).
 * The app never decides "is this user Pro?" from Adapty alone: see
 * useEntitlements.
 */
export type Subscription = {
  plan: 'free' | 'pro';
  /** null = no limit (Pro, or limits turned off in Control Center). */
  applications_limit: number | null;
  /** Applications that aren't archived, as the server counts them for the limit. */
  applications_used: number;
  /** Free users see the usage meter from this many applications: 80% of the free limit by default (Control Center → usage_warning_percent). */
  usage_warning_at: number;
  /** ISO 8601. null = free, or Pro with no end date (e.g. a manual grant). */
  expires_at: string | null;
  will_renew: boolean;
  /** Where Pro was bought: app_store, play_store, stripe, or anything else Adapty sends. */
  store: string | null;
  /** Write a message limited on Free: drafts a month, and drafted this month. null = no limit. Missing from older APIs. */
  drafts_limit?: number | null;
  drafts_used?: number | null;
  /** Each Pro feature: whether this user has it (Pro, or made free in Control Center). */
  features?: Partial<Record<ProFeature, boolean>>;
  /** Control Center's "Give everyone Pro features": every Pro feature is free, so there's nothing to upgrade for. */
  pro_features_for_everyone?: boolean;
};

/** Pro features, as Rails names them (Entitlements::PRO_FEATURES). Add new ones here too. */
export const PRO_FEATURES = ['unlimited_applications', 'interview_prep_notes', 'search_insights', 'write_message'] as const;
export type ProFeature = (typeof PRO_FEATURES)[number];

export type User = {
  slug: string;
  /** null until set: email signups don't ask for a name (see onboarding's name step). */
  first_name: string | null;
  last_name: string | null;
  email: string;
  /** A new email waiting for its confirmation link; until then the account uses `email`. Missing from older APIs. */
  pending_email?: string | null;
  /** How the account signs in: "password", "apple", "google". Missing from older APIs. */
  sign_in_methods?: string[];
  /** Applications per week; null until set in onboarding. */
  weekly_goal: number | null;
  weekly_goal_paused: boolean;
  /** Missing from APIs older than the field; see DEFAULT_SEARCH_STATUS. */
  search_status?: SearchStatus;
  /** Reminder preferences; missing from older APIs (see DEFAULT_REMINDER_PREFERENCES). */
  reminder_hour?: number;
  remind_follow_ups?: boolean;
  remind_deadlines?: boolean;
  remind_gone_quiet?: boolean;
  /** Today's "Get started" checklist is finished; it's never shown again. Missing from older APIs. */
  get_started_completed?: boolean;
  /** Permanent ID shared with outside services: Adapty's customer user ID. Never shown to the user. */
  master_id: string;
  subscription: Subscription;
};

export type AuthResponse = {
  user: User;
  token: string;
};

export type LoginParams = {
  email: string;
  password: string;
};

export type SignupParams = {
  email: string;
  password: string;
};

/** Signed in: a new password, with the current one. */
export type PasswordChangeParams = {
  current_password: string;
  password: string;
};

/** Signed in: a new email (confirmed by an emailed link), with the current password. */
export type EmailChangeParams = {
  email: string;
  current_password: string;
};

/** Setting a new password with the token from an emailed reset link. */
export type ResetPasswordParams = {
  token: string;
  password: string;
};

export type ProfileParams = {
  first_name: string;
  last_name: string;
};

export type SearchStatusParams = {
  search_status: SearchStatus;
};

export type WeeklyGoalParams = {
  weekly_goal?: number;
  weekly_goal_paused?: boolean;
};

/** When the daily reminder goes out (local hour, 0–23) and which kinds of item it includes. */
export type ReminderPreferencesParams = {
  reminder_hour?: number;
  remind_follow_ups?: boolean;
  remind_deadlines?: boolean;
  remind_gone_quiet?: boolean;
};

/** Settings that save on every change and show it right away (AuthContext#updatePreferences). */
export type PreferencesParams = WeeklyGoalParams & ReminderPreferencesParams & { get_started_completed?: boolean };

export type SocialProvider = 'apple' | 'google';

/**
 * A provider ID token obtained on the device, sent once to Rails for
 * server-side verification. Kept in memory only, never persisted.
 */
export type ProviderCredential =
  | { provider: 'google'; idToken: string }
  | {
      provider: 'apple';
      idToken: string;
      /** Raw nonce; Apple received (and signed) its SHA-256 digest. */
      nonce: string;
      /** Only present on the first authorization. */
      fullName: { given_name?: string; family_name?: string } | null;
      /** Single-use; only sent when deleting the account, to revoke Apple's tokens. */
      authorizationCode: string | null;
    };

/** Proof of identity the server asks for before deleting an account. */
/** Why someone is leaving. Keys are stored by the API (AccountDeletion::REASONS); keep them in sync. */
export const DELETION_REASONS = {
  found_job: 'Found a job',
  stopped_looking: 'Stopped looking',
  not_useful: 'Not useful for me',
  too_many_notifications: 'Too many notifications',
  hard_to_use: 'Hard to use',
  privacy: 'Privacy concerns',
  other: 'Other',
} as const;

export type DeletionReason = keyof typeof DELETION_REASONS;

/** Optional, sent with the deletion; kept anonymously so the team can learn why people leave. */
export type AccountDeletionFeedback = { reason?: DeletionReason; feedback?: string };

export type AccountDeletionProof =
  | { password: string }
  | { apple: { id_token: string; nonce: string; authorization_code: string } };
