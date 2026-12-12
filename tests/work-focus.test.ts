import assert from "node:assert/strict";
import test from "node:test";
import { lensToPath, resolveDelivereeLens, runHistoryTab, workFocusHistoryPath } from "../src/lib/delivereeRoutes";
import { mobileCoreTab } from "../src/lib/mobileCore";
import { focusBreadcrumb, focusItems, isFocusDone, kindOf, nextFocusIds, readFocusIds } from "../src/features/work-focus/model";

test("Enfoque lives in My Work and keeps trusted legacy history tabs", () => {
  const route = resolveDelivereeLens("/my-work/focus");
  assert.deepEqual(route, { kind: "my-work", section: "focus" });
  assert.equal(lensToPath(route), "/my-work/focus");
  assert.equal(mobileCoreTab("/my-work/focus"), "my-work");
  assert.equal(workFocusHistoryPath("queue"), "/my-work/focus?history=queue");
  assert.equal(runHistoryTab("?history=close"), "close");
  assert.equal(runHistoryTab("?history=https://example.invalid"), null);
});

test("Enfoque includes all authorized workspace item types without leaking other worlds", () => {
  const epic = { id: "epic", title: "Epic", workspaceId: "one", projectId: "project", workItemType: "epic" };
  const feature = { id: "feature", title: "Feature", workspaceId: "one", parentId: "epic", workItemType: "feature" };
  const pbi = { id: "pbi", title: "PBI", workspaceId: "one", parentId: "feature", workItemType: "pbi" };
  const child = { id: "child", title: "Subtask", workspaceId: "one", parentId: "pbi", workItemType: "subtask", status: "done" };
  const rows = focusItems([epic, feature, pbi, child,
    { id: "other", workspaceId: "two" },
    { id: "private-run", workspaceId: "one", runWorld: "Boldr AI" },
    { id: "removed", workspaceId: "one", status: "deleted" },
  ], "one");
  assert.deepEqual(rows.map(kindOf), ["epic", "feature", "pbi", "subtask"]);
  assert.deepEqual(focusBreadcrumb(child, new Map(rows.map(row => [row.id, row])), new Map([["project", "Delivery"]])), ["Delivery", "Epic", "Feature", "PBI"]);
  assert.equal(isFocusDone(child), true);
  assert.equal(isFocusDone(pbi), false);
});

test("three private daily priorities are unique, removable and do not carry over", () => {
  const ids = ["epic", "feature", "pbi"];
  assert.equal(nextFocusIds(ids, "child", true), null);
  assert.equal(nextFocusIds(ids, "epic", true), ids);
  assert.deepEqual(nextFocusIds(ids, "feature", false), ["epic", "pbi"]);
  assert.deepEqual(readFocusIds({ ids: ["epic", "epic", 4, "pbi", null, "feature", "more"], date: "2026-12-12" }, "2026-12-12"), ["epic", "pbi", "feature"]);
  assert.deepEqual(readFocusIds({ ids, date: "2026-12-12" }, "2026-12-13"), []);
});
