import test from "node:test";
import assert from "node:assert/strict";
import { calendarBudget, focusCandidates, focusHierarchy, focusWindows, followUpPatch, makeFocusPlan, parseProgress, readAgenda, scheduleFocus } from "../src/features/start-working/model";
import { rewriteInstructions } from "../worker/index.js";

test("focus excludes waiting, finished, containers and two-minute work, then fits calendar time", () => {
  const rows = [
    { id: "write", title: "Write Vanguard brief", estimateMinutes: 25 },
    { id: "reconcile", title: "Reconcile numbers", estimateMinutes: 20 },
    { id: "epic", workItemType: "epic" },
    { id: "wait", estimateMinutes: 10, gtdActionType: "waiting" },
    { id: "blocked", status: "blocked" },
    { id: "done", status: "completed" },
    { id: "quick", estimateMinutes: 2 },
  ];
  const now = Date.parse("2026-12-12T10:00:00Z");
  const budget = calendarBudget(45, [{ start: "2026-12-12T10:30:00Z", end: "2026-12-12T11:00:00Z" }], now);
  const candidates = focusCandidates(rows, "2026-12-12", "Vanguard");
  assert.equal(budget, 30);
  assert.deepEqual(candidates.map(item => item.id), ["write", "reconcile"]);
  assert.deepEqual(makeFocusPlan(candidates, budget, { steps: [{ id: "unknown" }, { id: "write" }, { id: "reconcile" }] }).map(step => step.id), ["write"]);
  assert.equal(calendarBudget(45, [{ start: "2026-12-12T09:30:00Z", end: "2026-12-12T10:15:00Z" }], now), 0);
});

test("focus ignores arbitrary model fields and keeps private follow-ups private", () => {
  assert.deepEqual(parseProgress({ status: "deleted", followUp: " Follow up ", comment: " Draft ", assigneeId: "x" }), {
    status: "", followUp: "Follow up", comment: "Draft",
  });
  assert.deepEqual(followUpPatch({ id: "item", workItemType: "pbi", visibility: "private", epicId: "epic" }), {
    workItemType: "subtask", parentId: "item", epicId: "epic", featureId: null, sourceItemId: "item",
    visibility: "private", isPrivate: true,
  });
  assert.match(rewriteInstructions("focus_progress", { language: "es" }), /Use Spanish.*Never invent/);
});

test("agenda uses real hierarchy, rejects invented items and schedules around meetings with buffers", () => {
  const work = { id: "pbi", title: "Original task", workItemType: "pbi", projectId: "project", parentId: "feature" };
  const second = { id: "other", title: "Review status" };
  const hierarchy = focusHierarchy([
    { id: "feature", title: "Onboarding", workItemType: "feature", parentId: "epic", projectId: "project" },
    { id: "epic", title: "Portal", workItemType: "epic", projectId: "project" },
  ], [{ id: "project", name: "Vanguard" }]);
  assert.equal(hierarchy(work).project, "Vanguard");
  assert.deepEqual(hierarchy(work).path.map(row => row.kind), ["epic", "feature", "pbi"]);
  assert.equal(hierarchy(second).hasProject, false);
  const now = new Date(2026, 11, 12, 10, 1).getTime();
  const events = [{ start: new Date(2026, 11, 12, 10, 0).toISOString(), end: new Date(2026, 11, 12, 10, 30).toISOString() },
    { start: new Date(2026, 11, 12, 11, 0).toISOString(), end: new Date(2026, 11, 12, 12, 0).toISOString() }];
  const windows = focusWindows(events, true, now, 45);
  const suggestion = readAgenda({ steps: [
    { id: "invented", next: "Ignore", reason: "Invalid" }, { id: "pbi", next: "Decide who owns this", reason: "Unblocks a launch", minutes: 25 },
    { id: "other", next: "Review status", reason: "Orders priorities", minutes: 20 },
  ] });
  const steps = scheduleFocus(suggestion, focusCandidates([work, second], "2026-12-12", ""), windows, 45);
  assert.deepEqual(steps.map(row => row.id), ["pbi", "other"]);
  assert.equal(steps[0].start, Date.parse(events[0].end));
  assert.equal(steps[1].start, Date.parse(events[1].end));
  assert.equal(steps.reduce((total, step) => total + Number(step.minutes), 0), 45);
  assert.match(rewriteInstructions("focus_plan", { language: "en" }), /Do not recommend personally coding/);
});
