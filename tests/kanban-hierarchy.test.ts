import test from "node:test";
import assert from "node:assert/strict";
import { indexKanbanHierarchy } from "../src/lib/kanbanHierarchy";

test("Kanban uses real ancestry across statuses and leaves standalone PBIs at the root", () => {
  const epic = { id: "epic", status: "backlog" };
  const feature = { id: "feature", parentId: "epic", status: "doing" };
  const pbi = { id: "pbi", featureId: "feature", epicId: "epic", status: "blocked" };
  const subtask = { id: "subtask", parentId: { id: "pbi" }, status: "todo" };
  const standalone = { id: "standalone" };
  const hierarchy = indexKanbanHierarchy([epic, feature, pbi, subtask, standalone]);
  assert.deepEqual(hierarchy.ancestors(subtask), [epic, feature, pbi]);
  assert.deepEqual(hierarchy.children(epic), [feature]);
  assert.deepEqual(hierarchy.children(pbi), [subtask]);
  assert.deepEqual(hierarchy.ancestors(standalone), []);
});

test("missing, removed, and cross-workspace parents never produce invented links", () => {
  const epic = { id: "epic", workspaceId: "w" };
  const missing = { id: "missing", parentId: "unreadable", epicId: "epic", workspaceId: "w" };
  const removed = { id: "removed", parentId: "epic", status: "deleted", workspaceId: "w" };
  const external = { id: "external", parentId: "epic", workspaceId: "other" };
  const hierarchy = indexKanbanHierarchy([epic, missing, removed, external], "w");
  assert.deepEqual(hierarchy.children(epic), []);
  assert.deepEqual(hierarchy.ancestors(missing), []);
  assert.deepEqual(hierarchy.ancestors(external), []);
});

test("cyclic legacy data does not loop or show the card as its own ancestor", () => {
  const a = { id: "a", parentId: "b" };
  const b = { id: "b", parentId: "a" };
  assert.deepEqual(indexKanbanHierarchy([a, b]).ancestors(a), []);
});
