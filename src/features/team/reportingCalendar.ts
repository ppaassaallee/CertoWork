const DAY = 86400000;
const GUATEMALA_OFFSET = 6 * 3600000;
export const reportingToday = (now = Date.now()) => new Date(now - GUATEMALA_OFFSET).toISOString().slice(0, 10);
export type ReportingWeek = { startMs: number; from: string; to: string; dueAt: number; closesAt: number };

/** Calendar weeks are Monday–Sunday; split at month end so no hours cross a close. */
export function reportingWeeks(month: string): ReportingWeek[] {
  if (!/^20\d{2}-(0[1-9]|1[0-2])$/.test(month)) return [];
  const start = Date.parse(`${month}-01T00:00:00Z`);
  const date = new Date(start);
  const end = Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1);
  const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
  const weeks: ReportingWeek[] = [];
  for (let cursor = start; cursor < end;) {
    const weekday = new Date(cursor).getUTCDay() || 7;
    const until = Math.min(cursor + (8 - weekday) * DAY, end);
    weeks.push({ startMs: cursor, from: iso(cursor), to: iso(until - DAY), dueAt: until + GUATEMALA_OFFSET, closesAt: end + GUATEMALA_OFFSET });
    cursor = until;
  }
  return weeks;
}
export function reportingStatus(week: ReportingWeek, submittedAt: number | undefined, now: number) {
  if (submittedAt !== undefined) return submittedAt < week.dueAt ? "submitted" : "late";
  if (now >= week.closesAt) return "closed";
  if (now >= week.dueAt) return "overdue";
  return now >= week.startMs + GUATEMALA_OFFSET ? "open" : "upcoming";
}
export function weeklyCompliance(weeks: { week: ReportingWeek; submittedAt?: number }[], now: number) {
  const due = weeks.filter(row => now >= row.week.dueAt);
  const submitted = due.filter(row => row.submittedAt !== undefined).length;
  return { due: due.length, submitted, rate: due.length ? Math.round(100 * submitted / due.length) : null };
}

/** Allow a single export to span adjacent month closes. */
export function exportableReportingWeeks(month: string) {
  if (!reportingWeeks(month).length) return [];
  const reference = new Date(month + "-01T00:00:00Z");
  return [-2, -1, 0, 1, 2].flatMap(offset => {
    const date = new Date(Date.UTC(reference.getUTCFullYear(), reference.getUTCMonth() + offset, 1));
    return reportingWeeks(date.toISOString().slice(0, 7));
  });
}
