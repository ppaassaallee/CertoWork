import { McpError, ITEM_FETCH_CAP, BULK_LIMIT } from "./remoteCore.js";
import {
  firestoreAdminConfigured,
  firestoreGetDocument,
  firestorePatchDocument,
  firestoreRunQuery,
  firestoreUpsertDocument,
  firestoreRunTransaction,
  firestoreCommitDocuments,
  firestoreBatchGetDocuments,
  FIRESTORE_FETCH,
} from "../firestoreAdmin.js";

const TOKENS = "mcp_api_tokens";
const AUDITS = "mcp_audit_events";
const RECEIPTS = "mcp_idempotency";
const taskSnapshots = new Map();
const CACHE_MS = 5000;
// Full-text filters need title/description; history, attachments and comments are get_item only.
const LIST_TASK_FIELDS = [
  "workspaceId", "runWorld", "title", "description", "workItemType", "itemType", "type", "status",
  "parentId", "projectId", "productPhase", "roadmapPhase", "assigneeId", "assignees",
  "clientEntity", "client", "deliveryEntity", "bpo", "tags", "tagIds", "categoryIds",
  "dueDate", "startDate", "priority", "externalId", "deletedAt", "purgeAfter", "updatedAt",
];

export function cachedWorkSnapshot(cache, key, load, now = Date.now()) {
  const hit = cache.get(key);
  if (hit && hit.expires > now) return hit.promise;
  if (cache.size >= 12) cache.delete(cache.keys().next().value);
  const promise = Promise.resolve().then(load);
  cache.set(key, { expires: now + CACHE_MS, promise });
  promise.catch(() => { if (cache.get(key)?.promise === promise) cache.delete(key); });
  return promise;
}
function invalidateTaskSnapshots(workspaceId) {
  for (const key of taskSnapshots.keys()) {
    if (!workspaceId || JSON.parse(key)[2] === workspaceId) taskSnapshots.delete(key);
  }
}
const RETRYABLE_STATUS = new Set([408, 429, 500, 502, 503, 504]);
const MCP_EXTERNAL_BUDGET = 45; // Below the 50-external-subrequest Worker floor.
const BUDGETED_TOOLS = new Set(["bulk_update", "create_item", "add_subtask", "list_items", "delete_item", "bulk_delete", "bulk_set_parent", "cleanup_tag_references"]);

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
      if (error instanceof McpError) throw error;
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

export function createWorkerMcpRepo(env, ctx, toolName) {
  if (BUDGETED_TOOLS.has(toolName)) {
    let externalCalls = 0;
    env = {
      ...env,
      [FIRESTORE_FETCH]: (url, options) => {
        if (externalCalls >= MCP_EXTERNAL_BUDGET) {
          const detail = toolName === "bulk_update"
            ? `Bulk update supports up to ${BULK_LIMIT} rows in one commit. The request reached its storage budget before completion. Retry shortly.`
            : "The request reached its storage budget. Check the item before retrying a write.";
          throw new McpError("subrequest_budget", detail, 503);
        }
        externalCalls++;
        return fetch(url, { ...options, redirect: "manual" });
      },
    };
  }
  // Repository is request-scoped. Never cache membership across requests.
  const workspaces = new Map();
  const access = new Map();
  const bulkVersions = new Map();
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
      return { id: workspaceId, name: workspace.name || workspace.title || workspaceId, orphanPolicy: workspace.mcpOrphanPolicy };
    },
    async userCanManageWorkspace(userId, workspaceId) {
      const workspace = await workspaceDoc(workspaceId);
      if (workspace?.ownerId === userId) return true;
      const member = await readDocument(env, "workspace_members", `${workspaceId}_${userId}`);
      return Boolean(member && ["active", "accepted"].includes(String(member.status || "").toLowerCase())
        && ["owner", "admin"].includes(String(member.role || "").toLowerCase()));
    },
    async setHierarchyPolicy(workspaceId, orphanPolicy) {
      const result = await firestoreCommitDocuments(env, [{ collection: "workspaces", id: workspaceId, mustExist: true,
        data: { mcpOrphanPolicy: orphanPolicy } }]);
      if (!result.ok) throw new McpError("policy_write_unconfirmed", "Workspace policy was not confirmed; read the current policy before retrying.", 503);
      workspaces.delete(workspaceId);
    },
    listItems(workspaceId) {
      return queryEqual(env, "tasks", "workspaceId", workspaceId, ITEM_FETCH_CAP);
    },
    listItemsCached(workspaceId, userId) {
      const key = JSON.stringify([env.FIREBASE_PROJECT_ID || "", env.FIRESTORE_DATABASE_ID || "", workspaceId, userId]);
      return cachedWorkSnapshot(taskSnapshots, key, () => readQuery(env, {
        from: [{ collectionId: "tasks" }],
        select: { fields: LIST_TASK_FIELDS.map(fieldPath => ({ fieldPath })) },
        where: equalFilter("workspaceId", workspaceId),
        limit: ITEM_FETCH_CAP,
      }));
    },
    listProjectItems(workspaceId, projectId) {
      return readQuery(env, {
        from: [{ collectionId: "tasks" }],
        where: { compositeFilter: { op: "AND", filters: [equalFilter("workspaceId", workspaceId), equalFilter("projectId", projectId)] } },
        limit: ITEM_FETCH_CAP,
      });
    },
    readReceipt(id) {
      return readDocument(env, RECEIPTS, id);
    },
    async reserveReceipt(id, fingerprint) {
      const result = await firestoreCommitDocuments(env, [{ collection: RECEIPTS, id, createOnly: true,
        data: { fingerprint, state: "pending", expiresAt: new Date(Date.now() + 7 * 86400000) } }]);
      if (result.ok) return true;
      if (["ALREADY_EXISTS", "FAILED_PRECONDITION"].includes(result.upstreamCode)) return false;
      throw new McpError("idempotency_unavailable", "Could not reserve this request. No mutation was started.", 503);
    },
    async finishReceipt(id, result) {
      const saved = await firestorePatchDocument(env, RECEIPTS, id, result);
      if (!saved.ok) throw new McpError("idempotency_unconfirmed", "Could not confirm the request receipt. Do not retry with a different key.", 503);
    },
    listDirectChildren(workspaceId, parentId) {
      return readQuery(env, {
        from: [{ collectionId: "tasks" }],
        where: { compositeFilter: { op: "AND", filters: [equalFilter("workspaceId", workspaceId), equalFilter("parentId", parentId)] } },
        limit: ITEM_FETCH_CAP,
      });
    },
    async hasAudit(auditId) {
      return Boolean(await readDocument(env, AUDITS, auditId));
    },
    getItem(itemId) {
      return readDocument(env, "tasks", itemId);
    },
    async getItemsByIds(ids) {
      const result = await retryMcpRead(signal => firestoreBatchGetDocuments(env, "tasks", ids, signal));
      for (const { item, updateTime } of result) bulkVersions.set(item.id, updateTime);
      return result.map(({ item }) => item);
    },
    async saveItem(item) {
      const { id, ...data } = item;
      invalidateTaskSnapshots(data.workspaceId);
      const saved = await firestoreUpsertDocument(env, "tasks", id, stamp(data));
      invalidateTaskSnapshots(data.workspaceId);
      if (!saved.ok) throw new McpError("unavailable", "Certo could not confirm the item write. Check the item before retrying.", 503);
    },
    async saveBulkItems(items, audits) {
      invalidateTaskSnapshots(audits[0]?.workspaceId);
      const entries = [
        ...items.map(({ id, ...data }) => {
          const updateTime = bulkVersions.get(id);
          if (!updateTime) throw new McpError("bulk_read_required", "Certo could not verify all item versions; no changes were applied.", 409);
          return { collection: "tasks", id, data: stamp(data), updateTime };
        }),
        ...audits.map(({ id, ...data }) => ({ collection: AUDITS, id, data, createOnly: true })),
      ];
      const saved = await firestoreCommitDocuments(env, entries);
      invalidateTaskSnapshots(audits[0]?.workspaceId);
      if (saved.tooLarge) throw new McpError("bulk_payload_too_large", `Bulk update supports up to ${BULK_LIMIT} items, but this batch is too large to commit. Send fewer rows; nothing was applied.`, 413);
      if (["FAILED_PRECONDITION", "ABORTED", "NOT_FOUND", "ALREADY_EXISTS"].includes(saved.upstreamCode)) {
        throw new McpError("bulk_conflict", "An item changed after it was read; no changes were applied. Reload and retry the batch.", 409);
      }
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
    async updateProjectLifecycle(projectId, workspaceId, patch, validate) {
      await firestoreRunTransaction(env, workspaceId, (rows, project) => {
        if (!project || project.workspaceId !== workspaceId) throw new McpError("not_found", "Project not found.", 404);
        validate(rows, project);
        return { writes: [{ collection: "projects", id: projectId, data: stamp(patch), merge: true }] };
      }, { projectId });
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
