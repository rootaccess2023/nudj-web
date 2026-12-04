import type { JobApplicationStage } from '@/types/job-application';

export const STAGE_LABELS: Record<JobApplicationStage, string> = {
  draft: 'Not applied',
  applied: 'Applied',
  assessment: 'Assessment',
  interview: 'Interview',
  offer: 'Offer',
  rejected: 'Rejected',
  withdrawn: 'Withdrawn',
};

/** Order of the groups on Applications: the most advanced first. */
export const STAGE_ORDER: JobApplicationStage[] = ['offer', 'interview', 'assessment', 'applied', 'draft', 'rejected', 'withdrawn'];
export const CLOSED_STAGES: JobApplicationStage[] = ['rejected', 'withdrawn'];

const DAY = 86_400_000;
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

/** Whole days from today to the date (negative in the past), in the viewer's time zone. */
export const daysFromToday = (iso: string) => Math.round((startOfDay(new Date(iso)) - startOfDay(new Date())) / DAY);

export const time = (iso: string) => new Date(iso).toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true }).toUpperCase();

/** "Today", "Tomorrow", "Thu 19", or "12 Oct" further out, like the app's rows. */
export function day(iso: string) {
  const n = daysFromToday(iso);
  if (n === 0) return 'Today';
  if (n === 1) return 'Tomorrow';
  if (n === -1) return 'Yesterday';
  const d = new Date(iso);
  if (n > 1 && n < 7) return `${d.toLocaleDateString('en-GB', { weekday: 'short' })} ${d.getDate()}`;
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

export const dayAndTime = (iso: string) => `${day(iso)} · ${time(iso)}`;

/** "today", "yesterday", "4 days ago", "3 weeks ago". */
export function ago(iso: string) {
  const n = -daysFromToday(iso);
  if (n <= 0) return 'today';
  if (n === 1) return 'yesterday';
  if (n < 14) return `${n} days ago`;
  return `${Math.floor(n / 7)} weeks ago`;
}

export const longDate = (d: Date) => d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });

export function greeting(now = new Date()) {
  const h = now.getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}
