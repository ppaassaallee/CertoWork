import assert from "node:assert/strict";
import test from "node:test";
import planner from "../functions/src/projectLifecyclePlan";
const { canManageProjectLifecycle, isOpenProjectLifecycleItem, planProjectLifecycle } = planner;

const items = [
  { id: "epic", status: "completed" },
  { id: "feature", status: "archived", epicId: "epic" },
  { id: "pbi", status: "todo", featureId: "feature" },
  { id: "subtask", status: "done", parentId: "pbi" },
  { id: "unrelated", status: "done" },
  { id: "deleted", status: "todo", deletedAt: "2026-12-12" },
];

test("archive-and-keep never edits linked tasks", () => {
  assert.deepEqual(planProjectLifecycle(items, "archive", "keep_open"), []);
  assert.deepEqual(planProjectLifecycle(items, "archive", "archive_items"), [
    { id: "pbi", patch: { previousStatus: "todo", status: "archived" } },
  ]);
  assert.equal(isOpenProjectLifecycleItem({ id: "task", status: " ToDo ", archived: true }), false);
});

test("moving work retains completed ancestors/children, and doesn't move unrelated history", () => {
  const result = planProjectLifecycle(items, "archive", "move_items", "new");
  assert.deepEqual(result, ["epic", "feature", "pbi", "subtask"].map((id) => ({ id, patch: { projectId: "new" } })));
  assert.equal(items[2].status, "todo");
  assert.equal(items[2].featureId, "feature");
});

test("deletion always removes the old pointer without deleting or silently completing items", () => {
  assert.deepEqual(planProjectLifecycle(items, "delete", "keep_open"), items.map(({ id }) => ({ id, patch: { projectId: null } })));
  const archived = planProjectLifecycle(items, "delete", "archive_items");
  assert.deepEqual(archived.find(({ id }) => id === "pbi")?.patch, {
    projectId: null, status: "archived", previousStatus: "todo",
  });
  const moved = planProjectLifecycle(items, "delete", "move_items", "new");
  assert.deepEqual(moved.map(({ patch }) => patch.projectId), ["new", "new", "new", "new", null, null]);
});

test("only the workspace owner or the exact active manager can manage lifecycle", () => {
  const member = { userId: "u", workspaceId: "w", status: "active", role: "member" };
  assert.equal(canManageProjectLifecycle("w", "u", "u", {}), true);
  assert.equal(canManageProjectLifecycle("w", "u", "owner", { projectManagerId: "w_u" }, member), true);
  assert.equal(canManageProjectLifecycle("w", "u", "owner", { projectManagerId: "foreign_u" }, member), false);
  assert.equal(canManageProjectLifecycle("w", "u", "owner", { projectManagerId: "u" }, { ...member, workspaceId: "foreign" }), false);
  assert.equal(canManageProjectLifecycle("w", "u", "owner", { projectManagerId: "u" }, { ...member, status: "invited" }), false);
  assert.equal(canManageProjectLifecycle("w", "u", "owner", { projectManagerId: "u" }, { ...member, role: "viewer" }), false);
});
