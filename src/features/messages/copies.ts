import { useSyncExternalStore } from 'react';

import { useAuth } from '@/auth/auth';
import type { Subscription } from '@/types/auth';
import { draftAllowance, type DraftAllowance, type DraftIntent, type DraftKind, type DraftUsage } from './kinds';

/**
 * Messages as they stand in this browser: written by Nudj, maybe edited, not
 * yet marked sent (the app keeps them on the phone, services/draft-copies.ts).
 * One per application and kind, under the app's storage key, so edits survive
 * leaving the page and Messages can list what's written. `sentAt` and
 * `dismissedAt` are kept as markers so Messages stops suggesting it.
 */
export type DraftCopy = {
  kind: DraftKind;
  slug: string;
  company: string | null;
  nudge: string | null;
  intent: DraftIntent | null;
  subject: string;
  body: string;
  edited: boolean;
  at: string;
  sentAt?: string | null;
  dismissedAt?: string | null;
};

type Copies = Record<string, DraftCopy>;

const KEEP_DAYS = 30;
export const copyKey = (slug: string, kind: DraftKind) => `${slug}:${kind}`;
const storageKey = (userSlug: string) => `nudj:draft-cache:v1:${userSlug}`;

let owner: string | null = null;
let copies: Copies = {};
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

function isCopy(value: unknown): value is DraftCopy {
  const c = value as Partial<DraftCopy> | null;
  return !!c && typeof c.slug === 'string' && typeof c.kind === 'string' && typeof c.subject === 'string' && typeof c.body === 'string' && typeof c.at === 'string';
}

function load(userSlug: string) {
  if (owner === userSlug) return;
  owner = userSlug;
  copies = {};
  try {
    const stored = JSON.parse(localStorage.getItem(storageKey(userSlug)) ?? '{}') as Record<string, unknown>;
    const cutoff = Date.now() - KEEP_DAYS * 86_400_000;
    copies = Object.fromEntries(
      Object.entries(stored).filter(
        (e): e is [string, DraftCopy] =>
          isCopy(e[1]) && Math.max(...[e[1].at, e[1].sentAt, e[1].dismissedAt].map((d) => (d ? Date.parse(d) : 0))) > cutoff,
      ),
    );
  } catch {
    /* unreadable: start empty */
  }
}

/** Saves (or with null, forgets) one application's copy of a kind. */
export function saveDraftCopy(userSlug: string, slug: string, kind: DraftKind, copy: DraftCopy | null) {
  load(userSlug);
  copies = { ...copies };
  if (copy) copies[copyKey(slug, kind)] = copy;
  else delete copies[copyKey(slug, kind)];
  try {
    localStorage.setItem(storageKey(userSlug), JSON.stringify(copies));
  } catch {
    /* private mode: kept until reload */
  }
  emit();
}

const EMPTY: Copies = {};

/** This account's copies. */
export function useDraftCopies(): Copies {
  const { user } = useAuth();
  if (user) load(user.slug);
  const current = useSyncExternalStore(subscribe, () => copies);
  return user ? current : EMPTY;
}

/** The copy of this kind for the application, not sent or hidden: for this reminder or answer when given. */
export function copyFor(all: Copies, slug: string, kind: DraftKind, { nudge, intent }: { nudge?: string | null; intent?: string | null } = {}) {
  const copy = all[copyKey(slug, kind)];
  if (!copy || copy.sentAt || copy.dismissedAt) return undefined;
  if (nudge && copy.nudge !== nudge) return undefined;
  if (intent && copy.intent !== intent) return undefined;
  return copy;
}

/** Every copy not marked sent or hidden, most recently touched first. */
export const writtenCopies = (all: Copies) =>
  Object.values(all)
    .filter((c) => !c.sentAt && !c.dismissedAt)
    .sort((a, b) => b.at.localeCompare(a.at));

/** Copies marked sent since `since`, most recent first. */
export const sentCopiesSince = (all: Copies, since: Date) =>
  Object.values(all)
    .filter((c) => c.sentAt && new Date(c.sentAt) >= since)
    .sort((a, b) => b.sentAt!.localeCompare(a.sentAt!));

/* ---------- free drafts this month, and today's cap ---------- */

/** The usage the last draft response reported: newer than /auth/me until reload. */
let noted: { user: string; usage: DraftUsage | null } | null = null;
let daily: { user: string; usage: DraftUsage } | null = null;

export function noteDraftUsage(userSlug: string, usage: DraftUsage | null) {
  noted = { user: userSlug, usage };
  emit();
}

/** Today's writing calls, from a draft response or a draft_limit refusal. */
export function noteDailyDrafts(userSlug: string, usage: DraftUsage | null) {
  if (!usage) return;
  daily = { user: userSlug, usage };
  emit();
}

/**
 * Control Center's "Give everyone Pro features": nothing to upgrade for. Read
 * with the applications limit, as Profile does: a free plan that still has a
 * limit isn't one where everyone has Pro.
 */
const everyoneHasPro = (sub: Subscription) => !!sub.pro_features_for_everyone && sub.applications_limit == null;

/** Whether this user may have drafts written at all (Pro-only on Free when Control Center says so). */
export function useCanWrite(): boolean {
  const { user } = useAuth();
  if (!user) return true;
  const sub = user.subscription;
  return sub.plan === 'pro' || everyoneHasPro(sub) || (sub.features?.write_message ?? true);
}

/** Where this free user stands with this month's drafts, or null when there's no limit. */
export function useDraftAllowance(): DraftAllowance | null {
  const { user } = useAuth();
  const latest = useSyncExternalStore(subscribe, () => noted);
  if (!user) return null;
  const sub = user.subscription;
  if (sub.plan === 'pro' || everyoneHasPro(sub)) return null;
  if (latest && latest.user === user.slug) return draftAllowance(latest.usage);
  return sub.drafts_limit == null ? null : draftAllowance({ used: sub.drafts_used ?? 0, limit: sub.drafts_limit });
}

/** Today's writing calls left, once it's 3 or fewer; else null. */
export function useDailyDrafts(): { left: number; out: boolean } | null {
  const { user } = useAuth();
  const today = useSyncExternalStore(subscribe, () => daily);
  if (!user || !today || today.user !== user.slug) return null;
  const left = Math.max(0, today.usage.limit - today.usage.used);
  return left <= 3 ? { left, out: left === 0 } : null;
}
