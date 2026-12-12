import test from "node:test";
import assert from "node:assert/strict";
import { calendarBudget, focusCandidates, followUpPatch, makeFocusPlan, parseProgress } from "../src/features/start-working/model";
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
