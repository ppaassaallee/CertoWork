import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import test from "node:test";
import { createWorkerMcpRepo, retryMcpRead } from "../worker/mcp/remoteRepo.js";

test("safe reads retry a transient upstream response but not a permanent one", async () => {
  let calls = 0;
  const result = await retryMcpRead(async signal => {
    assert.equal(signal.aborted, false);
    if (++calls < 3) throw Object.assign(new Error("not for callers"), { upstreamStatus: 503 });
    return "ok";
  });
  assert.equal(result, "ok");
  assert.equal(calls, 3);
  calls = 0;
  await assert.rejects(retryMcpRead(async () => {
    calls++;
    throw Object.assign(new Error("not for callers"), { upstreamStatus: 403 });
  }), { code: "storage_error", status: 500 });
  assert.equal(calls, 1);
});

test("Worker retries a Firestore query and sends a validated bulk write as one commit", async (t) => {
  const { privateKey } = generateKeyPairSync("rsa", {
    modulusLength: 2048, privateKeyEncoding: { type: "pkcs8", format: "pem" },
  });
  const env = { FIREBASE_SERVICE_ACCOUNT: JSON.stringify({ client_email: "mock@example.invalid", private_key: privateKey }) };
  let queries = 0;
  const queryBodies: Array<{ structuredQuery: { select?: { fields: Array<{ fieldPath: string }> } } }> = [];
  const commits: { writes: Array<Record<string, unknown>> }[] = [];
  t.mock.method(globalThis, "fetch", async (input: string, init: RequestInit) => {
    if (input.includes("oauth2.googleapis.com")) return Response.json({ access_token: "test", expires_in: 3600 });
    if (input.endsWith(":runQuery")) {
      assert.ok(init.signal);
      queryBodies.push(JSON.parse(String(init.body)));
      if (++queries === 1) return Response.json({ error: { message: "private provider error" } }, { status: 503 });
      return Response.json([{ document: {
        name: "projects/mock/databases/(default)/documents/tasks/real-id",
        fields: { id: { stringValue: "ignored-field" }, title: { stringValue: "Work item" } },
      } }]);
    }
    if (input.endsWith(":commit")) {
      commits.push(JSON.parse(String(init.body)));
      return Response.json({ writeResults: [{}, {}] });
    }
    if (input.endsWith(":batchGet")) {
      const { documents } = JSON.parse(String(init.body));
      return Response.json([{ found: { name: documents[0], updateTime: "2026-12-10T00:00:00.123456Z" } }]);
    }
    assert.fail("Unexpected upstream endpoint.");
  });
  const repo = createWorkerMcpRepo(env);
  assert.deepEqual(await repo.listItems("demo"), [{ id: "real-id", title: "Work item" }]);
  assert.equal(queries, 2);
  await repo.listItemsCached("demo", "actor");
  await createWorkerMcpRepo(env).listItemsCached("demo", "actor");
  assert.equal(queries, 3);
  const projected = queryBodies.at(-1)?.structuredQuery.select?.fields.map(field => field.fieldPath) || [];
  assert.ok(projected.includes("parentId"));
  assert.ok(!projected.includes("statusHistory"));
  assert.deepEqual(await repo.getItemsByIds(["real-id"]), [{ id: "real-id" }]);
  await repo.saveBulkItems(
    [{ id: "real-id", status: "done", updatedAt: "2026-12-10T00:00:00.000Z" }],
    [{ id: "audit-id", itemId: "real-id", action: "bulk_update" }],
  );
  assert.equal(commits.length, 1);
  const [task, audit] = commits[0].writes;
  assert.deepEqual(task.currentDocument, { updateTime: "2026-12-10T00:00:00.123456Z" });
  assert.deepEqual(task.updateMask, { fieldPaths: ["status", "updatedAt"] });
  assert.match(JSON.stringify(task.update), /timestampValue/);
  assert.match(JSON.stringify(audit.update), /mcp_audit_events\/audit-id/);
  assert.deepEqual(audit.currentDocument, { exists: false });
});
