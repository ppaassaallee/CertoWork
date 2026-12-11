import { McpError, ITEM_FETCH_CAP } from "./remoteCore.js";
import {
  firestoreAdminConfigured,
  firestoreGetDocument,
  firestorePatchDocument,
  firestoreRunQuery,
  firestoreUpsertDocument,
  firestoreRunTransaction,
  firestoreCommitDocuments,
} from "../firestoreAdmin.js";

const TOKENS = "mcp_api_tokens";
const AUDITS = "mcp_audit_events";
const RETRYABLE_STATUS = new Set([408, 429, 500, 502, 503, 504]);

function isTransientRead(error) {
  return RETRYABLE_STATUS.has(error?.upstreamStatus)
    || error?.name === "TimeoutError" || error?.name === "AbortError" || error instanceof TypeError;
}

// Retry reads only. Replaying an ambiguous mutation can overwrite newer state.
export async function retryMcpRead(operation) {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await operation(AbortSignal.timeout(2500));
    } catch (error) {
      if (!isTransientRead(error)) throw new McpError("storage_error", "Certo could not read from storage.", 500);
      if (attempt >= 2) throw new McpError("storage_unavailable", "Certo storage is temporarily unavailable. Retry shortly.", 503);
      const delay = 75 * 2 ** attempt + Math.random() * 75;
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
}

function readDocument(env, collection, id) {
  return retryMcpRead((signal) => firestoreGetDocument(env, collection, id, signal));
}

function readQuery(env, query) {
  return retryMcpRead(async (signal) => {
    const result = await firestoreRunQuery(env, query, signal);
    if (!result.ok) throw Object.assign(new Error("Firestore query failed."), { upstreamStatus: result.upstreamStatus });
    return result.documents || [];
  });
}

function equalFilter(field, value) {
  return {
    fieldFilter: {
      field: { fieldPath: field },
      op: "EQUAL",
      value: { stringValue: value },
    },
  };
}

function stamp(data) {
  const next = {};
  for (const [key, value] of Object.entries(data || {})) {
    if (value === undefined) continue;
    if ((key === "createdAt" || key === "updatedAt") && typeof value === "string" && Number.isFinite(Date.parse(value))) {
      next[key] = new Date(value);
      continue;
    }
    next[key] = value;
  }
  return next;
}

async function queryEqual(env, collectionId, field, value, limit) {
  return readQuery(env, {
    from: [{ collectionId }],
    where: equalFilter(field, value),
    limit,
  });
}
async function queryRunScope(env,workspaceId,userId,world) {
  const fields={workspaceId,userId,...(world?{runWorld:world}:{})};
  return readQuery(env,{from:[{collectionId:"tasks"}],where:{compositeFilter:{op:"AND",filters:Object.entries(fields).map(([field,value])=>equalFilter(field,value))}},limit:2001});
}

export function createWorkerMcpRepo(env, ctx) {
  // Repository is request-scoped. Never cache membership across requests.
  const workspaces = new Map();
  const access = new Map();
  const workspaceDoc = (id) => {
    if (!workspaces.has(id)) workspaces.set(id, readDocument(env, "workspaces", id));
    return workspaces.get(id);
  };
  return {
    defer: ctx ? (promise) => ctx.waitUntil(promise) : undefined,
    mutateRun(workspaceId, build, options) { return firestoreRunTransaction(env,workspaceId,build,options); },
    getRunControl(id) { return readDocument(env,"run_agent_state",id); },
    listRunItems(workspaceId,userId,world) {return queryRunScope(env,workspaceId,userId,world);},
    listOwnedRunCandidates(workspaceId,userId) {return queryRunScope(env,workspaceId,userId);},
    configured() {
      return firestoreAdminConfigured(env);
    },
    async getTokenByHash(hash) {
      const rows = await queryEqual(env, TOKENS, "tokenHash", hash, 2);
      return rows.length === 1 ? rows[0] : null;
    },
    listTokens(userId) {
      return queryEqual(env, TOKENS, "userId", userId, 50);
    },
    async saveToken(record) {
      const { id, ...data } = record;
      const saved = await firestoreUpsertDocument(env, TOKENS, id, data);
      if (!saved.ok) throw new McpError("unavailable", saved.reason || "Could not save the token.", 503);
    },
    async patchToken(id, patch) {
      const saved = await firestorePatchDocument(env, TOKENS, id, patch);
      if (!saved.ok) throw new McpError("unavailable", "Certo could not verify the API request. Retry shortly.", 503);
    },
    async userCanAccess(userId, workspaceId) {
      const key = JSON.stringify([userId, workspaceId]);
      if (!access.has(key)) access.set(key, (async () => {
        const workspace = await workspaceDoc(workspaceId);
        if (workspace?.ownerId === userId) return true;
        const member = await readDocument(env, "workspace_members", `${workspaceId}_${userId}`);
        const status = String(member?.status || "").toLowerCase();
        return Boolean(member && (status === "active" || status === "accepted"));
      })());
      return access.get(key);
    },
    async getWorkspace(workspaceId) {
      const workspace = await workspaceDoc(workspaceId);
      if (!workspace) return null;
      return { id: workspaceId, name: workspace.name || workspace.title || workspaceId };
    },
    listItems(workspaceId) {
      return queryEqual(env, "tasks", "workspaceId", workspaceId, ITEM_FETCH_CAP);
    },
    getItem(itemId) {
      return readDocument(env, "tasks", itemId);
    },
    async saveItem(item) {
      const { id, ...data } = item;
      const saved = await firestoreUpsertDocument(env, "tasks", id, stamp(data));
      if (!saved.ok) throw new McpError("unavailable", "Certo could not confirm the item write. Check the item before retrying.", 503);
    },
    async saveBulkItems(items, audits) {
      const entries = [
        ...items.map(({ id, ...data }) => ({ collection: "tasks", id, data: stamp(data), mustExist: true })),
        ...audits.map(({ id, ...data }) => ({ collection: AUDITS, id, data })),
      ];
      const saved = await firestoreCommitDocuments(env, entries);
      if (!saved.ok) throw new McpError("bulk_write_failed", "Certo could not confirm the batch. Check the items before retrying.", 503);
    },
    async writeAudit(event) {
      const { id, ...data } = event;
      const saved = await firestoreUpsertDocument(env, AUDITS, id, data);
      if (!saved.ok) throw new McpError("unavailable", saved.reason || "Could not write the audit.", 503);
    },
    async loadCatalog(workspaceId, userId) {
      const [byWorkspace, byUser, members] = await Promise.all([
        queryEqual(env, "categories", "workspaceId", workspaceId, 500),
        queryEqual(env, "categories", "userId", userId, 500),
        queryEqual(env, "workspace_members", "workspaceId", workspaceId, 200),
      ]);
      const seen = new Set(byWorkspace.map((row) => row.id));
      const categories = [...byWorkspace];
      for (const row of byUser) {
        if (seen.has(row.id)) continue;
        const rowWorkspace = String(row.workspaceId || "").trim();
        if (rowWorkspace && rowWorkspace !== workspaceId) continue;
        categories.push(row);
      }
      return { categories, members };
    },
    listProjects(workspaceId) {
      return queryEqual(env, "projects", "workspaceId", workspaceId, 200);
    },
    getProject(projectId) {
      return readDocument(env, "projects", projectId);
    },
    async saveCategory(record) {
      const { id, ...data } = record;
      const saved = await firestoreUpsertDocument(env, "categories", id, stamp(data));
      if (!saved.ok) throw new McpError("unavailable", saved.reason || "Could not save the catalog option.", 503);
    },
    listViews(workspaceId) {
      return queryEqual(env, "saved_views", "workspaceId", workspaceId, 200);
    },
    async saveView(record) {
      const { id, ...data } = record;
      const saved = await firestoreUpsertDocument(env, "saved_views", id, data);
      if (!saved.ok) throw new McpError("unavailable", saved.reason || "Could not save the view.", 503);
    },
  };
}
