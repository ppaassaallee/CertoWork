import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createMemoryMcpRepo, executeTool, handleMcpHttp, issueToken } from "../worker/mcp/remoteCore.js";
import { cachedWorkSnapshot } from "../worker/mcp/remoteRepo.js";
import { createRequire } from "node:module";
const { removeDeletedTag } = createRequire(import.meta.url)("../functions/src/tasks/tagDeletionCleanup.ts") as typeof import("../functions/src/tasks/tagDeletionCleanup");

const now = Date.parse("2026-12-12T12:00:00Z");
function fixture() {
  const repo = createMemoryMcpRepo();
  repo.state.workspaces.push({ id: "w", name: "One", ownerId: "owner" }, { id: "other", name: "Other", ownerId: "owner" });
  repo.state.members.push({ id: "w_person", workspaceId: "w", userId: "person", status: "active", displayName: "Pat", email: "pat@example.com" });
  repo.state.projects.push({ id: "project", workspaceId: "w", name: "Client launch", status: "active", ownerId: "owner", teamMemberIds: ["w_person"], visibleToUserIds: ["person"] });
  repo.state.categories.push({ id: "known-tag", workspaceId: "w", group: "tag", name: "Launch" });
  const token = { id: "test-token", name: "QA", userId: "owner", workspaceIds: ["w"], permission: "read-write", canDelete: true, admin: true, assign: true };
  const run = (name: string, args: Record<string, unknown> = {}) => executeTool(repo, token, name, { workspace_id: "w", ...args }, now);
  return { repo, token, run };
}
const item = (id: string, fields = {}) => ({ id, title: id, status: "backlog", workspaceId: "w", workItemType: "pbi", ...fields });

test("list pagination grows to 250; cached reads coalesce and expire without crossing cache keys", async () => {
  const { repo, run } = fixture();
  repo.state.items.push(...Array.from({ length: 1100 }, (_, i) => item(`row-${i}`)));
  let cursor: string | null = null;
  const seen = new Set();
  do {
    const page = await run("list_items", { limit: 500, cursor, fields: ["id"] });
    assert.ok(page.items.length <= 250);
    page.items.forEach((row: { id: string }) => { assert.ok(!seen.has(row.id)); seen.add(row.id); });
    cursor = page.next_cursor;
  } while (cursor);
  assert.equal(seen.size, 1100);
  let loads = 0;
  const cache = new Map();
  const load = async () => ++loads;
  assert.deepEqual(await Promise.all([cachedWorkSnapshot(cache, "w/user", load, 0), cachedWorkSnapshot(cache, "w/user", load, 100)]), [1, 1]);
  assert.equal(await cachedWorkSnapshot(cache, "other/user", load, 100), 2);
  assert.equal(await cachedWorkSnapshot(cache, "w/user", load, 6000), 3);
});

test("partial batches clearly report rejected and applied rows; both APIs clear project IDs", async () => {
  const { repo, run } = fixture();
  repo.state.items.push(item("a", { projectId: "project" }), item("b", { projectId: "project" }));
  const args = { items: [{ item_id: "a", project_id: null }, { item_id: "b", tags: ["gone"] }] };
  const atomic = await run("bulk_update", args);
  assert.equal(atomic.applied, false);
  assert.equal(atomic.succeeded_count, 0);
  assert.equal(repo.state.items[0].projectId, "project");
  const partial = await run("bulk_update", { continue_on_error: true, items: [...args.items, { title: "Missing ID" }] });
  assert.deepEqual([partial.applied, partial.partial, partial.succeeded_count, partial.failed_count], [false, true, 1, 2]);
  assert.equal(partial.results[1].code, "unknown_tag");
  assert.equal(partial.results[2].code, "item_required");
  assert.equal(repo.state.items[0].projectId, null);
  for (const value of [null, ""]) {
    await run("update_item", { item_id: "b", project_id: "project" });
    await run("update_item", { item_id: "b", project_id: value });
    assert.equal(repo.state.items[1].projectId, null);
  }
});

test("tag migration previews known dangling IDs and preserves valid tags and the other workspace", async () => {
  const { repo, run } = fixture();
  repo.state.items.push(item("a", { tags: ["gone-id", "Launch"], tagIds: ["gone-id"], categoryIds: ["known-tag"] }),
    item("other", { workspaceId: "other", tagIds: ["gone-id"] }));
  const result = await run("list_items");
  assert.deepEqual(result.items[0].tags, [{ id: "known-tag", name: "Launch" }]);
  assert.equal((await run("cleanup_tag_references")).applied, false);
  assert.ok(repo.state.items[0].tagIds.includes("gone-id"));
  await run("cleanup_tag_references", { dry_run: false });
  assert.deepEqual(repo.state.items[0].tags, ["Launch"]);
  assert.deepEqual(repo.state.items[1].tagIds, ["gone-id"]);
  const trigger = readFileSync("functions/src/tasks/onTagDeleted.ts", "utf8");
  assert.match(trigger, /FieldValue\.arrayRemove\(id\)/);
  assert.match(trigger, /onDocumentDeleted\(/);
});

test("the deletion trigger's cleanup reads only its workspace and retries safely", async () => {
  const selected = [];
  const patches = [];
  let updateError = true;
  const fakeDb = {
    bulkWriter() {
      return {
        async flush() {},
        async close() {},
        async update(ref: string, patch: object) {
          if (updateError) throw Object.assign(new Error("unavailable"), { code: 14 });
          patches.push([ref, patch]);
        },
      };
    },
    collection(name: string) {
      assert.equal(name, "tasks");
      return { where(field: string, op: string, workspace: string) {
        assert.deepEqual([field, op, workspace], ["workspaceId", "==", "w"]);
        return { where(field: string, op: string, id: string) {
          assert.deepEqual([op, id], ["array-contains", "gone"]);
          selected.push(field);
          return { async *stream() { if (field === "tagIds") yield { ref: "task-a" }; } };
        } };
      } };
    },
  };
  const remove = () => removeDeletedTag(fakeDb as unknown as Parameters<typeof removeDeletedTag>[0], "w", "gone", id => ({ remove: id }));
  await assert.rejects(remove(), /retry the event/);
  updateError = false;
  selected.length = 0;
  await remove();
  assert.deepEqual(selected, ["tagIds", "categoryIds", "tags", "labels"]);
  assert.deepEqual(patches, [["task-a", { tagIds: { remove: "gone" } }]]);
});

test("delete preview reports children and bulk delete includes selected child instead of requiring cascade", async () => {
  const { repo, run } = fixture();
  repo.state.items.push(item("parent"), item("child", { parentId: "parent", workItemType: "subtask" }));
  const preview = await run("delete_item", { item_id: "parent", dry_run: true });
  assert.deepEqual(preview.blocking_children, [{ id: "child", title: "child", status: "backlog" }]);
  assert.equal((await run("bulk_delete", { item_ids: ["parent"], dry_run: true })).can_delete, false);
  assert.deepEqual(repo.state.items.map(row => row.status), ["backlog", "backlog"]);
  const listing = await run("list_items");
  assert.equal(listing.items.find(row => row.id === "parent").open_children_count, 1);
  assert.deepEqual((await run("bulk_delete", { item_ids: ["parent", "child"] })).removed, ["parent", "child"]);
});

test("project lifecycle refuses open work and reports explicit shared membership and counts", async () => {
  const { repo, run } = fixture();
  repo.state.items.push(item("a", { projectId: "project" }), item("b", { projectId: "project", status: "done" }));
  const [project] = (await run("list_projects")).projects;
  assert.deepEqual([project.is_shared, project.member_count, project.open_item_count, project.closed_item_count], [true, 2, 1, 1]);
  assert.deepEqual(project.members.map(row => row.id), ["owner", "person"]);
  await assert.rejects(run("delete_project", { project_id: "project" }), { code: "open_project_items" });
  assert.equal((await run("archive_project", { project_id: "project", dry_run: true })).can_apply, false);
  await run("update_item", { item_id: "a", status: "done" });
  assert.equal((await run("archive_project", { project_id: "project" })).applied, true);
  assert.deepEqual((await run("list_projects")).projects, []);
  const [archived] = (await run("list_projects", { include_archived: true })).projects;
  assert.deepEqual([archived.status, archived.member_count, archived.open_item_count, archived.closed_item_count], ["archived", 2, 0, 2]);
  assert.equal((await run("delete_project", { project_id: "project" })).applied, true);
  assert.deepEqual((await run("list_projects", { include_archived: true })).projects, []);
  const [deleted] = (await run("list_projects", { include_deleted: true })).projects;
  assert.deepEqual([deleted.status, deleted.is_shared, deleted.closed_item_count], ["deleted", true, 2]);
  await assert.rejects(run("archive_project", { project_id: "project" }), { code: "deleted" });
  assert.deepEqual(repo.state.items.map(row => row.status), ["done", "done"]);
});

test("bulk parent change verifies hierarchy, child deadlines roll up and orphan policy is opt-in", async () => {
  const { repo, run } = fixture();
  repo.state.items.push(item("epic", { workItemType: "epic" }), item("feature", { workItemType: "feature", parentId: "epic" }),
    item("pbi", { dueDate: "2026-12-21" }), item("sub", { workItemType: "subtask", parentId: "pbi" }),
    item("done", { status: "done", parentId: "feature", dueDate: "2099-01-01" }));
  assert.equal((await run("set_hierarchy_policy", { orphan_policy: "warn" })).orphan_policy, "warn");
  assert.ok((await run("create_item", { type: "pbi", title: "Warn for standalone" })).warnings.length);
  await run("set_hierarchy_policy", { orphan_policy: "block" });
  await assert.rejects(run("create_item", { type: "pbi", title: "Standalone" }), { code: "feature_required" });
  const warning = await run("bulk_set_parent", { dry_run: true, items: [{ item_id: "pbi", parent_id: "feature" }] });
  assert.equal(warning.affected_count, 2);
  assert.equal(repo.state.items[2].parentId, undefined);
  await run("bulk_set_parent", { items: [{ item_id: "pbi", parent_id: "feature" }] });
  assert.equal(repo.state.items[3].featureId, "feature");
  const results = (await run("list_items")).items;
  const feature = results.find(row => row.id === "feature");
  assert.match(feature.rollup_due_date, /^2026-12-21/);
  assert.deepEqual(feature.progress, { done: 1, total: 2, blocked: 0 });
  assert.match((await run("get_item", { item_id: "feature" })).item.due_date, /^2026-12-21/);
  await assert.rejects(run("bulk_set_parent", { items: [{ item_id: "feature", parent_id: "pbi" }] }), { code: "invalid_parent" });
});

test("HTTP tool discovery advertises reliable writes and replay never duplicates an item", async () => {
  const { repo } = fixture();
  const issued = await issueToken(repo, { uid: "owner" }, { name: "Client", workspaceIds: ["w"], permission: "read-write" }, now);
  const rpc = async (method: string, params: object) => {
    const response = await handleMcpHttp({ repo, method: "POST", authorization: `Bearer ${issued.token}`, accept: "application/json",
      body: { jsonrpc: "2.0", id: 1, method, params }, now });
    return JSON.parse(response.body).result;
  };
  const definitions = (await rpc("tools/list", {})).tools;
  for (const name of ["bulk_update", "bulk_delete", "bulk_set_parent", "archive_project", "delete_project"]) {
    assert.ok(definitions.find(tool => tool.name === name).inputSchema.properties.idempotency_key);
  }
  const scopes = (await rpc("tools/call", { name: "list_workspaces", arguments: {} })).structuredContent;
  assert.deepEqual(scopes.authorized_workspace_ids, ["w"]);
  assert.equal(scopes.token_scope, "certo_work");
  const call = (title: string) => rpc("tools/call", { name: "create_item", arguments: { workspace_id: "w", idempotency_key: "source:example:1", type: "pbi", title } });
  const first = await call("Work item");
  assert.deepEqual((await call("Work item")).structuredContent, first.structuredContent);
  assert.equal((await call("Changed title")).structuredContent.code, "idempotency_conflict");
  assert.equal(repo.state.items.length, 1);
});

test("Run returns hierarchy IDs without widening delegation; Work accepts assignment aliases and normalizes priority", async () => {
  const { repo, run, token } = fixture();
  repo.state.items.push(item("a"));
  for (const assignee of ["w_person", "person", "pat@example.com"]) {
    await run("update_item", { item_id: "a", assignee, priority: "P1" });
    assert.equal(repo.state.items[0].assigneeId, "person");
    assert.equal(repo.state.items[0].priority, "1");
  }
  const delegated = { ...token, runDelegation: { version: 1, ownerUid: token.userId, workspaceWorlds: { w: "Pure AI" } } };
  repo.state.items.push(item("run", { projectId: "project", parentId: "parent", priority: "P1", userId: "owner", runWorld: "Pure AI", runDecision: "follow_up" }));
  const result = await executeTool(repo, delegated, "list_queue", { workspace_id: "w", queue: "follow_up" }, now);
  assert.deepEqual([result.items[0].project_id, result.items[0].parent_id, result.items[0].priority_code], ["project", "parent", "P1"]);
  assert.equal((await executeTool(repo, delegated, "list_workspaces", {}, now)).token_scope, "certo_run");
  await assert.rejects(executeTool(repo, delegated, "update_item", { workspace_id: "w", item_id: "a", status: "done" }, now), { code: "forbidden" });
});

test("older work surfaces no longer hard-delete shared tasks", () => {
  for (const name of ["TasksList", "TaskDetails", "BoldiFloatingWidget"]) {
    const source = readFileSync(`src/components/${name}.tsx`, "utf8");
    assert.doesNotMatch(source, /deleteDoc\(doc\(db, "tasks"/);
    assert.match(source, /prepareItemWrite\(softDeletePatch/);
  }
});
