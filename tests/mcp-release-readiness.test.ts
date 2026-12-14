import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pendingMcpResources } from "../functions/scripts/check-mcp-firestore-ready.mjs";

test("the MCP release requires ready indexes and active TTL, not just submitted changes", () => {
  const config = JSON.parse(readFileSync(new URL("../firestore.indexes.json", import.meta.url), "utf8"));
  const fields = new Set(["parentId", "tagIds", "categoryIds", "tags", "labels"]);
  const indexes = config.indexes.filter(index => index.collectionGroup === "tasks" &&
    index.fields[0]?.fieldPath === "workspaceId" && fields.has(index.fields[1]?.fieldPath) && index.fields.length === 2)
    .map(index => ({ ...index, state: "READY", fields: [...index.fields, { fieldPath: "__name__", order: "ASCENDING" }] }));
  assert.deepEqual(pendingMcpResources(config, indexes, "ACTIVE"), []);
  assert.deepEqual(pendingMcpResources(config, indexes.slice(1), "CREATING"), [
    "tasks.workspaceId + parentId", "mcp_idempotency.expiresAt TTL",
  ]);
  assert.throws(() => pendingMcpResources(config, indexes, "NEEDS_REPAIR"), /NEEDS_REPAIR/);
});
