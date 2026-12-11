// Opt-in Miniflare/workerd test. No deployed services or real credentials.
import assert from "node:assert/strict";
import { createHash, generateKeyPairSync } from "node:crypto";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const modulePath = process.env.CERTO_MINIFLARE_MODULE;
const { Miniflare } = await import(modulePath || "miniflare");
const root = fileURLToPath(new URL("..", import.meta.url));
const { outputFiles } = await build({
  stdin: { resolveDir: root, sourcefile: "mcp-budget-harness.js", contents: `
    import { AsyncLocalStorage } from "node:async_hooks";
    import { handleWorkerMcp } from "./worker/mcp/remoteHttp.js";
    const context = new AsyncLocalStorage();
    const nativeFetch = globalThis.fetch;
    globalThis.fetch = (url, options) => {
      const scope = context.getStore();
      if (scope.count >= 50) throw new Error("Too many subrequests by single Worker invocation");
      scope.count++;
      const headers = new Headers(options?.headers);
      headers.set("x-budget-test-run", scope.id);
      return nativeFetch(url, { ...options, headers }).catch(error => {
        console.error("Budget fixture fetch failed:", String(error));
        throw error;
      });
    };
    export default {
      async fetch(request, env) {
        const url = new URL(request.url);
        const scope = { count: 0, id: request.headers.get("x-budget-test-run") };
        return context.run(scope, async () => {
          if (url.pathname === "/probe-cap") {
            try {
              for (let i = 0; i < 51; i++) await fetch("https://firestore.googleapis.com/probe");
              return new Response("cap not enforced");
            } catch (error) {
              return Response.json({ count: scope.count, error: error.message }, { status: 503 });
            }
          }
          const work = [];
          const response = await handleWorkerMcp(request, env, url, { waitUntil: promise => work.push(promise) });
          await Promise.all(work); // include deferred audit traffic in the invocation count
          const result = new Response(response.body, response);
          result.headers.set("x-test-subrequests", String(scope.count));
          return result;
        });
      }
    };
  ` },
  bundle: true, write: false, format: "esm", platform: "neutral", external: ["node:async_hooks"],
});
const { privateKey } = generateKeyPairSync("rsa", {
  modulusLength: 2048, privateKeyEncoding: { type: "pkcs8", format: "pem" },
});
const token = "synthetic-worker-budget-test-token";
const tokenHash = createHash("sha256").update(token).digest("hex");
const workspace = "fixture-workspace";
const version = "2026-12-10T12:00:00.123456Z";
const base = "projects/demo-certo-budget/databases/(default)/documents";
const actual = new Map();
const traces = new Map();
const transientReadAttempts = new Map();
const fields = object => Object.fromEntries(Object.entries(object).map(([key, value]) => [
  key, typeof value === "number" ? { integerValue: String(value) } : { stringValue: value },
]));
const seed = (path, data) => actual.set(`${base}/${path}`, fields(data));
const taskIds = Array.from({ length: 200 }, (_, i) => `seed-${i}`);
for (const id of taskIds) seed(`tasks/${id}`, { title: id, workspaceId: workspace, workItemType: "pbi", status: "todo" });
seed("tasks/foreign", { workspaceId: "foreign", title: "Not visible", workItemType: "pbi", status: "todo" });
seed("tasks/parent", { workspaceId: workspace, title: "Parent", workItemType: "pbi", status: "todo" });
seed("mcp_api_tokens/test-token", { name: "Fixture", userId: "member", permission: "read-write", tokenHash });
actual.get(`${base}/mcp_api_tokens/test-token`).workspaceIds = { arrayValue: { values: [{ stringValue: workspace }] } };
seed(`workspaces/${workspace}`, { name: "Fixture", ownerId: "someone-else" });
seed(`workspace_members/${workspace}_member`, { status: "active", workspaceId: workspace, userId: "member" });
const doc = name => ({ name, fields: actual.get(name), updateTime: version });
const mf = new Miniflare({
  modules: [{ type: "ESModule", path: "worker.mjs", contents: outputFiles[0].text }],
  compatibilityDate: "2025-06-20", compatibilityFlags: ["nodejs_compat"],
  bindings: {
    FIREBASE_SERVICE_ACCOUNT: JSON.stringify({ client_email: "worker@example.invalid", private_key: privateKey }),
    FIREBASE_PROJECT_ID: "demo-certo-budget", FIRESTORE_DATABASE_ID: "(default)",
  },
  outboundService: async request => {
    const run = request.headers.get("x-budget-test-run");
    const url = new URL(request.url);
    if (!traces.has(run)) traces.set(run, []);
    const trace = traces.get(run);
    assert.ok(["oauth2.googleapis.com", "firestore.googleapis.com"].includes(url.hostname));
    if (url.hostname === "oauth2.googleapis.com") {
      trace.push("oauth");
      return Response.json({ access_token: "synthetic", expires_in: 3600 });
    }
    if (url.pathname === "/probe") { trace.push("probe"); return Response.json({}); }
    const path = decodeURIComponent(url.pathname.replace(/^\/v1\//, ""));
    const isRead = request.method === "GET" || path.endsWith(":runQuery") || path.endsWith(":batchGet");
    if (run === "transient200" && isRead) {
      // Firestore may retry each of the eight logical reads twice before succeeding.
      const key = path.endsWith(":runQuery") ? path + await request.clone().text() : path;
      const attempt = (transientReadAttempts.get(key) || 0) + 1;
      transientReadAttempts.set(key, attempt);
      if (attempt <= 2) {
        trace.push("transient_read");
        return Response.json({ error: { status: "UNAVAILABLE" } }, { status: 503 });
      }
    }
    if (request.method === "GET") {
      trace.push("get:" + path.split("/").at(-2));
      return actual.has(path) ? Response.json(doc(path)) : Response.json({}, { status: 404 });
    }
    const body = await request.json();
    if (path.endsWith(":batchGet")) {
      trace.push("batchGet:" + body.documents.length);
      return Response.json([...body.documents].reverse().map(name => actual.has(name) ? { found: doc(name) } : { missing: name }));
    }
    if (path.endsWith(":commit")) {
      trace.push("commit:" + body.writes.length);
      for (const write of body.writes) {
        const before = actual.get(write.update.name);
        const valid = write.currentDocument?.updateTime ? before && run !== "conflict" && write.currentDocument.updateTime === version
          : write.currentDocument?.exists === false ? !before : Boolean(before);
        if (!valid) return Response.json({ error: { status: "FAILED_PRECONDITION" } }, { status: 400 });
      }
      for (const write of body.writes) actual.set(write.update.name, { ...actual.get(write.update.name), ...write.update.fields });
      return Response.json({});
    }
    if (path.endsWith(":runQuery")) {
      const query = body.structuredQuery;
      const collection = query.from[0].collectionId;
      trace.push("query:" + collection);
      const filter = query.where.fieldFilter;
      const names = [...actual.keys()].filter(name => name.startsWith(`${base}/${collection}/`)
        && actual.get(name)?.[filter.field.fieldPath]?.stringValue === filter.value.stringValue);
      // Simulate real targets not present in the old workspace-wide fetch.
      const visible = collection !== "tasks" ? names : names.filter(name => !name.includes("/seed-"));
      return Response.json(visible.slice(0, query.limit).map(name => ({ document: doc(name) })));
    }
    assert.equal(request.method, "PATCH");
    trace.push("patch:" + path.split("/").at(-2));
    actual.set(path, { ...actual.get(path), ...body.fields });
    return Response.json(doc(path));
  },
});
async function call(run, name, args) {
  const response = await mf.dispatchFetch("http://localhost/mcp", {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json", "x-budget-test-run": run },
    body: JSON.stringify({ jsonrpc: "2.0", method: "tools/call", id: run, params: { name, arguments: { workspace_id: workspace, ...args } } }),
  });
  const body = await response.json();
  const count = Number(response.headers.get("x-test-subrequests"));
  assert.equal(count, traces.get(run)?.length || 0, run);
  assert.ok(count <= 50, run);
  return { body: body.result?.structuredContent, failed: !response.ok || body.result?.isError, count };
}
try {
  const bulk = await call("bulk200", "bulk_update", { items: taskIds.map(id => ({ id, status: "done" })) });
  assert.equal(bulk.failed, false);
  assert.equal(bulk.body.applied, true);
  assert.equal(bulk.body.results.length, 200);
  assert.equal(taskIds.filter(id => actual.get(`${base}/tasks/${id}`).status.stringValue === "done").length, 200);
  assert.equal(traces.get("bulk200").filter(step => step === "batchGet:200").length, 1);
  assert.equal(traces.get("bulk200").filter(step => step === "commit:400").length, 1);
  assert.ok(!traces.get("bulk200").some(step => /:tasks$/.test(step)), "No task scan, individual reads, or individual writes");
  const transient = await call("transient200", "bulk_update", { items: taskIds.map(id => ({ id, status: "done" })) });
  assert.equal(transient.body.applied, true);
  assert.equal(transient.count, 26);
  assert.equal(traces.get("transient200").filter(step => step.startsWith("commit")).length, 1);
  const invalid = await call("invalid", "bulk_update", { items: [{ id: taskIds[0], status: "todo" }, { id: "foreign", status: "todo" }, { id: "missing" }] });
  assert.equal(invalid.body.applied, false);
  assert.equal(invalid.body.results[1].code, "not_found");
  assert.equal(invalid.body.results[2].code, "not_found");
  assert.ok(!traces.get("invalid").some(step => step.startsWith("commit")));
  const conflict = await call("conflict", "bulk_update", { items: taskIds.slice(0, 2).map(id => ({ id, status: "todo" })) });
  assert.equal(conflict.body.code, "bulk_conflict");
  for (const id of taskIds.slice(0, 2)) assert.equal(actual.get(`${base}/tasks/${id}`).status.stringValue, "done");
  const tooMany = await call("over200", "bulk_update", { items: [...taskIds, "parent"].map(id => ({ id, status: "todo" })) });
  assert.equal(tooMany.body.code, "bulk_too_large");
  assert.ok(!traces.get("over200").some(step => step.startsWith("batchGet") || step.startsWith("commit")));
  const calls = await Promise.all(Array.from({ length: 50 }, (_, i) => call(`create-${i}`, "create_item", {
    type: "pbi", title: `load-${i}`, external_id: `load-${i}`,
  })));
  const read = await call("list", "list_items", { texto: "load-", limit: 100 });
  const sub = await call("subtask", "add_subtask", { parent_id: "parent", title: "Child", external_id: "fixture-child" });
  const ids = read.body.items.map(item => item.external_id);
  const failures = calls.filter(result => result.failed || !result.body?.created).length;
  const duplicates = ids.length - new Set(ids).size;
  assert.equal(failures, 0);
  assert.equal(duplicates, 0);
  assert.equal(ids.length, 50);
  assert.equal(sub.body.parent_id, "parent");
  const cap = await mf.dispatchFetch("http://localhost/probe-cap", { headers: { "x-budget-test-run": "cap" } });
  assert.equal(cap.status, 503);
  assert.equal((await cap.json()).count, 50);
  console.log(JSON.stringify({
    bulk: { rows: 200, subrequests: bulk.count, failures: 0, batchGets: 1, commits: 1 },
    bulkWithReadRetries: { rows: 200, subrequests: transient.count, failures: 0 },
    create: { calls: 50, minSubrequests: Math.min(...calls.map(result => result.count)), maxSubrequests: Math.max(...calls.map(result => result.count)), failures, duplicates },
    add_subtask: { subrequests: sub.count }, list_items: { subrequests: read.count, readBack: ids.length },
    enforcedCap: 50,
  }));
} finally {
  await mf.dispose();
}
