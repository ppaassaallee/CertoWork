import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { setTimeout as delay } from "node:timers/promises";

const requiredTaskFields = ["parentId", "tagIds", "categoryIds", "tags", "labels"];

function indexKey(index) {
  return JSON.stringify([index.queryScope, index.fields.filter(field => field.fieldPath !== "__name__")
    .map(field => [field.fieldPath, field.order || field.arrayConfig])]);
}

export function pendingMcpResources(config, indexes, ttlState) {
  const ready = new Set(indexes.filter(index => index.state === "READY").map(indexKey));
  const pending = requiredTaskFields.flatMap((fieldPath) => {
    const field = fieldPath === "parentId" ? { fieldPath, order: "ASCENDING" } : { fieldPath, arrayConfig: "CONTAINS" };
    const key = indexKey({ queryScope: "COLLECTION", fields: [{ fieldPath: "workspaceId", order: "ASCENDING" }, field] });
    if (!config.indexes.some(index => index.collectionGroup === "tasks" && indexKey(index) === key)) {
      throw new Error(`Missing tasks index declaration: workspaceId + ${fieldPath}`);
    }
    return ready.has(key) ? [] : [`tasks.workspaceId + ${fieldPath}`];
  });
  if (!config.fieldOverrides.some(field => field.collectionGroup === "mcp_idempotency" && field.fieldPath === "expiresAt" && field.ttl === true)) {
    throw new Error("Missing TTL declaration for mcp_idempotency.expiresAt");
  }
  if (ttlState === "NEEDS_REPAIR") throw new Error("Firestore TTL reports NEEDS_REPAIR");
  if (ttlState !== "ACTIVE") pending.push("mcp_idempotency.expiresAt TTL");
  return pending;
}

async function main(projectId) {
  if (!/^[a-z][a-z0-9-]+$/.test(projectId || "")) throw new Error("Provide the Firebase project ID");
  const root = new URL("../../", import.meta.url);
  const readJson = async (name) => JSON.parse(await readFile(new URL(name, root), "utf8"));
  const { firestore } = await readJson("firebase.json");
  if (!firestore?.database || firestore.database === "(default)") throw new Error("Expected the named Certo database");
  const config = await readJson(firestore.indexes);
  const { applicationDefault } = await import("firebase-admin/app");
  const credential = applicationDefault();
  const base = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/${firestore.database}/collectionGroups/`;
  for (let attempt = 1; attempt <= 60; attempt++) {
    const { access_token } = await credential.getAccessToken();
    const get = async (path, allowMissing = false) => {
      const response = await fetch(new URL(path, base), {
        headers: { Authorization: `Bearer ${access_token}` }, signal: AbortSignal.timeout(15_000),
      });
      if (response.status === 404 && allowMissing) return {};
      if (!response.ok) throw new Error(`Firestore metadata request failed (HTTP ${response.status})`);
      return response.json();
    };
    const indexes = [];
    let pageToken;
    do {
      const query = new URLSearchParams({ pageSize: "100", ...(pageToken ? { pageToken } : {}) });
      const page = await get(`tasks/indexes?${query}`);
      indexes.push(...(page.indexes || []));
      pageToken = page.nextPageToken;
    } while (pageToken);
    const field = await get("mcp_idempotency/fields/expiresAt", true);
    const pending = pendingMcpResources(config, indexes, field.ttlConfig?.state);
    if (!pending.length) {
      console.log("Required Certo MCP indexes are READY and receipt TTL is ACTIVE.");
      return;
    }
    console.log(`Attempt ${attempt}: waiting for ${pending.join(", ")}`);
    if (attempt < 60) await delay(15_000);
  }
  throw new Error("Firestore prerequisites are still pending. Retry Deploy Firestore once ready.");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv[2]).catch(error => { console.error(error.message); process.exitCode = 1; });
}
