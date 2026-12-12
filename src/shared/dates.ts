import { TZDate } from "@date-fns/tz";
import { format, getISOWeek, getISOWeekYear, isSameYear } from "date-fns";

/** Calendar dates (expense and settlement dates) are stored as UTC midnight. */
export function dateOnly(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}

export function toDateInput(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Today's calendar date in a timezone, as YYYY-MM-DD. */
export function todayIn(timezone: string): string {
  return format(new TZDate(new Date(), timezone), "yyyy-MM-dd");
}

/** Formats a stored calendar date without shifting it by timezone. */
export function formatDay(date: Date, pattern = "d MMM"): string {
  return format(new TZDate(date, "UTC"), pattern);
}

export function formatMonth(date: Date, now = new Date()): string {
  const d = new TZDate(date, "UTC");
  return format(d, isSameYear(d, now) ? "MMMM" : "MMMM yyyy");
}

/** Formats a timestamp in the user's timezone. */
export function formatTime(date: Date, timezone: string, pattern = "d MMM, h:mm a"): string {
  return format(new TZDate(date, timezone), pattern);
}

export function dayKey(date: Date, timezone: string): string {
  return format(new TZDate(date, timezone), "yyyy-MM-dd");
}

/** The ISO week (Monday to Sunday) a moment falls in, in a timezone, e.g. "2026-W50". */
export function isoWeekKey(date: Date, timezone: string): string {
  const d = new TZDate(date, timezone);
  return `${getISOWeekYear(d)}-W${String(getISOWeek(d)).padStart(2, "0")}`;
}
