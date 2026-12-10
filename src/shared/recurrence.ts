/** The same day next month, clamped to the month's last day (31 Jan → 28/29 Feb → 31 Mar). */
export function nextMonthly(from: Date, dayOfMonth: number): Date {
  const y = from.getUTCFullYear();
  const m = from.getUTCMonth() + 1;
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m, Math.min(dayOfMonth, last)));
}
