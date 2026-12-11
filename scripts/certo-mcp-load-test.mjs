// Opt-in write test. Use only with a disposable workspace and a scoped token.
import { randomUUID } from "node:crypto";

const {
  CERTO_MCP_URL, CERTO_MCP_TOKEN, CERTO_MCP_TEST_WORKSPACE, CERTO_MCP_CONFIRM_TEST_WORKSPACE,
} = process.env;
if (!CERTO_MCP_URL || !CERTO_MCP_TOKEN || !CERTO_MCP_TEST_WORKSPACE
    || CERTO_MCP_CONFIRM_TEST_WORKSPACE !== CERTO_MCP_TEST_WORKSPACE) {
  console.error("Set CERTO_MCP_URL, CERTO_MCP_TOKEN, CERTO_MCP_TEST_WORKSPACE, and repeat the disposable ID in CERTO_MCP_CONFIRM_TEST_WORKSPACE.");
  process.exit(2);
}
const url = new URL(CERTO_MCP_URL);
if ((url.protocol !== "https:" && !((url.hostname === "localhost" || url.hostname === "127.0.0.1")
    && url.protocol === "http:")) || url.username || url.password || !/^\/mcp\/?$/.test(url.pathname)) {
  console.error("Expected an HTTPS MCP URL, or HTTP /mcp on loopback.");
  process.exit(2);
}
const prefix = `mcp-load-${randomUUID()}`;
const callCount = 50;
let requestId = 0;

async function call(name, args) {
  const response = await fetch(url, {
    method: "POST", redirect: "error", signal: AbortSignal.timeout(30_000),
    headers: { authorization: `Bearer ${CERTO_MCP_TOKEN}`, accept: "application/json", "content-type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0", id: ++requestId, method: "tools/call",
      params: { name, arguments: { workspace_id: CERTO_MCP_TEST_WORKSPACE, ...args } },
    }),
  });
  if (!response.ok) throw new Error(`http_${response.status}`);
  const { result, error } = await response.json();
  if (!result || result.isError || error) throw new Error("mcp_error");
  return result.structuredContent ?? JSON.parse(result.content[0].text);
}

const samples = await Promise.all(Array.from({ length: callCount }, async (_, index) => {
  const id = `${prefix}-${index}`;
  const started = performance.now();
  let failure;
  try {
    const result = await call("create_item", { type: "pbi", title: id, external_id: id });
    if (result.created !== true || result.external_id !== id) failure = "unexpected_create_result";
  } catch (error) {
    failure = /^http_\d{3}$/.test(error.message) ? error.message : "request_failed";
  }
  return { duration: performance.now() - started, failure };
}));

const seen = new Map();
let cursor;
let readbackFailed = false;
try {
  const cursors = new Set();
  do {
    const result = await call("list_items", { texto: prefix, limit: 100, cursor, fields: ["external_id"] });
    for (const item of result.items) {
      const id = item.external_id;
      if (id?.startsWith(`${prefix}-`)) seen.set(id, (seen.get(id) || 0) + 1);
    }
    cursor = result.next_cursor;
    if (cursor && cursors.has(cursor)) throw new Error("repeated_cursor");
    if (cursor) cursors.add(cursor);
  } while (cursor);
} catch {
  readbackFailed = true;
}
const durations = samples.map(sample => sample.duration).sort((a, b) => a - b);
const percentile = (p) => Math.round(durations[Math.ceil(durations.length * p) - 1]);
const failures = samples.filter(sample => sample.failure).length;
const duplicates = [...seen.values()].reduce((total, count) => total + count - 1, 0);
console.log(JSON.stringify({
  fixture_prefix: prefix, calls: callCount, failures, p50_ms: percentile(0.5), p95_ms: percentile(0.95),
  duplicates_found: readbackFailed ? null : duplicates, read_back: readbackFailed ? null : seen.size,
  readback_failed: readbackFailed,
}));
if (failures || duplicates || readbackFailed || seen.size !== callCount) process.exitCode = 1;
