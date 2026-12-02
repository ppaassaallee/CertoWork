import assert from "node:assert/strict";
import { test } from "node:test";
import { reportingStatus, reportingToday, reportingWeeks, weeklyCompliance } from "../src/features/team/reportingCalendar";
import { weeklyPrintHtml } from "../src/features/team/weeklyExport";

test("weeks use Mondays and split at month boundaries, including leap days and year rollover", () => {
  const weeks = reportingWeeks("2026-12");
  assert.deepEqual(weeks.map(week => [week.from, week.to]), [
    ["2026-12-01", "2026-12-06"], ["2026-12-07", "2026-12-13"], ["2026-12-14", "2026-12-20"],
    ["2026-12-21", "2026-12-27"], ["2026-12-28", "2026-12-31"],
  ]);
  assert.equal(reportingWeeks("2024-02").at(-1)?.to, "2024-02-29");
  assert.equal(weeks[0].closesAt, Date.parse("2027-01-01T06:00:00Z"));
  assert.equal(reportingToday(weeks[0].closesAt - 1), "2026-12-31");
  assert.equal(reportingToday(weeks[0].closesAt), "2027-01-01");
  assert.deepEqual(reportingWeeks("2026-00"), []);
});

test("transitions and compliance use due weeks, with late submissions still counted", () => {
  const weeks = reportingWeeks("2026-12");
  const [first, second, third] = weeks;
  assert.equal(reportingStatus(first, undefined, first.startMs), "upcoming");
  assert.equal(reportingStatus(first, undefined, first.dueAt - 1), "open");
  assert.equal(reportingStatus(first, undefined, first.dueAt), "overdue");
  assert.equal(reportingStatus(first, first.dueAt - 1, first.closesAt), "submitted");
  assert.equal(reportingStatus(first, first.dueAt, first.closesAt), "late");
  assert.equal(reportingStatus(first, undefined, first.closesAt), "closed");
  assert.deepEqual(weeklyCompliance([{ week: first }], first.dueAt - 1), { due: 0, submitted: 0, rate: null });
  assert.deepEqual(weeklyCompliance([
    { week: first, submittedAt: first.dueAt + 1 }, { week: second }, { week: third },
  ], second.dueAt), { due: 2, submitted: 1, rate: 50 });
});

test("print report escapes user-authored content and repeats table headers", () => {
  const html = weeklyPrintHtml("<Unsafe>", "Certo & Team", "es", [
    { title: "Detalle", columns: ["Trabajo"], rows: [["<img src=x onerror=alert(1)>", 90]] },
  ]);
  assert.match(html, /&lt;Unsafe&gt;/);
  assert.match(html, /Certo &amp; Team/);
  assert.doesNotMatch(html, /<img/);
  assert.match(html, /<thead><tr><th>Trabajo<\/th>/);
});
