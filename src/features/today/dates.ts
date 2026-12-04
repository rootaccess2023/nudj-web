// Date helpers as the app words them (nudj-expo src/utils/dates.ts), on the viewer's clock.

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function parseDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** "9:00 AM". */
export const formatTime = (date: Date) =>
  date.toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true }).toUpperCase();

/** "Tue 17 Nov". */
export const formatShortDay = (date: Date) => `${DAYS[date.getDay()].slice(0, 3)} ${date.getDate()} ${MONTHS[date.getMonth()]}`;

/** "Thu 19". */
export const formatWeekdayDay = (date: Date) => `${DAYS[date.getDay()].slice(0, 3)} ${date.getDate()}`;

/** Calendar days from today (0 today, 1 tomorrow, -1 yesterday). */
export function daysFromToday(date: Date, now: Date): number {
  const startOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  return Math.round((startOf(date) - startOf(now)) / 86_400_000);
}

/** "2026-11-17". */
export const localDayKey = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

/** "today", "tomorrow", "yesterday", "Thursday", or "Tue 1 Dec" further out. */
export function relativeDay(date: Date, now: Date): string {
  const days = daysFromToday(date, now);
  if (days === 0) return 'today';
  if (days === 1) return 'tomorrow';
  if (days === -1) return 'yesterday';
  if (days > 1 && days < 7) return DAYS[date.getDay()];
  return formatShortDay(date);
}

/** A time at local midnight means only the date is known. */
export const isDateOnly = (date: Date) => date.getHours() === 0 && date.getMinutes() === 0 && date.getSeconds() === 0;

export type TimeOfDay = 'morning' | 'afternoon' | 'evening' | 'night';

/** The scenes' clock: morning 5–11, afternoon 11–17, evening 17–20, night. */
export function timeOfDay(now: Date): TimeOfDay {
  const hour = now.getHours();
  if (hour >= 5 && hour < 11) return 'morning';
  if (hour >= 11 && hour < 17) return 'afternoon';
  if (hour >= 17 && hour < 20) return 'evening';
  return 'night';
}

const GREETINGS: Record<TimeOfDay, string> = { morning: 'Good morning', afternoon: 'Good afternoon', evening: 'Good evening', night: 'Hi' };

/** Today's greeting: "Good morning, Maya" (the header adds " · Tue 17 Nov"). */
export function todayGreeting(now: Date, firstName: string | null | undefined): string {
  const name = firstName?.trim();
  const greeting = GREETINGS[timeOfDay(now)];
  return name ? `${greeting}, ${name}` : greeting;
}
