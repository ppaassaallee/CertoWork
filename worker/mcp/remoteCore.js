/**
 * Remote Certo Work MCP.
 * Stateless Streamable HTTP (protocol 2025-06-18) plus the token and item rules.
 * Storage is injected so tests never touch Firestore.
 */
import { executeRunTool, hasRunDelegation, mutateRunItem, RUN_TOOLS, RUN_TOOL_NAMES, validateRunDelegation } from "./runDelegation.js";
import { executeRunWorkflow, runReadiness, RUN_WORKFLOW_TOOLS, RUN_WORKFLOW_NAMES } from "./runWorkflow.js";

export const MCP_PROTOCOL_VERSION = "2025-06-18";
export const SUPPORTED_PROTOCOL_VERSIONS = ["2025-06-18", "2025-03-26", "2024-11-05"];
export const RATE_LIMIT = 60;
export const RATE_WINDOW_MS = 60_000;
export const ITEM_FETCH_CAP = 2000;
export const SOFT_DELETE_MS = 30 * 24 * 60 * 60 * 1000;
export const ITEM_TYPES = ["epic", "feature", "pbi", "story", "task", "subtask", "bug", "issue"];
export const BULK_LIMIT = 200;
export const LIST_PAGE_LIMIT = 250;
export const PRODUCT_PHASES = ["Explore", "Shape", "Build", "Beta", "Launch", "Grow"];
export const PRIORITIES = ["1", "2", "3", "N/A"];
export const ITEM_STATUSES = [
  "backlog",
  "ready",
  "todo",
  "in_progress",
  "in_review",
  "blocked",
  "done",
  "cancelled",
];

const PBI_FAMILY = new Set(["pbi", "story", "task"]);
const COMPLETED = new Set(["done", "cancelled"]);

const ASSIGNEE_KEYS = ["assignee", "assignee_id", "assigneeId", "assigneeIds", "assignees"];

export class McpError extends Error {
  constructor(code, message, status = 400) {
    super(message);
    this.name = "McpError";
    this.code = code;
    this.status = status;
  }
}

export function createId(prefix) {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  const body = [...bytes].map((value) => value.toString(16).padStart(2, "0")).join("");
  return `${prefix}${body}`;
}

function base64Url(bytes) {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

export function randomToken() {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return `cw_mcp_${base64Url(bytes)}`;
}

export async function sha256Hex(value) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(value)));
  return [...new Uint8Array(digest)].map((value) => value.toString(16).padStart(2, "0")).join("");
}

function iso(value) {
  if (value == null || value === "") return "";
  if (typeof value === "string") return value;
  if (value instanceof Date) return value.toISOString();
  if (typeof value.toDate === "function") return value.toDate().toISOString();
  if (typeof value.seconds === "number") return new Date(value.seconds * 1000).toISOString();
  if (typeof value._seconds === "number") return new Date(value._seconds * 1000).toISOString();
  return String(value);
}

function text(value) {
  return String(value ?? "").trim();
}

function arg(args, key) {
  return text(args?.[key]);
}

function defined(data) {
  const out = {};
  for (const [key, value] of Object.entries(data || {})) {
    if (value !== undefined) out[key] = value;
  }
  return out;
}

export function publicToken(record) {
  return {
    id: record.id,
    name: record.name,
    tokenPrefix: record.tokenPrefix,
    workspaceIds: record.workspaceIds || [],
    permission: record.permission,
    tokenScope: hasRunDelegation(record) ? "certo_run" : "certo_work",
    runDelegation: record.runDelegation || null,
    ...(hasRunDelegation(record) ? {scopes:["read","write","propose"]} : {}),
    assign: Boolean(record.assign),
    canDelete: record.permission === "read-write" && record.canDelete !== false,
    admin: Boolean(record.admin),
    expiresAt: record.expiresAt || null,
    revokedAt: record.revokedAt || null,
    createdAt: record.createdAt || null,
    lastUsedAt: record.lastUsedAt || null,
  };
}

function kindOf(item) {
  const value = text(item?.workItemType || item?.type || item?.itemType)
    .toLowerCase()
    .replace(/[\s/-]+/g, "_");
  if (value === "sub_task" || value === "subtask") return "subtask";
  if (value === "user_story" || value === "story") return "story";
  if (value === "ticket") return "issue";
  if (ITEM_TYPES.includes(value)) return value;
  if (value.includes("epic")) return "epic";
  if (value.includes("feature")) return "feature";
  if (value.includes("sub")) return "subtask";
  if (value.includes("bug")) return "bug";
  if (value.includes("issue") || value.includes("ticket")) return "issue";
  if (value.includes("pbi")) return "pbi";
  if (value.includes("story")) return "story";
  if (value.includes("task")) return "task";
  return value;
}

function typeLabel(kind) {
  if (PBI_FAMILY.has(kind)) return "PBI/Task";
  if (kind === "epic") return "Epic";
  if (kind === "feature") return "Feature";
  if (kind === "subtask") return "Sub Task";
  if (kind === "bug") return "Bug";
  if (kind === "issue") return "Issue";
  return kind || "";
}

function isDeleted(item) {
  const status = text(item?.status).toLowerCase();
  return status === "deleted" || status === "archived" || Boolean(item?.deletedAt);
}

function parentOk(childType, parentType) {
  if (!parentType) return false;
  if (childType === "epic") return false;
  if (childType === "feature") return parentType === "epic";
  if (PBI_FAMILY.has(childType)) return parentType === "feature";
  if (childType === "subtask" || childType === "bug" || childType === "issue") return PBI_FAMILY.has(parentType);
  return false;
}

function parentMessage(childType) {
  if (childType === "feature") return "A Feature can only sit under an Epic.";
  if (PBI_FAMILY.has(childType)) return "A PBI/Task can only sit under a Feature.";
  if (childType === "subtask") return "A Sub Task can only sit under a PBI.";
  if (childType === "bug" || childType === "issue") return "A Bug or Issue can only sit under a PBI.";
  if (childType === "epic") return "An Epic cannot have a parent.";
  return "That parent is not allowed for this type.";
}

function resolveType(raw) {
  const key = text(raw).toLowerCase().replace(/[\s/-]+/g, "_");
  const aliases = { sub_task: "subtask", user_story: "story", ticket: "issue" };
  const type = aliases[key] || key;
  if (!ITEM_TYPES.includes(type)) {
    throw new McpError("invalid_type", `Type must be one of: ${ITEM_TYPES.join(", ")}.`, 400);
  }
  return type;
}

function resolveStatus(raw, fallback) {
  if (raw == null || text(raw) === "") return fallback;
  const key = text(raw).toLowerCase();
  if (!ITEM_STATUSES.includes(key)) {
    throw new McpError(
      "unknown_status",
      `Status "${text(raw)}" is not valid. Use one of: ${ITEM_STATUSES.join(", ")}.`,
      400,
    );
  }
  return key;
}

function resolveDue(raw, field = "due_date") {
  if (raw == null || text(raw) === "") return null;
  const value = text(raw);
  const parsed = Date.parse(value);
  const date = Number.isFinite(parsed) ? new Date(parsed).toISOString().slice(0, 10) : "";
  if (!date || (/^\d{4}-\d{2}-\d{2}$/.test(value) && date !== value)
      || (field === "start_date" && !/^\d{4}-\d{2}-\d{2}$/.test(value))) {
    throw new McpError(`invalid_${field}`, field === "start_date"
      ? "start_date must be a valid YYYY-MM-DD date."
      : "due_date must be YYYY-MM-DD or an ISO 8601 date.", 400);
  }
  return date;
}

function dueIso(value) {
  if (value == null || value === "") return null;
  const raw = typeof value === "string" ? value.trim() : iso(value);
  if (!raw) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return `${raw}T00:00:00.000Z`;
  const parsed = Date.parse(raw);
  if (!Number.isFinite(parsed)) return raw;
  return new Date(parsed).toISOString();
}

function resolvePriority(raw) {
  if (raw == null || raw === "") return null;
  if (typeof raw === "number" && Number.isFinite(raw)) return raw;
  const value = text(raw);
  if (!value || value.length > 16) {
    throw new McpError("invalid_priority", "priority must be a short label or a number.", 400);
  }
  return /^P[1-3]$/i.test(value) ? value.slice(1) : value;
}

function categoryGroup(row) {
  const group = text(row?.group || "tag").toLowerCase();
  if (group === "client" || group === "client_entity") return "client";
  if (group === "bpo" || group === "delivery_entity") return "delivery";
  if (group === "tag" || group === "tags" || group === "category") return "tag";
  return "";
}

function buildCatalog(categories, members) {
  const clients = [];
  const deliveries = [];
  const tags = [];
  const seen = { client: new Set(), delivery: new Set(), tag: new Set() };
  for (const row of categories || []) {
    const bucket = categoryGroup(row);
    const name = text(row?.name || row?.title);
    if (!bucket || !name) continue;
    const key = name.toLowerCase();
    if (seen[bucket].has(key)) continue;
    seen[bucket].add(key);
    const entry = { id: row.id, name };
    if (bucket === "client") clients.push(entry);
    if (bucket === "delivery") deliveries.push(entry);
    if (bucket === "tag") tags.push(entry);
  }
  const people = [];
  const seenPeople = new Set();
  for (const member of members || []) {
    const status = text(member.status).toLowerCase();
    if (status && status !== "active" && status !== "accepted") continue;
    const id = text(member.userId || member.id);
    if (!id || seenPeople.has(id)) continue;
    seenPeople.add(id);
    people.push({
      id,
      memberId: text(member.id),
      name: text(member.publicAlias || member.displayName || member.name || member.email) || id,
      email: text(member.email || member.emailLower),
    });
  }
  return {
    clients,
    deliveries,
    tags,
    members: people,
    statuses: ITEM_STATUSES,
    types: ITEM_TYPES,
    projects: [],
    phases: PRODUCT_PHASES,
    priorities: PRIORITIES,
    workspaceId: "",
    workspaceName: "",
  };
}

function matchNamed(list, raw) {
  const value = text(raw);
  if (!value) return null;
  const key = value.toLowerCase();
  return (
    (list || []).find(
      (entry) => entry.id === value || text(entry.name).toLowerCase() === key,
    ) || null
  );
}

function requireNamed(list, raw, code, label) {
  if (raw == null || text(raw) === "") return null;
  const match = matchNamed(list, raw);
  if (!match) {
    const names = (list || []).map((entry) => entry.name).filter(Boolean);
    const hint = names.length ? ` Valid values: ${names.slice(0, 40).join(", ")}.` : "";
    throw new McpError(
      code,
      `${label} "${text(raw)}" is not in this workspace.${hint}`,
      400,
    );
  }
  return match;
}

function resolveTags(catalog, raw) {
  if (raw == null) return null;
  if (!Array.isArray(raw)) throw new McpError("invalid_tags", "tags must be an array of names.", 400);
  return raw.map((value) => {
    const match = matchNamed(catalog.tags, value);
    if (!match) {
      const names = (catalog.tags || []).map((entry) => entry.name).filter(Boolean);
      const hint = names.length ? ` Valid values: ${names.slice(0, 40).join(", ")}.` : "";
      throw new McpError("unknown_tag", `Tag "${text(value)}" is not in this workspace.${hint}`, 400);
    }
    return match;
  });
}

function rejectAssignee(token, args) {
  const present = ASSIGNEE_KEYS.filter((key) => args?.[key] != null && text(args[key]) !== "");
  if (!present.length) return;
  if (!token.assign) {
    throw new McpError(
      "assign_forbidden",
      "This token cannot assign people. Turn on the assign permission to change an assignee.",
      403,
    );
  }
}

function resolveAssignee(token, catalog, args) {
  rejectAssignee(token, args);
  const raw = args?.assignee_id ?? args?.assigneeId ?? args?.assignee;
  if (raw == null || text(raw) === "") return undefined;
  const key = text(raw).toLowerCase();
  const member = catalog.members.find(
    (person) => person.id === text(raw) || person.memberId === text(raw) || `${catalog.workspaceId}_${person.id}` === text(raw) || person.email.toLowerCase() === key,
  );
  const byName = catalog.members.filter(person => person.name.toLowerCase() === key);
  if (!member && byName.length > 1) throw new McpError("ambiguous_assignee", "More than one member has that name. Use a member ID or email.", 400);
  if (!member && byName.length === 1) return byName[0];
  if (!member) {
    throw new McpError("unknown_assignee", "That person is not a member of this workspace.", 400);
  }
  return member;
}

function show(value) {
  if (value == null || value === "") return "—";
  if (Array.isArray(value)) return value.join(", ") || "—";
  return String(value);
}

function comparable(item) {
  return {
    title: item?.title || "",
    description: item?.description || "",
    status: item?.status || "",
    type: kindOf(item),
    parent_id: item?.parentId || "",
    client: item?.clientEntity || item?.client || "",
    delivery: item?.deliveryEntity || item?.bpo || "",
    tags: item?.tags || [],
    due_date: item?.dueDate || "",
    start_date: item?.startDate || "",
    priority: item?.priority ?? "",
    project_id: item?.projectId || "",
    product_phase: item?.productPhase || item?.roadmapPhase || "",
    assignee_id: item?.assigneeId || "",
    external_id: item?.externalId || "",
    workspace_id: item?.workspaceId || "",
    deleted_at: item?.deletedAt || "",
  };
}

function changeText(before, after) {
  const left = comparable(before);
  const right = comparable(after);
  const parts = [];
  for (const key of Object.keys(right)) {
    if (JSON.stringify(left[key]) === JSON.stringify(right[key])) continue;
    parts.push(`${key}: ${show(left[key])} → ${show(right[key])}`);
  }
  return parts.join("; ");
}

function auditEntry(token, summary, before, after, now) {
  return {
    at: new Date(now).toISOString(),
    by: `vía API (${token.name})`,
    via: "api",
    tokenId: token.id,
    tokenName: token.name,
    userId: token.userId,
    text: summary,
    before,
    after,
  };
}

async function requireWorkspace(repo, token, workspaceId) {
  const id = text(workspaceId);
  if (!id) {
    throw new McpError("workspace_required", "workspace_id is required. It is never inferred.", 400);
  }
  if (!(token.workspaceIds || []).includes(id)) {
    throw new McpError("workspace_forbidden", "This token cannot access that workspace.", 403);
  }
  const allowed = await repo.userCanAccess(token.userId, id);
  if (!allowed) {
    throw new McpError("workspace_access_revoked", "You no longer have access to that workspace.", 403);
  }
  return id;
}

async function requireWorkspaceAdmin(repo, token, workspaceId) {
  if (typeof repo.userCanManageWorkspace !== "function" || !await repo.userCanManageWorkspace(token.userId, workspaceId)) {
    throw new McpError("workspace_admin_required", "The token owner must be a current workspace admin or owner.", 403);
  }
}

function requireWrite(token) {
  if (token.permission !== "read-write") {
    throw new McpError("read_only", "This token is read-only.", 403);
  }
}

function tokenMayDelete(token) {
  return token.permission === "read-write" && token.canDelete !== false;
}

function requireDelete(token) {
  requireWrite(token);
  if (!tokenMayDelete(token)) {
    throw new McpError(
      "delete_forbidden",
      "This token cannot delete items. Turn on the delete permission.",
      403,
    );
  }
}

function requireAdmin(token) {
  requireWrite(token);
  if (!token.admin) {
    throw new McpError(
      "admin_required",
      "This token cannot change catalogs. Turn on the admin permission.",
      403,
    );
  }
}

async function workspaceItems(repo, workspaceId) {
  const rows = await repo.listItems(workspaceId);
  // Run is a private rollout, not part of generic workspace MCP grants.
  return (rows || []).filter((item) => text(item.workspaceId) === workspaceId && !text(item.runWorld));
}

async function requireItem(repo, workspaceId, itemId) {
  const id = text(itemId);
  if (!id) throw new McpError("item_required", "item_id is required.", 400);
  const item = await repo.getItem(id);
  if (item && text(item.runWorld)) throw new McpError("forbidden", "This module is not available through this token.", 403);
  if (!item || text(item.workspaceId) !== workspaceId) {
    throw new McpError("not_found", "Item not found in this workspace.", 404);
  }
  return item;
}

function catalogProjectStatus(row) {
  const status = text(row.status).toLowerCase();
  if (row.deletedAt || row.deleted || status === "deleted") return "deleted";
  if (row.archived || status === "archived") return "archived";
  return status || "planning";
}

function assertActiveProjectLink(projects, id) {
  if (!id) return;
  const project = projects.find((entry) => entry.id === id);
  if (!project) throw new McpError("unknown_project", "Project not found in this workspace.", 404);
  if (project.status === "deleted" || project.status === "archived") {
    throw new McpError("project_removed", "Choose a project that is not archived or deleted.", 409);
  }
}

async function loadCatalog(repo, workspaceId, userId) {
  const [loaded, workspace, projects] = await Promise.all([
    repo.loadCatalog(workspaceId, userId),
    repo.getWorkspace(workspaceId),
    typeof repo.listProjects === "function" ? repo.listProjects(workspaceId) : [],
  ]);
  const catalog = buildCatalog(loaded?.categories || [], loaded?.members || []);
  catalog.workspaceId = workspaceId;
  catalog.workspaceName = workspace?.name || workspaceId;
  catalog.allCategoryIds = new Set((loaded?.categories || []).map(row => row.id));
  catalog.projects = (projects || [])
    .filter((row) => text(row.workspaceId || workspaceId) === workspaceId)
    .map((row) => ({ id: row.id, name: text(row.name || row.title) || row.id, status: catalogProjectStatus(row) }));
  return catalog;
}

function requestedFields(args) {
  const raw = args?.fields;
  if (raw == null || raw === "") return null;
  const list = Array.isArray(raw) ? raw : String(raw).split(",");
  const names = list.map((value) => text(value)).filter(Boolean);
  return names.length ? names : null;
}

function pickFields(record, fields) {
  if (!fields) return record;
  const wanted = new Set(fields);
  wanted.add("workspace_id");
  wanted.add("workspace_name");
  const out = {};
  for (const key of Object.keys(record)) {
    if (wanted.has(key)) out[key] = record[key];
  }
  if (!("workspace_id" in out)) out.workspace_id = record.workspace_id ?? null;
  if (!("workspace_name" in out)) out.workspace_name = record.workspace_name ?? null;
  return out;
}

function childrenOf(items, parentId) {
  return items.filter((item) => text(item.parentId) === parentId && !isDeleted(item));
}

function descendants(items, rootId) {
  const out = [];
  const seen = new Set([rootId]);
  const walk = (parentId) => {
    for (const child of items.filter((item) => text(item.parentId) === parentId)) {
      if (seen.has(child.id)) continue;
      seen.add(child.id);
      out.push(child);
      walk(child.id);
    }
  };
  walk(rootId);
  return out;
}

function assertNoCycle(items, itemId, parentId) {
  let cursor = parentId;
  const seen = new Set();
  while (cursor) {
    if (cursor === itemId) {
      throw new McpError("invalid_parent", "That parent is under this item.", 400);
    }
    if (seen.has(cursor)) break;
    seen.add(cursor);
    const next = items.find((item) => item.id === cursor);
    cursor = next ? text(next.parentId) : "";
  }
}

function lineage(parent) {
  if (!parent) return { epicId: null, featureId: null };
  const type = kindOf(parent);
  if (type === "epic") return { epicId: parent.id, featureId: null };
  if (type === "feature") return { epicId: parent.epicId || null, featureId: parent.id };
  return { epicId: parent.epicId || null, featureId: parent.featureId || null };
}

function applyParent(item, parent) {
  item.parentId = parent ? parent.id : null;
  const line = lineage(parent);
  item.epicId = line.epicId;
  item.featureId = line.featureId;
}

function assertParentLink(childType, parent) {
  if (!parent) {
    if (childType === "epic") return;
    return;
  }
  if (isDeleted(parent)) {
    throw new McpError("invalid_parent", "That parent is in the trash.", 400);
  }
  if (!parentOk(childType, kindOf(parent))) {
    throw new McpError("invalid_parent", parentMessage(childType), 400);
  }
}

function memberName(catalog, assigneeId) {
  if (!assigneeId) return null;
  return catalog.members.find((person) => person.id === assigneeId || person.memberId === assigneeId || `${catalog.workspaceId}_${person.id}` === assigneeId) || { id: assigneeId, name: assigneeId };
}

function publicTags(item, catalog) {
  const names = ["tags", "tagIds", "categoryIds"].flatMap(key => Array.isArray(item[key]) ? item[key] : []);
  return [...new Map(names.map(name => matchNamed(catalog.tags, name)).filter(Boolean).map(tag => [tag.id || tag.name, tag])).values()];
}

function activityRows(item) {
  const history = Array.isArray(item.statusHistory) ? item.statusHistory : [];
  return history.slice(-30).map((entry) => ({
    at: entry.at || "",
    by: entry.by || "",
    text: entry.text || "",
    via: entry.via || "",
    token_id: entry.tokenId || "",
    before: entry.before || null,
    after: entry.after || null,
  }));
}

function publicSummary(item, catalog) {
  const assignee = memberName(catalog, item.assigneeId);
  const kind = kindOf(item);
  return {
    id: item.id,
    workspace_id: item.workspaceId,
    workspace_name: catalog?.workspaceName || "",
    type: kind || null,
    type_exact: text(item.workItemType || item.itemType || item.type) || kind || null,
    type_label: typeLabel(kind),
    title: item.title || "",
    status: item.status || "",
    parent_id: item.parentId || null,
    project_id: item.projectId || null,
    product_phase: item.productPhase || item.roadmapPhase || null,
    assignee: assignee ? { id: assignee.id, name: assignee.name } : null,
    client: item.clientEntity || item.client || null,
    delivery: item.deliveryEntity || item.bpo || null,
    tags: publicTags(item, catalog),
    due_date: dueIso(item.dueDate),
    start_date: dueIso(item.startDate),
    priority: item.priority ?? null,
    priority_code: priorityCode(item.priority),
    external_id: item.externalId || null,
    deleted_at: dueIso(item.deletedAt),
    purge_after: dueIso(item.purgeAfter),
    updated_at: iso(item.updatedAt),
  };
}

function priorityCode(raw) {
  const match = /^P?([1-4])$/i.exec(text(raw));
  return match ? `P${match[1]}` : text(raw).toUpperCase() === "N/A" ? "N/A" : null;
}

function commentRows(item) {
  return (Array.isArray(item.comments) ? item.comments : []).map((comment) => ({
    id: comment.id || "",
    text: comment.text || "",
    at: dueIso(comment.at) || comment.at || "",
    author: comment.author || "",
    via: comment.via || "",
  }));
}

function checklistRows(item) {
  return (Array.isArray(item.checklist) ? item.checklist : []).map((line) => ({
    id: line.id || "",
    text: line.text || "",
    done: Boolean(line.done),
  }));
}

function attachmentRows(item) {
  const files = Array.isArray(item.attachments) ? item.attachments : [];
  const docs = Array.isArray(item.linkedDocumentIds) ? item.linkedDocumentIds : [];
  return [
    ...files.map((file) => ({
      id: file.id || "",
      name: file.name || file.title || "",
      url: file.url || "",
      kind: file.kind || "file",
    })),
    ...docs.map((id) => ({ id: String(id), name: "", url: "", kind: "document" })),
  ];
}

function ancestorChain(item, items, catalog) {
  const chain = [];
  let cursor = item;
  const seen = new Set();
  while (cursor && !seen.has(cursor.id)) {
    seen.add(cursor.id);
    chain.unshift(publicSummary(cursor, catalog));
    const parentId = text(cursor.parentId);
    cursor = parentId ? items.find((row) => row.id === parentId) || null : null;
  }
  return chain;
}

function publicItem(item, catalog, items) {
  const parent = item.parentId ? items.find((row) => row.id === item.parentId) : null;
  const kids = childrenOf(items, item.id);
  return {
    ...workHierarchy(items).summary(item, catalog),
    description: item.description || "",
    created_at: iso(item.createdAt),
    chain: ancestorChain(item, items, catalog),
    parent: parent ? publicSummary(parent, catalog) : null,
    children: kids.filter((child) => kindOf(child) !== "subtask").map((child) => publicSummary(child, catalog)),
    subtasks: kids.filter((child) => kindOf(child) === "subtask").map((child) => publicSummary(child, catalog)),
    checklist: checklistRows(item),
    comments: commentRows(item),
    attachments: attachmentRows(item),
    activity: activityRows(item),
  };
}

function prepareWrite(token, before, next, summary, action, now) {
  const textSummary = summary || changeText(before || {}, next);
  const entry = auditEntry(token, textSummary, comparable(before || {}), comparable(next), now);
  const history = Array.isArray(before?.statusHistory) ? before.statusHistory : [];
  next.statusHistory = [...history, entry].slice(-80);
  next.updatedAt = new Date(now).toISOString();
  if (!next.createdAt) next.createdAt = next.updatedAt;
  next.updatedBy = token.userId;
  return {
    id: createId("aud"),
    action,
    tokenId: token.id,
    tokenName: token.name,
    userId: token.userId,
    workspaceId: next.workspaceId,
    itemId: next.id,
    at: next.updatedAt,
    before: entry.before,
    after: entry.after,
  };
}

async function persist(repo, token, before, next, summary, action, now) {
  const event = prepareWrite(token, before, next, summary, action, now);
  await repo.saveItem(defined(next));
  const audit = Promise.resolve().then(() => repo.writeAudit(event)).catch(() => {
    console.error(JSON.stringify({
      event: "certo_mcp_audit", tool: action, workspace_id: next.workspaceId,
      result: "error", error_message: "Separate audit write failed; item history was saved.",
    }));
  });
  if (typeof repo.defer === "function") repo.defer(audit);
  else await audit;
  return next;
}

function dateKey(value) {
  const raw = iso(value);
  return raw ? raw.slice(0, 10) : "";
}

function isCompleted(item) {
  return COMPLETED.has(text(item?.status).toLowerCase());
}

function tagHit(item, wanted) {
  const tags = Array.isArray(item.tags) ? item.tags.map((tag) => text(tag).toLowerCase()) : [];
  const ids = Array.isArray(item.categoryIds) ? item.categoryIds : [];
  return tags.includes(wanted) || ids.includes(wanted);
}

function matchesFilters(item, args, catalog, typeFilter, now, rollupDue) {
  if (isDeleted(item) && arg(args, "status") !== "deleted") return false;
  const statusFilter = arg(args, "status").toLowerCase();
  const includeDone = args.incluir_completados === true || statusFilter === "done" || statusFilter === "cancelled";
  if (!includeDone && isCompleted(item)) return false;
  if (typeFilter && kindOf(item) !== typeFilter) return false;
  if (arg(args, "parent_id") && text(item.parentId) !== arg(args, "parent_id")) return false;
  if (args.sin_padre === true && text(item.parentId)) return false;
  if (arg(args, "project_id") && text(item.projectId) !== arg(args, "project_id")) return false;
  if (statusFilter && text(item.status).toLowerCase() !== statusFilter) return false;
  if (arg(args, "priority") && String(item.priority ?? "").toLowerCase() !== arg(args, "priority").toLowerCase()
      && (!priorityCode(item.priority) || priorityCode(item.priority) !== priorityCode(args.priority))) return false;
  if (arg(args, "client")) {
    const wanted = arg(args, "client").toLowerCase();
    const client = text(item.clientEntity || item.client).toLowerCase();
    if (client !== wanted) return false;
  }
  if (arg(args, "delivery")) {
    const wanted = arg(args, "delivery").toLowerCase();
    const delivery = text(item.deliveryEntity || item.bpo).toLowerCase();
    if (delivery !== wanted) return false;
  }
  if (arg(args, "tag") && !tagHit(item, arg(args, "tag").toLowerCase())) return false;
  if (Array.isArray(args.tags) && args.tags.length) {
    const wanted = args.tags.map((tag) => text(tag).toLowerCase()).filter(Boolean);
    if (!wanted.every((tag) => tagHit(item, tag))) return false;
  }
  if (args.vencidos === true) {
    const due = dateKey(item.dueDate || rollupDue);
    const today = new Date(now).toISOString().slice(0, 10);
    if (!due || due >= today || isCompleted(item)) return false;
  }
  if (arg(args, "assignee")) {
    const wanted = arg(args, "assignee").toLowerCase();
    const person = memberName(catalog, item.assigneeId);
    const names = [item.assigneeId, person?.name, person?.email, ...(item.assignees || [])]
      .map((value) => text(value).toLowerCase())
      .filter(Boolean);
    if (!names.includes(wanted)) return false;
  }
  const due = dateKey(item.dueDate || rollupDue);
  if (arg(args, "due_before") && (!due || due > dateKey(args.due_before))) return false;
  if (arg(args, "due_after") && (!due || due < dateKey(args.due_after))) return false;
  if (arg(args, "texto")) {
    const needle = arg(args, "texto").toLowerCase();
    const haystack = `${item.title || ""} ${item.description || ""}`.toLowerCase();
    if (!haystack.includes(needle)) return false;
  }
  return true;
}

function page(rows, args) {
  const limit = Math.min(Math.max(Math.floor(Number(args.limit)) || 50, 1), LIST_PAGE_LIMIT);
  const sorted = [...rows].sort((left, right) => {
    const time = iso(right.updatedAt).localeCompare(iso(left.updatedAt));
    if (time) return time;
    return String(left.id).localeCompare(String(right.id));
  });
  let start = 0;
  if (arg(args, "cursor")) {
    const cursor = arg(args, "cursor");
    const index = sorted.findIndex((item) => `${iso(item.updatedAt)}|${item.id}` === cursor);
    if (index < 0) throw new McpError("invalid_cursor", "That cursor is not valid for this query.", 400);
    start = index + 1;
  }
  const slice = sorted.slice(start, start + limit);
  const last = slice[slice.length - 1];
  const next = start + slice.length < sorted.length && last ? `${iso(last.updatedAt)}|${last.id}` : null;
  return { slice, next_cursor: next };
}

async function listWorkspaces(repo, token) {
  const workspaces = [];
  for (const workspaceId of token.workspaceIds || []) {
    const allowed = await repo.userCanAccess(token.userId, workspaceId);
    if (!allowed) continue;
    const workspace = await repo.getWorkspace(workspaceId);
    if (!workspace) continue;
    workspaces.push({ id: workspace.id, name: workspace.name || workspace.id });
  }
  return {
    workspaces,
    authorized_workspace_ids: workspaces.map(workspace => workspace.id),
    token_scope: hasRunDelegation(token) ? "certo_run" : "certo_work",
    permissions: { read: true, write: token.permission === "read-write", assign: !hasRunDelegation(token) && token.assign === true,
      delete: !hasRunDelegation(token) && tokenMayDelete(token), admin: !hasRunDelegation(token) && token.admin === true },
  };
}

async function listItems(repo, token, args, now) {
  const workspaceId = await requireWorkspace(repo, token, args.workspace_id);
  const [catalog, items] = await Promise.all([
    loadCatalog(repo, workspaceId, token.userId),
    typeof repo.listItemsCached === "function" ? repo.listItemsCached(workspaceId, token.userId).then(rows => rows.filter(item => text(item.workspaceId) === workspaceId && !text(item.runWorld))) : workspaceItems(repo, workspaceId),
  ]);
  const hierarchy = workHierarchy(items);
  const typeFilter = arg(args, "type") ? resolveType(args.type) : "";
  const filtered = items.filter((item) => matchesFilters(item, args, catalog, typeFilter, now,
    args.due_before || args.due_after || args.vencidos ? hierarchy.rollup(item) : null));
  const paged = page(filtered, args);
  const fields = requestedFields(args);
  return {
    workspace_id: workspaceId,
    workspace_name: catalog.workspaceName,
    items: paged.slice.map(item => pickFields(hierarchy.summary(item, catalog), fields)),
    next_cursor: paged.next_cursor,
    ...(items.length >= ITEM_FETCH_CAP ? { snapshot_limit_reached: true } : {}),
  };
}

function workHierarchy(items) {
  const byParent = new Map();
  const datesById = new Map();
  for (const item of items) if (item.parentId && !isDeleted(item)) {
    const list = byParent.get(item.parentId) || [];
    list.push(item);
    byParent.set(item.parentId, list);
  }
  const rollup = item => {
    if (!["epic", "feature"].includes(kindOf(item))) return null;
    if (datesById.has(item.id)) return datesById.get(item.id);
    const pending = (byParent.get(item.id) || []).filter(child => !isCompleted(child));
    const seen = new Set([item.id]);
    let latest = null;
    while (pending.length) {
      const child = pending.pop();
      if (seen.has(child.id)) continue;
      seen.add(child.id);
      const due = dueIso(child.dueDate);
      if (due && (!latest || due > latest)) latest = due;
      for (const descendant of byParent.get(child.id) || []) if (!isCompleted(descendant)) pending.push(descendant);
    }
    datesById.set(item.id, latest);
    return latest;
  };
  return { rollup, summary(item, catalog) {
      const kids = byParent.get(item.id) || [];
      const open = kids.filter(child => !isCompleted(child));
      const summary = publicSummary(item, catalog);
      if (["epic", "feature"].includes(kindOf(item))) {
        summary.rollup_due_date = rollup(item);
        summary.progress = { done: kids.length - open.length, total: kids.length, blocked: open.filter(child => child.status === "blocked").length };
        summary.due_date ||= summary.rollup_due_date;
      }
      return { ...summary, children_count: kids.length, open_children_count: open.length };
  } };
}

async function getItem(repo, token, args) {
  const workspaceId = await requireWorkspace(repo, token, args.workspace_id);
  const items = await workspaceItems(repo, workspaceId);
  const item = await requireItem(repo, workspaceId, args.item_id);
  const catalog = await loadCatalog(repo, workspaceId, token.userId);
  return {
    workspace_id: workspaceId,
    workspace_name: catalog.workspaceName,
    item: pickFields(publicItem(item, catalog, items), requestedFields(args)),
  };
}

function hierarchyCounts(item, byParent) {
  const kids = byParent.get(item.id) || [];
  return {
    children: kids.length,
    subtasks: kids.filter((child) => kindOf(child) === "subtask").length,
    open: kids.filter((child) => !isCompleted(child)).length,
    done: kids.filter((child) => isCompleted(child)).length,
  };
}

async function getHierarchy(repo, token, args) {
  const workspaceId = await requireWorkspace(repo, token, args.workspace_id);
  const catalog = await loadCatalog(repo, workspaceId, token.userId);
  const items = (await workspaceItems(repo, workspaceId)).filter((item) => !isDeleted(item));
  const ids = new Set(items.map((item) => item.id));
  const byParent = new Map();
  for (const item of items) {
    const parentId = text(item.parentId);
    const list = byParent.get(parentId) || [];
    list.push(item);
    byParent.set(parentId, list);
  }
  const node = (item) => ({
    id: item.id,
    workspace_id: workspaceId,
    workspace_name: catalog.workspaceName,
    type: kindOf(item),
    type_exact: text(item.workItemType || item.type) || kindOf(item),
    type_label: typeLabel(kindOf(item)),
    title: item.title || "",
    status: item.status || "",
    counts: hierarchyCounts(item, byParent),
    children: (byParent.get(item.id) || []).map(node),
  });
  const roots = items.filter((item) => !text(item.parentId));
  const unparented = items.filter((item) => text(item.parentId) && !ids.has(text(item.parentId)));
  return {
    workspace_id: workspaceId,
    workspace_name: catalog.workspaceName,
    tree: roots.map(node),
    unparented: unparented.map(node),
  };
}

async function listFields(repo, token, args) {
  const workspaceId = await requireWorkspace(repo, token, args.workspace_id);
  const catalog = await loadCatalog(repo, workspaceId, token.userId);
  return {
    workspace_id: workspaceId,
    workspace_name: catalog.workspaceName,
    types: catalog.types,
    statuses: catalog.statuses,
    priorities: catalog.priorities,
    product_phases: catalog.phases,
    clients: catalog.clients,
    deliveries: catalog.deliveries,
    tags: catalog.tags,
    projects: catalog.projects,
    members: catalog.members.map((person) => ({ id: person.id, name: person.name })),
  };
}

function applyFieldPatch(item, token, catalog, args) {
  if (args.title != null) {
    const title = text(args.title);
    if (!title || title.length > 500) throw new McpError("invalid_title", "Title is required and must be 500 characters or less.", 400);
    item.title = title;
  }
  if (args.description != null) item.description = String(args.description).slice(0, 20000);
  if (args.client != null) {
    const client = requireNamed(catalog.clients, args.client, "unknown_client", "Client");
    item.clientEntity = client ? client.name : null;
    item.client = client ? client.name : null;
  }
  if (args.delivery != null) {
    const delivery = requireNamed(catalog.deliveries, args.delivery, "unknown_delivery", "Delivery");
    item.deliveryEntity = delivery ? delivery.name : null;
    item.bpo = delivery ? delivery.name : null;
  }
  if (args.tags != null) {
    const tags = resolveTags(catalog, args.tags) || [];
    item.tags = tags.map((tag) => tag.name);
    item.tagIds = tags.map((tag) => tag.id).filter(Boolean);
    const nonTagIds = new Set([...catalog.clients, ...catalog.deliveries].map(row => row.id));
    item.categoryIds = [...new Set([...item.tagIds, ...(Array.isArray(item.categoryIds) ? item.categoryIds.filter(id => nonTagIds.has(id)) : [])])];
  }
  if (args.due_date != null) item.dueDate = resolveDue(args.due_date);
  if (args.start_date != null) item.startDate = resolveDue(args.start_date, "start_date");
  if (args.start_date != null || args.due_date != null) {
    const start = dueIso(item.startDate);
    const end = dueIso(item.dueDate);
    if (start && end && start.slice(0, 10) > end.slice(0, 10)) {
      throw new McpError("invalid_date_range", "start_date must be on or before due_date.", 400);
    }
  }
  if (args.priority != null) item.priority = resolvePriority(args.priority);
  if (args.status != null) item.status = resolveStatus(args.status, item.status || "backlog");
  if (args.external_id != null) item.externalId = text(args.external_id) || null;
  if (Object.hasOwn(args, "project_id") || Object.hasOwn(args, "project")) {
    const raw = Object.hasOwn(args, "project_id") ? args.project_id : args.project;
    if (text(raw) === "") {
      item.projectId = null;
    } else {
      const project = requireNamed(catalog.projects, raw, "unknown_project", "Project");
      if (project.id !== item.projectId) assertActiveProjectLink(catalog.projects, project.id);
      item.projectId = project.id;
    }
  }
  if (args.product_phase != null || args.productPhase != null) {
    const raw = args.product_phase != null ? args.product_phase : args.productPhase;
    if (text(raw) === "") {
      item.productPhase = null;
    } else {
      const match = PRODUCT_PHASES.find((phase) => phase.toLowerCase() === text(raw).toLowerCase());
      if (!match) {
        throw new McpError(
          "unknown_phase",
          `Product phase "${text(raw)}" is not valid. Valid values: ${PRODUCT_PHASES.join(", ")}.`,
          400,
        );
      }
      item.productPhase = match;
    }
  }
  const assignee = resolveAssignee(token, catalog, args);
  if (assignee) {
    item.assigneeId = assignee.id;
    item.assignees = [assignee.name];
  }
}

async function findExternal(items, externalId) {
  const key = text(externalId);
  if (!key) return null;
  return items.find((item) => text(item.externalId) === key) || null;
}

function mutationSummary(item, created) {
  return {
    id: item.id,
    external_id: item.externalId || null,
    type: kindOf(item) || null,
    title: item.title || "",
    status: item.status || "",
    parent_id: item.parentId || null,
    created,
  };
}

async function createItem(repo, token, args, now, action = "create_item") {
  requireWrite(token);
  const workspaceId = await requireWorkspace(repo, token, args.workspace_id);
  const items = (args.verbose === true || text(args.external_id)) ? await workspaceItems(repo, workspaceId) : [];
  const existing = await findExternal(items, args.external_id);
  if (existing && !isDeleted(existing)) {
    if (args.verbose !== true) return mutationSummary(existing, false);
    const catalog = await loadCatalog(repo, workspaceId, token.userId);
    return { created: false, item: publicItem(existing, catalog, items) };
  }
  if (existing && isDeleted(existing)) {
    throw new McpError(
      "external_id_deleted",
      `external_id "${text(args.external_id)}" belongs to a trashed item (${existing.id}).`,
      409,
    );
  }
  const type = resolveType(args.type);
  const title = text(args.title);
  if (!title || title.length > 500) {
    throw new McpError("invalid_title", "Title is required and must be 500 characters or less.", 400);
  }
  const parentId = arg(args, "parent_id");
  const [catalog, parent] = await Promise.all([
    loadCatalog(repo, workspaceId, token.userId),
    parentId ? items.find(item => item.id === parentId) || requireItem(repo, workspaceId, parentId) : null,
  ]);
  const policy = (await repo.getWorkspace(workspaceId))?.orphanPolicy;
  const orphan = ["pbi", "task", "story"].includes(type) && kindOf(parent) !== "feature";
  if (orphan && policy === "block") throw new McpError("feature_required", "This workspace requires a parent Feature for PBIs and tasks.", 409);
  const warning = orphan && policy === "warn" ? { warnings: ["A parent Feature is recommended for this item."] } : {};
  if (parent) {
    assertNoCycle(items, "", parent.id);
    assertParentLink(type, parent);
  } else if (type === "epic") {
    assertParentLink(type, null);
  }
  const item = {
    id: createId("task"),
    userId: token.userId,
    createdBy: token.userId,
    ownerId: token.userId,
    workspaceId,
    title,
    description: "",
    status: "backlog",
    priority: null,
    dueDate: null,
    workItemType: type,
    itemType: type,
    type,
    parentId: null,
    epicId: null,
    featureId: null,
    tags: [],
    categoryIds: [],
    externalId: null,
    comments: [],
    statusHistory: [],
    source: "api",
    deletedAt: null,
    purgeAfter: null,
    createdAt: new Date(now).toISOString(),
  };
  applyParent(item, parent);
  applyFieldPatch(item, token, catalog, { ...args, title });
  assertActiveProjectLink(catalog.projects, item.projectId);
  item.workItemType = type;
  item.itemType = type;
  item.type = type;
  const saved = await persist(repo, token, {}, item, `Created ${type}`, action, now);
  if (args.verbose !== true) return { ...mutationSummary(saved, true), ...warning };
  return { created: true, item: publicItem(saved, catalog, [...items, saved]), ...warning };
}

async function updateItem(repo, token, args, now) {
  requireWrite(token);
  const workspaceId = await requireWorkspace(repo, token, args.workspace_id);
  const current = await requireItem(repo, workspaceId, args.item_id);
  if (isDeleted(current)) throw new McpError("deleted", "This item is in the trash.", 409);
  const items = (args.verbose === true || text(args.external_id)) ? await workspaceItems(repo, workspaceId) : [];
  if (args.external_id != null && text(args.external_id)) {
    const clash = items.find((item) => item.id !== current.id && text(item.externalId) === text(args.external_id));
    if (clash) throw new McpError("external_id_taken", "That external_id is already used in this workspace.", 409);
  }
  const catalog = await loadCatalog(repo, workspaceId, token.userId);
  const next = { ...current };
  applyFieldPatch(next, token, catalog, args);
  const saved = await persist(repo, token, current, next, "", "update_item", now);
  if (args.verbose !== true) return mutationSummary(saved, false);
  return { item: publicItem(saved, catalog, items.map((item) => (item.id === saved.id ? saved : item))) };
}

async function setParent(repo, token, args, now) {
  requireWrite(token);
  const workspaceId = await requireWorkspace(repo, token, args.workspace_id);
  const items = await workspaceItems(repo, workspaceId);
  const current = await requireItem(repo, workspaceId, args.item_id);
  if (isDeleted(current)) throw new McpError("deleted", "This item is in the trash.", 409);
  const childType = kindOf(current);
  let parent = null;
  if (arg(args, "parent_id")) {
    parent = await requireItem(repo, workspaceId, args.parent_id);
    if (parent.id === current.id) throw new McpError("invalid_parent", "An item cannot be its own parent.", 400);
    assertNoCycle(items, current.id, parent.id);
  }
  assertParentLink(childType, parent);
  const next = { ...current };
  applyParent(next, parent);
  const catalog = await loadCatalog(repo, workspaceId, token.userId);
  if (next.projectId !== current.projectId) assertActiveProjectLink(catalog.projects, next.projectId);
  const saved = await persist(repo, token, current, next, "", "set_parent", now);
  return { item: publicItem(saved, catalog, items.map((item) => (item.id === saved.id ? saved : item))) };
}

async function changeType(repo, token, args, now) {
  requireWrite(token);
  const workspaceId = await requireWorkspace(repo, token, args.workspace_id);
  const items = await workspaceItems(repo, workspaceId);
  const current = await requireItem(repo, workspaceId, args.item_id);
  if (isDeleted(current)) throw new McpError("deleted", "This item is in the trash.", 409);
  const nextType = resolveType(args.type);
  const parent = current.parentId ? items.find((item) => item.id === current.parentId) : null;
  if (parent) assertParentLink(nextType, parent);
  if (!parent && nextType !== "epic" && text(current.parentId)) {
    throw new McpError("invalid_parent", "The current parent is missing, so this type cannot be changed in place.", 400);
  }
  if (nextType === "epic" && text(current.parentId)) {
    throw new McpError("invalid_parent", parentMessage("epic"), 400);
  }
  for (const child of childrenOf(items, current.id)) {
    if (!parentOk(kindOf(child), nextType)) {
      throw new McpError(
        "invalid_parent",
        `Child "${child.title || child.id}" cannot sit under a ${nextType}.`,
        400,
      );
    }
  }
  const next = { ...current, workItemType: nextType, itemType: nextType, type: nextType };
  const catalog = await loadCatalog(repo, workspaceId, token.userId);
  const saved = await persist(repo, token, current, next, "", "change_type", now);
  return { item: publicItem(saved, catalog, items.map((item) => (item.id === saved.id ? saved : item))) };
}

function storedLabels(item, catalog, field) {
  if (field === "tags") {
    const tags = Array.isArray(item.tags) ? item.tags : [];
    return tags.map((tag) => {
      const match = matchNamed(catalog.tags, tag);
      if (!match) {
        const names = (catalog.tags || []).map((entry) => entry.name).filter(Boolean);
        const hint = names.length ? ` Valid values: ${names.slice(0, 40).join(", ")}.` : "";
        throw new McpError("unknown_tag", `Tag "${tag}" on ${item.id} is not in the target workspace.${hint}`, 400);
      }
      return match;
    });
  }
  return [];
}

async function moveItem(repo, token, args, now) {
  requireWrite(token);
  const sourceId = await requireWorkspace(repo, token, args.workspace_id);
  const targetId = await requireWorkspace(repo, token, args.target_workspace_id);
  if (sourceId === targetId) {
    throw new McpError("same_workspace", "target_workspace_id is already this item's workspace.", 400);
  }
  const sourceItems = await workspaceItems(repo, sourceId);
  const current = await requireItem(repo, sourceId, args.item_id);
  const moving = [current, ...descendants(sourceItems, current.id)];
  const targetCatalog = await loadCatalog(repo, targetId, token.userId);
  let targetParent = null;
  if (args.target_parent_id != null && text(args.target_parent_id) !== "") {
    const parentId = text(args.target_parent_id);
    if (moving.some((row) => row.id === parentId)) {
      throw new McpError("invalid_parent", "target_parent_id is part of the moved tree.", 400);
    }
    targetParent = await requireItem(repo, targetId, parentId);
    assertParentLink(kindOf(current), targetParent);
  }
  for (const row of moving) {
    if (text(row.clientEntity || row.client)) {
      requireNamed(targetCatalog.clients, row.clientEntity || row.client, "unknown_client", "Client");
    }
    if (text(row.deliveryEntity || row.bpo)) {
      requireNamed(targetCatalog.deliveries, row.deliveryEntity || row.bpo, "unknown_delivery", "Delivery");
    }
    if (text(row.projectId)) {
      assertActiveProjectLink(targetCatalog.projects, row.projectId);
    }
    storedLabels(row, targetCatalog, "tags");
  }
  if (targetParent) assertActiveProjectLink(targetCatalog.projects, targetParent.projectId);
  const targetName = targetCatalog.workspaceName || targetId;
  const saved = [];
  for (const row of moving) {
    const next = { ...row, workspaceId: targetId };
    if (targetParent && row.id === current.id) applyParent(next, targetParent);
    saved.push(await persist(repo, token, row, next, `Moved to workspace ${targetName}`, "move_item_to_workspace", now));
  }
  return {
    workspace_id: targetId,
    workspace_name: targetName,
    moved: saved.map((item) => item.id),
    item: publicItem(saved[0], targetCatalog, saved),
  };
}

async function addComment(repo, token, args, now) {
  requireWrite(token);
  const workspaceId = await requireWorkspace(repo, token, args.workspace_id);
  const current = await requireItem(repo, workspaceId, args.item_id);
  if (isDeleted(current)) throw new McpError("deleted", "This item is in the trash.", 409);
  const body = String(args.text ?? "");
  if (!text(body)) throw new McpError("comment_required", "text is required.", 400);
  if (body.length > 8000) throw new McpError("comment_too_long", "Comments must be 8000 characters or less.", 400);
  const comment = {
    id: createId("c"),
    text: body,
    at: new Date(now).toISOString(),
    author: `vía API (${token.name})`,
    via: "api",
    tokenId: token.id,
    visibility: "internal",
  };
  const next = {
    ...current,
    comments: [...(Array.isArray(current.comments) ? current.comments : []), comment].slice(-200),
  };
  const catalog = await loadCatalog(repo, workspaceId, token.userId);
  const items = await workspaceItems(repo, workspaceId);
  const saved = await persist(repo, token, current, next, "Comment added", "add_comment", now);
  return { comment, item: publicItem(saved, catalog, items.map((item) => (item.id === saved.id ? saved : item))) };
}

function planUpdate(current, token, catalog, fields, verbose) {
  const next = { ...current };
  applyFieldPatch(next, token, catalog, fields);
  return {
    item_id: current.id,
    ok: true,
    ...(verbose ? { before: comparable(current), after: comparable(next) } : {}),
    next,
  };
}

async function bulkUpdate(repo, token, args, now) {
  requireWrite(token);
  const workspaceId = await requireWorkspace(repo, token, args.workspace_id);
  const entries = args.items;
  if (!Array.isArray(entries) || entries.length === 0) {
    throw new McpError("bulk_empty", "items must contain at least one update.", 400);
  }
  if (entries.length > BULK_LIMIT) {
    throw new McpError("bulk_too_large", `Bulk update accepts at most ${BULK_LIMIT} items.`, 400);
  }
  const invalidRows = new Map();
  const unique = new Set();
  const ids = entries.map((entry, index) => {
    try {
    const canonical = text(entry?.item_id);
    const alias = text(entry?.id);
    const row = `items[${index}]`;
    if (!canonical && !alias) throw new McpError("item_required", `${row}: item_id is required.`, 400);
    if (canonical && alias && canonical !== alias) {
      throw new McpError("conflicting_item_id", `${row}: id and item_id must match.`, 400);
    }
    const id = canonical || alias;
    if (id === "." || id === ".." || id.includes("/") || Array.from(id).some(char => char.charCodeAt(0) < 32)
        || /^__.*__$/.test(id) || new TextEncoder().encode(id).byteLength > 1500) {
      throw new McpError("invalid_item_id", `${row}: item_id is not a valid document ID.`, 400);
    }
      if (unique.has(id)) throw new McpError("duplicate_item", "Each item_id can appear only once in a bulk update.", 400);
      unique.add(id);
      return id;
    } catch (error) {
      if (args.continue_on_error !== true || !(error instanceof McpError)) throw error;
      invalidRows.set(index, { item_id: text(entry?.item_id || entry?.id) || null, ok: false, index, code: error.code, message: error.message });
      return null;
    }
  });
  if (typeof repo.getItemsByIds !== "function" || typeof repo.saveBulkItems !== "function") {
    throw new McpError("bulk_unavailable", "Certo cannot run an atomic bulk update on this server. Nothing was applied.", 503);
  }
  const plans = [];
  const [catalog, rows] = await Promise.all([
    loadCatalog(repo, workspaceId, token.userId),
    unique.size ? repo.getItemsByIds([...unique]) : [],
  ]);
  const listed = new Map(rows.map(item => [item.id, item]));
  const currentById = new Map();
  for (const [index, entry] of entries.entries()) {
    if (invalidRows.has(index)) { plans.push(invalidRows.get(index)); continue; }
    const id = ids[index];
    try {
      const current = listed.get(id);
      if (current && text(current.runWorld)) throw new McpError("forbidden", "This module is not available through this token.", 403);
      if (!current || text(current.workspaceId) !== workspaceId) throw new McpError("not_found", "Item not found in this workspace.", 404);
      if (isDeleted(current)) throw new McpError("deleted", "This item is in the trash.", 409);
      currentById.set(id, current);
      plans.push(planUpdate(current, token, catalog, entry, args.verbose === true));
    } catch (error) {
      if (!(error instanceof McpError) || error.status >= 500) throw error;
      plans.push({
        item_id: id,
        ok: false,
        code: error.code || "tool_error",
        message: error.message,
      });
    }
  }
  const dryRun = args.dry_run === true;
  const failed = plans.filter(plan => !plan.ok);
  const valid = plans.filter(plan => plan.ok);
  if (dryRun || !valid.length || (failed.length && args.continue_on_error !== true)) {
    return {
      dry_run: dryRun,
      applied: false,
      partial: false,
      failed_count: failed.length,
      succeeded_count: 0,
      validated_count: valid.length,
      results: plans.map((plan) => {
        if (args.verbose !== true) return plan.ok ? mutationSummary(plan.next, false) : plan;
        const copy = { ...plan };
        delete copy.next;
        return copy;
      }),
    };
  }
  const savedIds = valid.map(plan => plan.item_id);
  const audits = valid.map(plan => prepareWrite(token, currentById.get(plan.item_id), plan.next, "", "bulk_update", now));
  const patches = valid.map(({ item_id, next }) => {
    const current = currentById.get(item_id);
    const changed = Object.entries(next).filter(([key, value]) => key !== "id" && !Object.is(value, current[key]));
    return { id: item_id, ...defined(Object.fromEntries(changed)) };
  });
  await repo.saveBulkItems(patches, audits);
  return {
    dry_run: false,
    applied: failed.length === 0,
    partial: failed.length > 0,
    failed_count: failed.length,
    succeeded_count: valid.length,
    results: plans.map((plan) => !plan.ok ? plan : args.verbose !== true ? mutationSummary(plan.next, false) : ({
      item_id: plan.item_id,
      ok: true,
      before: plan.before,
      after: plan.after,
    })),
    ...(args.verbose === true ? { updated: savedIds } : {}),
  };
}

async function trashCopy(current, now) {
  return {
    ...current,
    status: "deleted",
    previousStatus: current.status || "backlog",
    deletedAt: new Date(now).toISOString(),
    purgeAfter: new Date(now + SOFT_DELETE_MS).toISOString(),
  };
}

async function deleteItem(repo, token, args, now) {
  requireDelete(token);
  const workspaceId = await requireWorkspace(repo, token, args.workspace_id);
  const current = await requireItem(repo, workspaceId, args.item_id);
  const cascade = args.cascade === true;
  const full = args.verbose === true;
  const workspaceName = (await repo.getWorkspace(workspaceId))?.name || workspaceId;
  const result = (item, removed, extra = {}) => ({
    workspace_id: workspaceId, workspace_name: workspaceName, deleted: true, cascade,
    removed, recoverable_until: item.purgeAfter || null, item: mutationSummary(item, false), ...extra,
  });
  if (isDeleted(current)) {
    if (text(current.status) === "deleted" || current.deletedAt) return result(current, [], { already_deleted: true, ...(args.dry_run === true ? { dry_run: true, applied: false } : {}) });
    throw new McpError("already_deleted", "This item is archived.", 409);
  }
  const readFull = cascade || full || typeof repo.listDirectChildren !== "function";
  const rows = readFull ? await repo.listItems(workspaceId) : await repo.listDirectChildren(workspaceId, current.id);
  if (rows.length >= ITEM_FETCH_CAP) {
    throw new McpError("delete_scope_too_large", "The deletion scope is too large to verify. Delete a smaller branch first; nothing was applied.", 413);
  }
  const items = rows.filter(item => text(item.workspaceId) === workspaceId && !text(item.runWorld));
  const blockers = !cascade ? childrenOf(items, current.id).map(deletionPreview) : [];
  const targets = [current, ...(cascade ? descendants(items, current.id).filter(row => !isDeleted(row)) : [])];
  if (args.dry_run === true) return { workspace_id: workspaceId, workspace_name: workspaceName, dry_run: true,
    applied: false, can_delete: !blockers.length && targets.length <= BULK_LIMIT,
    ...(!blockers.length ? {} : { code: "has_children" }), blocking_children: blockers, items: targets.map(deletionPreview) };
  if (blockers.length) {
    throw Object.assign(new McpError("has_children", "Delete or move the child items first, or pass cascade true.", 409), { current: { blocking_children: blockers } });
  }
  const catalog = full ? await loadCatalog(repo, workspaceId, token.userId) : null;
  const removedById = await commitTrash(repo, token, workspaceId, targets, now);
  const saved = removedById.get(current.id);
  return result(saved, [...removedById.keys()], catalog
    ? { item: publicItem(saved, catalog, items.map(item => removedById.get(item.id) || item)) }
    : {});
}

const deletionPreview = row => ({ id: row.id, title: row.title || "", status: row.status || "" });

async function commitTrash(repo, token, workspaceId, targets, now) {
  if (!targets.length) return new Map();
  if (targets.length > BULK_LIMIT) {
    throw new McpError("delete_scope_too_large", `Cascade supports up to ${BULK_LIMIT} items including the parent; nothing was applied.`, 413);
  }
  if (typeof repo.getItemsByIds !== "function" || typeof repo.saveBulkItems !== "function") {
    throw new McpError("bulk_unavailable", "Atomic delete storage is unavailable. Nothing was applied.", 503);
  }
  const verified = new Map((await repo.getItemsByIds(targets.map(row => row.id))).map(row => [row.id, row]));
  const patches = [];
  const audits = [];
  const removedById = new Map();
  for (const target of targets) {
    const stored = verified.get(target.id);
    if (!stored || text(stored.workspaceId) !== workspaceId || text(stored.runWorld) || isDeleted(stored)
      || text(stored.parentId) !== text(target.parentId)) {
      throw new McpError("bulk_conflict", "The item tree changed during delete. Nothing was applied.", 409);
    }
    const next = await trashCopy(stored, now);
    audits.push(prepareWrite(token, stored, next, "Moved to trash", "delete_item", now));
    patches.push(defined({
      id: next.id, status: next.status, previousStatus: next.previousStatus, deletedAt: next.deletedAt,
      purgeAfter: next.purgeAfter, updatedAt: next.updatedAt, updatedBy: next.updatedBy, statusHistory: next.statusHistory,
    }));
    removedById.set(next.id, next);
  }
  try {
    await repo.saveBulkItems(patches, audits);
  } catch (error) {
    // An immutable audit receipt was in the same commit. Never blindly replay writes.
    const ambiguous = !error?.status || error.status >= 500;
    if (!ambiguous || typeof repo.hasAudit !== "function" || !await repo.hasAudit(audits[0].id).catch(() => false)) throw error;
  }
  return removedById;
}

async function completeWorkSnapshot(repo, workspaceId) {
  const rows = await repo.listItems(workspaceId);
  if (rows.length >= ITEM_FETCH_CAP) throw new McpError("incomplete_snapshot", "Workspace exceeds the safe snapshot limit; no changes were applied.", 409);
  return rows.filter(row => text(row.workspaceId) === workspaceId && !text(row.runWorld));
}

async function bulkDelete(repo, token, args, now) {
  requireDelete(token);
  const workspaceId = await requireWorkspace(repo, token, args.workspace_id);
  const ids = Array.isArray(args.item_ids) ? [...new Set(args.item_ids.map(text))] : [];
  if (!ids.length || ids.length > BULK_LIMIT || ids.includes("")) throw new McpError("invalid_items", "Provide 1–200 item IDs.", 400);
  const rows = await completeWorkSnapshot(repo, workspaceId);
  const indexed = new Map(rows.map(row => [row.id, row]));
  const targets = new Map();
  const missing = [];
  for (const id of ids) {
    const row = indexed.get(id);
    if (!row) { missing.push(id); continue; }
    if (isDeleted(row)) continue;
    targets.set(id, row);
    if (args.cascade === true) for (const child of descendants(rows, id)) if (!isDeleted(child)) targets.set(child.id, child);
  }
  const blockers = [...targets.keys()].flatMap(parent => childrenOf(rows, parent).filter(child => !targets.has(child.id))
    .map(child => ({ ...deletionPreview(child), parent_id: parent })));
  const result = { workspace_id: workspaceId, dry_run: args.dry_run === true, applied: false,
    can_delete: !blockers.length && !missing.length && targets.size <= BULK_LIMIT, missing_item_ids: missing, blocking_children: blockers,
    ...(blockers.length ? { code: "has_children" } : {}), items: [...targets.values()].map(deletionPreview) };
  if (args.dry_run === true || !result.can_delete) return result;
  const removed = await commitTrash(repo, token, workspaceId, [...targets.values()], now);
  return { ...result, applied: true, removed: [...removed.keys()] };
}

async function bulkSetParent(repo, token, args, now) {
  requireWrite(token);
  const workspaceId = await requireWorkspace(repo, token, args.workspace_id);
  const entries = Array.isArray(args.items) ? args.items : [];
  const ids = entries.map(row => text(row?.item_id));
  if (!ids.length || ids.length > BULK_LIMIT || new Set(ids).size !== ids.length || ids.includes("")) {
    throw new McpError("invalid_items", "Provide 1–200 distinct items.", 400);
  }
  const rows = await completeWorkSnapshot(repo, workspaceId);
  const byId = new Map(rows.map(row => [row.id, row]));
  const proposed = new Map(byId);
  const workspace = await repo.getWorkspace(workspaceId);
  const warnings = [];
  for (const entry of entries) {
    if (!Object.hasOwn(entry, "parent_id")) throw new McpError("parent_required", "Pass parent_id explicitly, including null to clear.", 400);
    const id = text(entry.item_id);
    const rawParent = text(entry.parent_id);
    const row = byId.get(id);
    const parent = rawParent ? byId.get(rawParent) : null;
    if (!row || isDeleted(row) || (rawParent && !parent)) throw new McpError("not_found", "Item or parent is unavailable.", 404);
    const kind = kindOf(row);
    assertParentLink(kind, parent);
    if (["feature", "subtask"].includes(kind) && !parent) throw new McpError("parent_required", parentMessage(kind), 400);
    if (["pbi", "story", "task"].includes(kind) && kindOf(parent) !== "feature") {
      if (workspace?.orphanPolicy === "block") throw new McpError("feature_required", "This workspace requires a parent Feature.", 409);
      if (workspace?.orphanPolicy === "warn") warnings.push({ item_id: id, code: "feature_recommended" });
    }
    if (parent?.projectId && row.projectId && parent.projectId !== row.projectId) throw new McpError("cross_project_parent", "Parent and item must belong to the same project.", 409);
    proposed.set(id, { ...row, parentId: parent?.id || null });
  }
  const nextRows = [...proposed.values()];
  for (const id of ids) assertNoCycle(nextRows, id, proposed.get(id).parentId);
  const affected = new Set(ids);
  for (const id of ids) for (const child of descendants(nextRows, id)) if (!isDeleted(child)) affected.add(child.id);
  if (affected.size > BULK_LIMIT) throw new McpError("bulk_too_large", "This change would update more than 200 items including descendants.", 413);
  const checked = args.dry_run === true ? byId : new Map((await repo.getItemsByIds([...affected])).map(row => [row.id, row]));
  const patches = [];
  const audits = [];
  for (const id of affected) {
    const current = checked.get(id);
    const previous = byId.get(id);
    if (!current || current.workspaceId !== workspaceId || isDeleted(current)
        || text(current.parentId) !== text(previous.parentId)) throw new McpError("bulk_conflict", "The hierarchy changed. Nothing was applied.", 409);
    const next = { ...current, parentId: proposed.get(id).parentId || null, epicId: null, featureId: null };
    const seen = new Set([id]);
    let parent = proposed.get(next.parentId);
    while (parent && !seen.has(parent.id)) {
      seen.add(parent.id);
      if (kindOf(parent) === "epic" && !next.epicId) next.epicId = parent.id;
      if (kindOf(parent) === "feature" && !next.featureId) next.featureId = parent.id;
      parent = proposed.get(parent.parentId);
    }
    if (args.dry_run !== true) audits.push(prepareWrite(token, current, next, "Parent updated", "bulk_set_parent", now));
    patches.push(defined({ id, parentId: next.parentId, epicId: next.epicId, featureId: next.featureId,
      ...(args.dry_run !== true ? { updatedAt: next.updatedAt, updatedBy: next.updatedBy, statusHistory: next.statusHistory } : {}) }));
  }
  if (args.dry_run !== true) await repo.saveBulkItems(patches, audits);
  return { workspace_id: workspaceId, applied: args.dry_run !== true, dry_run: args.dry_run === true,
    affected_count: patches.length, warnings, results: patches.map(row => ({ item_id: row.id, parent_id: row.parentId, ok: true,
      before: comparable(byId.get(row.id)), after: comparable({ ...byId.get(row.id), ...row }) })) };
}

async function searchItems(repo, token, args) {
  const workspaceId = await requireWorkspace(repo, token, args.workspace_id);
  const query = arg(args, "query") || arg(args, "texto");
  if (!query) throw new McpError("search_required", "query is required.", 400);
  const catalog = await loadCatalog(repo, workspaceId, token.userId);
  const needle = query.toLowerCase();
  const hits = (await workspaceItems(repo, workspaceId)).filter((item) => {
    if (text(item.workspaceId) !== workspaceId || isDeleted(item)) return false;
    const comments = (Array.isArray(item.comments) ? item.comments : []).map((comment) => comment.text || "").join(" ");
    const tags = Array.isArray(item.tags) ? item.tags.join(" ") : "";
    const haystack = `${item.title || ""} ${item.description || ""} ${item.externalId || ""} ${comments} ${tags}`.toLowerCase();
    return haystack.includes(needle);
  });
  const paged = page(hits, args);
  const fields = requestedFields(args);
  return {
    workspace_id: workspaceId,
    workspace_name: catalog.workspaceName,
    items: paged.slice.map((item) => pickFields(publicSummary(item, catalog), fields)),
    next_cursor: paged.next_cursor,
  };
}

async function listProjects(repo, token, args) {
  const workspaceId = await requireWorkspace(repo, token, args.workspace_id);
  const [workspace, projects, rows, directory] = await Promise.all([
    repo.getWorkspace(workspaceId), repo.listProjects(workspaceId), completeWorkSnapshot(repo, workspaceId),
    repo.loadCatalog(workspaceId, token.userId),
  ]);
  const counts = new Map();
  for (const row of rows) {
    if (!row.projectId || isDeleted(row)) continue;
    const count = counts.get(row.projectId) || { open_item_count: 0, closed_item_count: 0 };
    count[isCompleted(row) ? "closed_item_count" : "open_item_count"]++;
    counts.set(row.projectId, count);
  }
  const catalog = buildCatalog([], directory?.members || []);
  catalog.workspaceId = workspaceId;
  return {
    workspace_id: workspaceId,
    workspace_name: workspace?.name || workspaceId,
    projects: projects.flatMap((project) => {
      if (text(project.workspaceId) !== workspaceId) return [];
      const status = catalogProjectStatus(project);
      if (status === "archived" && args.include_archived !== true) return [];
      if (status === "deleted" && args.include_deleted !== true) return [];
      return [{
        id: project.id, name: text(project.name || project.title) || project.id, status,
        ...(counts.get(project.id) || { open_item_count: 0, closed_item_count: 0 }),
        ...projectSharing(project, catalog),
      }];
    }),
  };
}

function projectSharing(project, catalog) {
  const owner = text(project.ownerId || project.userId || project.createdBy);
  const values = [owner];
  for (const key of ["memberIds", "teamMemberIds", "visibleToUserIds", "sharedWithUserIds", "visibleToEmails"]) {
    if (Array.isArray(project[key])) values.push(...project[key]);
  }
  const people = new Map();
  for (const value of values.map(text).filter(Boolean)) {
    const person = catalog.members.find(entry => [entry.id, entry.memberId, entry.email].some(key => key && key.toLowerCase() === value.toLowerCase()));
    const id = person?.id || value;
    people.set(id, { id, name: person?.name || null });
  }
  return { members: [...people.values()], member_count: people.size, is_shared: Boolean(people.size > 1 || project.teamId || project.visibility === "workspace") };
}

async function projectLifecycle(repo, token, args, now, status) {
  requireAdmin(token);
  if (status === "deleted") requireDelete(token);
  const workspaceId = await requireWorkspace(repo, token, args.workspace_id);
  await requireWorkspaceAdmin(repo, token, workspaceId);
  const projectId = text(args.project_id);
  if (!projectId || projectId.includes("/") || projectId === "." || projectId === "..") throw new McpError("invalid_project", "A valid project_id is required.", 400);
  const project = await repo.getProject(projectId);
  if (!project || project.workspaceId !== workspaceId) throw new McpError("not_found", "Project not found in this workspace.", 404);
  const currentStatus = catalogProjectStatus(project);
  if (currentStatus === "deleted" && status === "archived") throw new McpError("deleted", "Restore the project before archiving.", 409);
  const rows = typeof repo.listProjectItems === "function"
    ? await repo.listProjectItems(workspaceId, projectId) : await completeWorkSnapshot(repo, workspaceId);
  if (rows.length >= ITEM_FETCH_CAP) throw new McpError("incomplete_snapshot", "Cannot verify every item in this project.", 409);
  const open = rows.filter(item => item.projectId === projectId && item.workspaceId === workspaceId && !text(item.runWorld) && !isDeleted(item) && !isCompleted(item));
  const result = { workspace_id: workspaceId, project_id: projectId, status, applied: false, open_item_count: open.length };
  if (args.dry_run === true) return { ...result, dry_run: true, can_apply: open.length === 0, blocking_items: open.slice(0, 50).map(deletionPreview) };
  if (open.length) throw Object.assign(new McpError("open_project_items", "Close or move open project items first.", 409), { current: { ...result, blocking_items: open.slice(0, 50).map(deletionPreview) } });
  if (currentStatus === status) return { ...result, applied: true, already_applied: true };
  if (typeof repo.updateProjectLifecycle !== "function") throw new McpError("unavailable", "Project lifecycle storage is unavailable.", 503);
  const at = new Date(now).toISOString();
  await repo.updateProjectLifecycle(projectId, workspaceId, { status, updatedAt: at, previousStatus: project.status || "active",
    ...(status === "deleted" ? { deletedAt: at, purgeAfter: new Date(now + SOFT_DELETE_MS).toISOString() } : { archivedAt: at }) }, (latest, current) => {
    if (catalogProjectStatus(current) !== currentStatus || latest.some(row => row.workspaceId === workspaceId && row.projectId === projectId && !text(row.runWorld) && !isDeleted(row) && !isCompleted(row))) {
      throw new McpError("project_conflict", "Project or open items changed. Preview the operation again.", 409);
    }
  });
  return { ...result, applied: true };
}

async function setHierarchyPolicy(repo, token, args) {
  requireAdmin(token);
  const workspaceId = await requireWorkspace(repo, token, args.workspace_id);
  await requireWorkspaceAdmin(repo, token, workspaceId);
  if (!["allow", "warn", "block"].includes(args.orphan_policy)) throw new McpError("invalid_policy", "Choose allow, warn, or block.", 400);
  if (typeof repo.setHierarchyPolicy !== "function") throw new McpError("unavailable", "Workspace policy storage is not available.", 503);
  await repo.setHierarchyPolicy(workspaceId, args.orphan_policy);
  return { workspace_id: workspaceId, orphan_policy: args.orphan_policy };
}

async function cleanupTagReferences(repo, token, args, now) {
  requireAdmin(token);
  const workspaceId = await requireWorkspace(repo, token, args.workspace_id);
  await requireWorkspaceAdmin(repo, token, workspaceId);
  const [catalog, rows] = await Promise.all([loadCatalog(repo, workspaceId, token.userId), completeWorkSnapshot(repo, workspaceId)]);
  // Do not guess whether a free-text legacy label is a document ID.
  const known = new Set(catalog.tags.map(tag => tag.id));
  const knownCategory = catalog.allCategoryIds;
  const patchFor = (item) => {
    const tagIds = Array.isArray(item.tagIds) ? item.tagIds : [];
    const categoryIds = Array.isArray(item.categoryIds) ? item.categoryIds : [];
    const stale = new Set([...tagIds.filter(id => !known.has(id) && !knownCategory.has(id)), ...categoryIds.filter(id => !knownCategory.has(id))]);
    if (!stale.size) return null;
    return {
      stale: [...stale],
      patch: { tagIds: tagIds.filter(id => !stale.has(id)), categoryIds: categoryIds.filter(id => !stale.has(id)),
        ...(Array.isArray(item.tags) ? { tags: item.tags.filter(value => !stale.has(value)) } : {}) },
    };
  };
  const selected = rows.flatMap(item => patchFor(item) ? [item] : []).sort((a, b) => a.id.localeCompare(b.id))
    .filter(item => !args.after_id || item.id.localeCompare(text(args.after_id)) > 0);
  const group = selected.slice(0, BULK_LIMIT);
  const dryRun = args.dry_run !== false;
  if (!dryRun && group.length) {
    const verified = await repo.getItemsByIds(group.map(row => row.id));
    if (verified.length !== group.length || verified.some(row => row.workspaceId !== workspaceId || text(row.runWorld))) {
      throw new McpError("bulk_conflict", "The items changed; refresh the migration preview.", 409);
    }
    const audits = [];
    const patches = verified.flatMap(row => {
      const update = patchFor(row);
      if (!update) return [];
      const next = { ...row, ...update.patch };
      audits.push(prepareWrite(token, row, next, "Removed dangling tag references", "cleanup_tag_references", now));
      return [{ id: row.id, ...update.patch, updatedAt: next.updatedAt, statusHistory: next.statusHistory }];
    });
    if (patches.length) await repo.saveBulkItems(patches, audits);
  }
  return { workspace_id: workspaceId, dry_run: dryRun, applied: !dryRun,
    results: group.map(row => ({ item_id: row.id, dangling_ids: patchFor(row).stale })),
    next_after_id: selected.length > group.length ? group.at(-1).id : null };
}

async function getProject(repo, token, args) {
  const workspaceId = await requireWorkspace(repo, token, args.workspace_id);
  const catalog = await loadCatalog(repo, workspaceId, token.userId);
  const projectId = arg(args, "project_id") || arg(args, "id");
  if (!projectId) throw new McpError("project_required", "project_id is required.", 400);
  const project = typeof repo.getProject === "function" ? await repo.getProject(projectId) : null;
  if (!project || text(project.workspaceId) !== workspaceId) {
    throw new McpError("not_found", "Project not found in this workspace.", 404);
  }
  return {
    workspace_id: workspaceId,
    workspace_name: catalog.workspaceName,
    project: {
      id: project.id,
      workspace_id: workspaceId,
      workspace_name: catalog.workspaceName,
      name: project.name || project.title || project.id,
      status: catalogProjectStatus(project),
      description: project.description || "",
    },
  };
}

async function duplicateItem(repo, token, args, now) {
  requireWrite(token);
  const sourceId = await requireWorkspace(repo, token, args.workspace_id);
  const targetId = arg(args, "target_workspace_id") || sourceId;
  await requireWorkspace(repo, token, targetId);
  const current = await requireItem(repo, sourceId, args.item_id);
  const targetCatalog = await loadCatalog(repo, targetId, token.userId);
  const kind = kindOf(current);
  if (text(current.clientEntity || current.client)) {
    requireNamed(targetCatalog.clients, current.clientEntity || current.client, "unknown_client", "Client");
  }
  if (text(current.deliveryEntity || current.bpo)) {
    requireNamed(targetCatalog.deliveries, current.deliveryEntity || current.bpo, "unknown_delivery", "Delivery");
  }
  if (text(current.projectId)) {
    requireNamed(targetCatalog.projects, current.projectId, "unknown_project", "Project");
  }
  storedLabels(current, targetCatalog, "tags");
  let parent = null;
  if (targetId === sourceId && text(current.parentId)) {
    const sourceItems = await workspaceItems(repo, sourceId);
    parent = sourceItems.find((item) => item.id === current.parentId) || null;
    if (!parent || isDeleted(parent)) parent = null;
    else assertParentLink(kind, parent);
  }
  const copy = {
    id: createId("task"),
    userId: token.userId,
    createdBy: token.userId,
    ownerId: token.userId,
    workspaceId: targetId,
    title: `${current.title || "Item"} (copy)`.slice(0, 500),
    description: current.description || "",
    status: isDeleted(current) ? "backlog" : (current.status || "backlog"),
    priority: current.priority ?? null,
    dueDate: current.dueDate || null,
    startDate: current.startDate || null,
    workItemType: kind,
    itemType: kind,
    type: kind,
    parentId: null,
    epicId: null,
    featureId: null,
    projectId: current.projectId || null,
    productPhase: current.productPhase || current.roadmapPhase || null,
    clientEntity: current.clientEntity || current.client || null,
    client: current.clientEntity || current.client || null,
    deliveryEntity: current.deliveryEntity || current.bpo || null,
    bpo: current.deliveryEntity || current.bpo || null,
    tags: Array.isArray(current.tags) ? [...current.tags] : [],
    categoryIds: Array.isArray(current.categoryIds) ? [...current.categoryIds] : [],
    checklist: checklistRows(current).map((line) => ({ ...line, id: createId("chk") })),
    attachments: Array.isArray(current.attachments) ? current.attachments : [],
    linkedDocumentIds: Array.isArray(current.linkedDocumentIds) ? [...current.linkedDocumentIds] : [],
    externalId: null,
    comments: [],
    statusHistory: [],
    source: "api",
    deletedAt: null,
    purgeAfter: null,
    createdAt: new Date(now).toISOString(),
  };
  applyParent(copy, parent);
  assertActiveProjectLink(targetCatalog.projects, copy.projectId);
  const saved = await persist(repo, token, {}, copy, `Duplicated from ${current.id}`, "duplicate_item", now);
  const items = await workspaceItems(repo, targetId);
  return {
    workspace_id: targetId,
    workspace_name: targetCatalog.workspaceName,
    item: publicItem(saved, targetCatalog, items),
  };
}

async function restoreItem(repo, token, args, now) {
  requireDelete(token);
  const workspaceId = await requireWorkspace(repo, token, args.workspace_id);
  const current = await requireItem(repo, workspaceId, args.item_id);
  if (!isDeleted(current)) throw new McpError("not_deleted", "This item is not in the trash.", 409);
  const previous = text(current.previousStatus).toLowerCase();
  const status = !previous || previous === "deleted" || previous === "archived" ? "backlog" : previous;
  const next = { ...current, status, previousStatus: null, deletedAt: null, purgeAfter: null };
  const catalog = await loadCatalog(repo, workspaceId, token.userId);
  const saved = await persist(repo, token, current, next, "Restored from trash", "restore_item", now);
  const items = await workspaceItems(repo, workspaceId);
  return {
    workspace_id: workspaceId,
    workspace_name: catalog.workspaceName,
    restored: true,
    item: publicItem(saved, catalog, items),
  };
}

async function addSubtask(repo, token, args, now) {
  const parentId = arg(args, "parent_id") || arg(args, "item_id");
  if (!parentId) throw new McpError("item_required", "parent_id is required.", 400);
  return createItem(repo, token, { ...args, type: "subtask", parent_id: parentId }, now, "add_subtask");
}

async function updateSubtask(repo, token, args, now) {
  requireWrite(token);
  const workspaceId = await requireWorkspace(repo, token, args.workspace_id);
  const current = await requireItem(repo, workspaceId, args.item_id || args.subtask_id);
  if (kindOf(current) !== "subtask") {
    throw new McpError("invalid_type", "That item is not a Sub Task. Use update_item for other types.", 400);
  }
  return updateItem(repo, token, { ...args, item_id: current.id, verbose: true }, now);
}

async function deleteSubtask(repo, token, args, now) {
  requireDelete(token);
  const workspaceId = await requireWorkspace(repo, token, args.workspace_id);
  const current = await requireItem(repo, workspaceId, args.item_id || args.subtask_id);
  if (kindOf(current) !== "subtask") {
    throw new McpError("invalid_type", "That item is not a Sub Task.", 400);
  }
  return deleteItem(repo, token, { ...args, item_id: current.id }, now);
}

async function mutateChecklist(repo, token, args, now, change) {
  requireWrite(token);
  const workspaceId = await requireWorkspace(repo, token, args.workspace_id);
  const current = await requireItem(repo, workspaceId, args.item_id);
  if (isDeleted(current)) throw new McpError("deleted", "This item is in the trash.", 409);
  const lines = checklistRows(current);
  const nextLines = change(lines);
  const next = { ...current, checklist: nextLines };
  const catalog = await loadCatalog(repo, workspaceId, token.userId);
  const saved = await persist(repo, token, current, next, "Checklist updated", "checklist", now);
  const items = await workspaceItems(repo, workspaceId);
  return {
    workspace_id: workspaceId,
    workspace_name: catalog.workspaceName,
    checklist: checklistRows(saved),
    item: publicItem(saved, catalog, items),
  };
}

async function addChecklistLine(repo, token, args, now) {
  const body = text(args.text);
  if (!body) throw new McpError("checklist_required", "text is required.", 400);
  const line = { id: createId("chk"), text: body.slice(0, 500), done: false };
  const result = await mutateChecklist(repo, token, args, now, (lines) => [...lines, line].slice(-200));
  return { ...result, line };
}

async function toggleChecklistLine(repo, token, args, now) {
  const lineId = arg(args, "line_id") || arg(args, "id");
  if (!lineId) throw new McpError("checklist_required", "line_id is required.", 400);
  return mutateChecklist(repo, token, args, now, (lines) => {
    const line = lines.find((row) => row.id === lineId);
    if (!line) throw new McpError("not_found", "Checklist line not found on this item.", 404);
    line.done = args.done == null ? !line.done : args.done === true;
    return lines;
  });
}

async function deleteChecklistLine(repo, token, args, now) {
  const lineId = arg(args, "line_id") || arg(args, "id");
  if (!lineId) throw new McpError("checklist_required", "line_id is required.", 400);
  return mutateChecklist(repo, token, args, now, (lines) => {
    if (!lines.some((row) => row.id === lineId)) {
      throw new McpError("not_found", "Checklist line not found on this item.", 404);
    }
    return lines.filter((row) => row.id !== lineId);
  });
}

async function listComments(repo, token, args) {
  const workspaceId = await requireWorkspace(repo, token, args.workspace_id);
  const item = await requireItem(repo, workspaceId, args.item_id);
  const catalog = await loadCatalog(repo, workspaceId, token.userId);
  return {
    workspace_id: workspaceId,
    workspace_name: catalog.workspaceName,
    item_id: item.id,
    comments: commentRows(item),
  };
}

async function setAssignee(repo, token, args, now) {
  requireWrite(token);
  if (!token.assign) {
    throw new McpError(
      "assign_forbidden",
      "This token cannot assign people. Turn on the assign permission to change an assignee.",
      403,
    );
  }
  const workspaceId = await requireWorkspace(repo, token, args.workspace_id);
  const current = await requireItem(repo, workspaceId, args.item_id);
  if (isDeleted(current)) throw new McpError("deleted", "This item is in the trash.", 409);
  const catalog = await loadCatalog(repo, workspaceId, token.userId);
  const next = { ...current };
  const raw = args.assignee_id ?? args.assigneeId ?? args.assignee;
  if (raw == null || text(raw) === "") {
    next.assigneeId = null;
    next.assignees = [];
  } else {
    const member = resolveAssignee(token, catalog, args);
    next.assigneeId = member.id;
    next.assignees = [member.name];
  }
  const saved = await persist(repo, token, current, next, "", "set_assignee", now);
  const items = await workspaceItems(repo, workspaceId);
  return {
    workspace_id: workspaceId,
    workspace_name: catalog.workspaceName,
    item: publicItem(saved, catalog, items),
  };
}

async function listMembers(repo, token, args) {
  const workspaceId = await requireWorkspace(repo, token, args.workspace_id);
  const catalog = await loadCatalog(repo, workspaceId, token.userId);
  return {
    workspace_id: workspaceId,
    workspace_name: catalog.workspaceName,
    members: catalog.members,
  };
}

function bulkRows(args) {
  const entries = args.items;
  if (!Array.isArray(entries) || entries.length === 0) {
    throw new McpError("bulk_empty", "items must contain at least one row.", 400);
  }
  if (entries.length > BULK_LIMIT) {
    throw new McpError("bulk_too_large", `Bulk calls accept at most ${BULK_LIMIT} items.`, 400);
  }
  return entries;
}

function bulkResult(plans, dryRun) {
  return {
    dry_run: dryRun,
    applied: false,
    results: plans.map((plan) => {
      const copy = { ...plan };
      delete copy.next;
      return copy;
    }),
  };
}

async function bulkMove(repo, token, args, now) {
  requireWrite(token);
  const sourceId = await requireWorkspace(repo, token, args.workspace_id);
  const targetId = await requireWorkspace(repo, token, args.target_workspace_id);
  const rawIds = Array.isArray(args.item_ids)
    ? args.item_ids
    : (Array.isArray(args.items) ? args.items.map((entry) => entry?.item_id || entry) : []);
  if (!rawIds.length) throw new McpError("bulk_empty", "item_ids must contain at least one id.", 400);
  if (rawIds.length > BULK_LIMIT) {
    throw new McpError("bulk_too_large", `Bulk calls accept at most ${BULK_LIMIT} items.`, 400);
  }
  const sourceItems = await workspaceItems(repo, sourceId);
  const catalog = await loadCatalog(repo, sourceId, token.userId);
  const targetCatalog = await loadCatalog(repo, targetId, token.userId);
  const plans = [];
  const selected = new Set(rawIds.map((id) => text(id)));
  for (const itemId of rawIds) {
    try {
      const current = await requireItem(repo, sourceId, itemId);
      const moving = [current, ...descendants(sourceItems, current.id)];
      if (moving.some((row) => row.id !== current.id && selected.has(row.id))) {
        throw new McpError("duplicate_item", "That item is already included through a parent in this batch.", 400);
      }
      for (const row of moving) {
        if (text(row.clientEntity || row.client)) {
          requireNamed(targetCatalog.clients, row.clientEntity || row.client, "unknown_client", "Client");
        }
        if (text(row.deliveryEntity || row.bpo)) {
          requireNamed(targetCatalog.deliveries, row.deliveryEntity || row.bpo, "unknown_delivery", "Delivery");
        }
        storedLabels(row, targetCatalog, "tags");
      }
      plans.push({
        item_id: current.id,
        ok: true,
        moved: moving.map((row) => row.id),
        before: { workspace_id: sourceId, workspace_name: catalog.workspaceName },
        after: { workspace_id: targetId, workspace_name: targetCatalog.workspaceName },
      });
    } catch (error) {
      plans.push({
        item_id: text(itemId),
        ok: false,
        code: error.code || "tool_error",
        message: error.message,
      });
    }
  }
  const dryRun = args.dry_run === true;
  if (dryRun || plans.some((plan) => !plan.ok)) {
    return {
      workspace_id: sourceId,
      workspace_name: catalog.workspaceName,
      target_workspace_id: targetId,
      ...bulkResult(plans, dryRun),
    };
  }
  const moved = [];
  for (const plan of plans) {
    const result = await moveItem(repo, token, {
      workspace_id: sourceId,
      item_id: plan.item_id,
      target_workspace_id: targetId,
      target_parent_id: args.target_parent_id,
    }, now);
    moved.push(...result.moved);
  }
  return {
    workspace_id: targetId,
    workspace_name: targetCatalog.workspaceName,
    dry_run: false,
    applied: true,
    moved,
    results: plans.map((plan) => ({ item_id: plan.item_id, ok: true, before: plan.before, after: plan.after, moved: plan.moved })),
  };
}

const OPTION_GROUPS = {
  create_client_option: "client_entity",
  create_delivery_option: "delivery_entity",
  create_tag: "tag",
};

async function createCatalogOption(repo, token, args, now, group) {
  requireAdmin(token);
  const workspaceId = await requireWorkspace(repo, token, args.workspace_id);
  const name = text(args.name || args.title);
  if (!name || name.length > 100) throw new McpError("invalid_name", "Name is required and must be 100 characters or less.", 400);
  const catalog = await loadCatalog(repo, workspaceId, token.userId);
  const list = group === "client_entity" ? catalog.clients : group === "delivery_entity" ? catalog.deliveries : catalog.tags;
  const existing = matchNamed(list, name);
  if (existing) {
    return { workspace_id: workspaceId, workspace_name: catalog.workspaceName, created: false, option: existing };
  }
  if (typeof repo.saveCategory !== "function") {
    throw new McpError("unavailable", "Catalog storage is unavailable.", 503);
  }
  const colors = { client_entity: "#4b6988", delivery_entity: "#315f46", tag: "#7b5ea7" };
  const record = {
    id: createId("cat"),
    name,
    group,
    color: colors[group],
    workspaceId,
    userId: token.userId,
    createdBy: token.userId,
    createdAt: new Date(now).toISOString(),
    updatedAt: new Date(now).toISOString(),
  };
  await repo.saveCategory(record);
  await repo.writeAudit({
    id: createId("aud"),
    action: "catalog.create",
    tokenId: token.id,
    tokenName: token.name,
    userId: token.userId,
    workspaceId,
    at: record.createdAt,
    before: null,
    after: { id: record.id, name, group },
  });
  return {
    workspace_id: workspaceId,
    workspace_name: catalog.workspaceName,
    created: true,
    option: { id: record.id, name },
  };
}

const VIEW_PRESETS = {
  hoy: { name: "Hoy", filters: [{ columnId: "due", op: "today" }] },
  solo_yo: { name: "Solo yo", filters: [{ columnId: "assignee", op: "me" }] },
  esperando_a_terceros: { name: "Esperando a terceros", filters: [{ columnId: "status", op: "eq", value: "blocked" }] },
  sin_dueno_ni_fecha: {
    name: "Sin dueño ni fecha",
    filters: [{ columnId: "assignee", op: "empty" }, { columnId: "due", op: "empty" }],
  },
  vencidos: { name: "Vencidos", filters: [{ columnId: "due", op: "overdue" }] },
};

function publicView(view) {
  return {
    id: view.id,
    workspace_id: view.workspaceId,
    name: view.name || "",
    scope: view.scope || "personal",
    surface: view.surface || "my-work",
    filters: view.filters || [],
    sort: view.sort || [],
    owner_id: view.ownerId || "",
  };
}

async function listViews(repo, token, args) {
  const workspaceId = await requireWorkspace(repo, token, args.workspace_id);
  const catalog = await loadCatalog(repo, workspaceId, token.userId);
  const rows = typeof repo.listViews === "function" ? await repo.listViews(workspaceId, token.userId) : [];
  const views = (rows || []).filter((view) => {
    if (text(view.workspaceId) !== workspaceId) return false;
    if (view.scope === "team") return true;
    return text(view.ownerId) === token.userId;
  }).map(publicView);
  return { workspace_id: workspaceId, workspace_name: catalog.workspaceName, views };
}

async function createView(repo, token, args, now) {
  requireWrite(token);
  const workspaceId = await requireWorkspace(repo, token, args.workspace_id);
  const catalog = await loadCatalog(repo, workspaceId, token.userId);
  const presetKey = text(args.preset).toLowerCase().replace(/[\s-]+/g, "_");
  const preset = VIEW_PRESETS[presetKey] || null;
  const name = text(args.name) || preset?.name || "";
  if (!name || name.length > 80) throw new McpError("invalid_name", "Give the view a name up to 80 characters.", 400);
  if (typeof repo.saveView !== "function") throw new McpError("unavailable", "View storage is unavailable.", 503);
  const filters = args.filters != null || args.filtros != null
    ? (Array.isArray(args.filters || args.filtros) ? (args.filters || args.filtros) : [args.filters || args.filtros])
    : (preset?.filters || []);
  const sortRaw = args.sort != null ? args.sort : args.orden;
  const sort = sortRaw == null ? [] : (Array.isArray(sortRaw) ? sortRaw : [sortRaw]);
  const stamp = new Date(now).toISOString();
  const record = {
    id: createId("view"),
    workspaceId,
    surface: text(args.surface) || "my-work",
    name,
    scope: "personal",
    ownerId: token.userId,
    layout: "list",
    columns: [{ id: "title" }],
    quickActions: [],
    filters,
    sort,
    groupBy: null,
    density: "compact",
    createdAt: stamp,
    updatedAt: stamp,
  };
  await repo.saveView(record);
  return {
    workspace_id: workspaceId,
    workspace_name: catalog.workspaceName,
    view: publicView(record),
  };
}

const TOOL_RUNNERS = {
  list_workspaces: listWorkspaces,
  list_items: listItems,
  get_item: getItem,
  get_hierarchy: getHierarchy,
  list_fields: listFields,
  search: searchItems,
  list_projects: listProjects,
  archive_project: (repo, token, args, now) => projectLifecycle(repo, token, args, now, "archived"),
  delete_project: (repo, token, args, now) => projectLifecycle(repo, token, args, now, "deleted"),
  get_project: getProject,
  create_item: createItem,
  update_item: updateItem,
  set_parent: setParent,
  bulk_set_parent: bulkSetParent,
  set_hierarchy_policy: setHierarchyPolicy,
  change_type: changeType,
  move_item_to_workspace: moveItem,
  duplicate_item: duplicateItem,
  delete_item: deleteItem,
  bulk_delete: bulkDelete,
  cleanup_tag_references: cleanupTagReferences,
  restore_item: restoreItem,
  add_subtask: addSubtask,
  update_subtask: updateSubtask,
  delete_subtask: deleteSubtask,
  add_checklist_line: addChecklistLine,
  toggle_checklist_line: toggleChecklistLine,
  delete_checklist_line: deleteChecklistLine,
  add_comment: addComment,
  list_comments: listComments,
  set_assignee: setAssignee,
  list_members: listMembers,
  bulk_update: bulkUpdate,
  bulk_move_to_workspace: bulkMove,
  create_client_option: (repo, token, args, now) => createCatalogOption(repo, token, args, now, OPTION_GROUPS.create_client_option),
  create_delivery_option: (repo, token, args, now) => createCatalogOption(repo, token, args, now, OPTION_GROUPS.create_delivery_option),
  create_tag: (repo, token, args, now) => createCatalogOption(repo, token, args, now, OPTION_GROUPS.create_tag),
  list_views: listViews,
  create_view: createView,
};

const workspaceProp = {
  workspace_id: { type: "string", description: "Workspace this call is allowed to touch. Required. Never inferred." },
};
const verboseProp = { type: "boolean", default: false, description: "Return the legacy full response instead of a compact result." };
const startDateProp = { type: "string", format: "date", description: "Start date (YYYY-MM-DD), on or before due_date." };
const commonItemProps = {
  title: { type: "string" },
  description: { type: "string" },
  client: { type: "string" },
  delivery: { type: "string" },
  tags: { type: "array", items: { type: "string" } },
  start_date: startDateProp,
  due_date: { type: "string" },
  priority: {},
  status: { type: "string" },
  project_id: { type: ["string", "null"], description: "Set a live project ID, or use null or an empty string to unlink." },
  external_id: { type: "string", description: "Source id. A live item with the same external_id in this workspace is returned instead of creating another." },
  assignee: { type: "string" },
};

function schema(properties, required) {
  return { type: "object", properties, required, additionalProperties: false };
}

export const MCP_TOOLS = [
  {
    name: "list_workspaces",
    description: "List workspaces this token may access. Does not accept or infer a workspace.",
    inputSchema: schema({}, []),
  },
  {
    name: "list_items",
    description: "List work items in one workspace. Does not depend on the signed-in assignee. Filters combine with AND. Done and Cancelled stay hidden unless incluir_completados is true or status asks for them. Deleted items stay hidden unless status is deleted.",
    inputSchema: schema({
      ...workspaceProp,
      type: { type: "string", enum: ITEM_TYPES },
      parent_id: { type: "string" },
      sin_padre: { type: "boolean" },
      project_id: { type: "string" },
      status: { type: "string", description: "Includes done and cancelled." },
      assignee: { type: "string", description: "Member id or name. Does not change assignment." },
      client: { type: "string" },
      delivery: { type: "string" },
      tag: { type: "string" },
      tags: { type: "array", items: { type: "string" } },
      priority: { type: "string" },
      due_before: { type: "string" },
      due_after: { type: "string" },
      vencidos: { type: "boolean" },
      texto: { type: "string" },
      incluir_completados: { type: "boolean" },
      fields: { type: "array", items: { type: "string" } },
      cursor: { type: "string" },
      limit: { type: "integer", minimum: 1, maximum: LIST_PAGE_LIMIT },
    }, ["workspace_id"]),
  },
  {
    name: "get_item",
    description: "Read one item: exact type (pbi, story, and task share the label PBI/Task), parent, Epic > Feature > PBI chain, children, sub tasks, checklist, comments, attachments, and history. fields limits the keys. workspace_id and workspace_name always stay.",
    inputSchema: schema({
      ...workspaceProp,
      item_id: { type: "string" },
      fields: { type: "array", items: { type: "string" } },
    }, ["workspace_id", "item_id"]),
  },
  {
    name: "get_hierarchy",
    description: "Return the Epic, Feature, PBI, and Sub Task tree for one workspace.",
    inputSchema: schema(workspaceProp, ["workspace_id"]),
  },
  {
    name: "list_fields",
    description: "Valid clients, deliveries, projects, tags, statuses, priorities, types, product phases, and members. Unknown values are rejected with that list. New options require the admin permission.",
    inputSchema: schema(workspaceProp, ["workspace_id"]),
  },
  {
    name: "create_item",
    description: "Create an item with optional start_date (YYYY-MM-DD) and due_date. external_id is idempotent inside the workspace. Assignee changes require assign. Returns a compact result by default.",
    inputSchema: schema({
      ...workspaceProp,
      type: { type: "string", enum: ITEM_TYPES },
      ...commonItemProps,
      parent_id: { type: "string" },
      project: { type: "string" },
      product_phase: { type: "string", enum: PRODUCT_PHASES },
      verbose: verboseProp,
    }, ["workspace_id", "type", "title"]),
  },
  {
    name: "update_item",
    description: "Patch fields on one item. Omitted fields stay as they are. Parent, type, and workspace use their own tools.",
    inputSchema: schema({
      ...workspaceProp,
      item_id: { type: "string" },
      title: { type: "string" },
      description: { type: "string" },
      client: { type: "string" },
      delivery: { type: "string" },
      tags: { type: "array", items: { type: "string" } },
      due_date: { type: "string" },
      start_date: { type: "string" },
      priority: {},
      status: { type: "string" },
      project: { type: "string" },
      project_id: { type: "string" },
      product_phase: { type: "string", enum: PRODUCT_PHASES },
      external_id: { type: "string" },
      assignee: { type: "string" },
      verbose: verboseProp,
    }, ["workspace_id", "item_id"]),
  },
  {
    name: "set_parent",
    description: "Move an item under a parent. Feature only under Epic. PBI, story, and task only under Feature. Sub Task, Bug, and Issue only under a PBI/Task. parent_id null detaches it.",
    inputSchema: schema({
      ...workspaceProp,
      item_id: { type: "string" },
      parent_id: { type: "string" },
    }, ["workspace_id", "item_id"]),
  },
  {
    name: "change_type",
    description: "Change Epic, Feature, PBI, or Sub Task. Fails when the parent or children would break the hierarchy.",
    inputSchema: schema({
      ...workspaceProp,
      item_id: { type: "string" },
      type: { type: "string", enum: ITEM_TYPES },
    }, ["workspace_id", "item_id", "type"]),
  },
  {
    name: "move_item_to_workspace",
    description: "Move an item with its children, comments, and history to another workspace on this token. Optional target_parent_id must already live in the target and satisfy the hierarchy. Client, delivery, tags, and project must already exist there.",
    inputSchema: schema({
      ...workspaceProp,
      item_id: { type: "string" },
      target_workspace_id: { type: "string" },
      target_parent_id: { type: "string" },
    }, ["workspace_id", "item_id", "target_workspace_id"]),
  },
  {
    name: "add_comment",
    description: "Append a comment attributed to this API token.",
    inputSchema: schema({
      ...workspaceProp,
      item_id: { type: "string" },
      text: { type: "string" },
    }, ["workspace_id", "item_id", "text"]),
  },
  {
    name: "bulk_update",
    description: `Update at most ${BULK_LIMIT} items in one atomic commit. Each row needs item_id (id is an alias). dry_run writes nothing; use verbose for diffs. Any invalid row rejects the whole batch. Send fewer rows if the batch payload is too large.`,
    inputSchema: schema({
      ...workspaceProp,
      dry_run: { type: "boolean" },
      continue_on_error: { type: "boolean", default: false, description: "Commit valid rows even if another row fails validation." },
      verbose: verboseProp,
      items: { type: "array", items: { type: "object" } },
    }, ["workspace_id", "items"]),
  },
  {
    name: "delete_item",
    description: "Soft-delete an item for 30 days. Requires delete permission. Use cascade for up to 200 items in one atomic commit. Repeating a confirmed deletion is safe. Send verbose:true for full item details.",
    inputSchema: schema({
      ...workspaceProp,
      item_id: { type: "string" },
      cascade: { type: "boolean" },
      dry_run: { type: "boolean" },
      verbose: verboseProp,
    }, ["workspace_id", "item_id"]),
  },
  {
    name: "bulk_delete",
    description: "Atomically soft-delete up to 200 items, including cascaded children. Preview blocking children with dry_run.",
    inputSchema: schema({ ...workspaceProp, item_ids: { type: "array", items: { type: "string" }, maxItems: BULK_LIMIT }, cascade: { type: "boolean" }, dry_run: { type: "boolean" } }, ["workspace_id", "item_ids"]),
  },
  {
    name: "bulk_set_parent",
    description: "Validate and update parent links for multiple items in one commit. Send null to clear a link.",
    inputSchema: schema({ ...workspaceProp, dry_run: { type: "boolean" }, items: { type: "array", items: schema({ item_id: { type: "string" }, parent_id: { type: ["string", "null"] } }, ["item_id", "parent_id"]) } }, ["workspace_id", "items"]),
  },
  {
    name: "set_hierarchy_policy",
    description: "Admin only. Let MCP allow, warn about, or block new PBIs/tasks without a parent Feature. Does not change existing items.",
    inputSchema: schema({ ...workspaceProp, orphan_policy: { type: "string", enum: ["allow", "warn", "block"] } }, ["workspace_id", "orphan_policy"]),
  },
  ...["archive_project", "delete_project"].map(name => ({
    name, description: "Change project lifecycle only if no open items remain. Delete is recoverable, never permanent. Admin permission required.",
    inputSchema: schema({ ...workspaceProp, project_id: { type: "string" }, dry_run: { type: "boolean" } }, ["workspace_id", "project_id"]),
  })),
  {
    name: "cleanup_tag_references", description: "Preview a bounded repair of obsolete tag IDs. Explicit dry_run:false applies one page; never deletes items.",
    inputSchema: schema({ ...workspaceProp, dry_run: { type: "boolean", default: true }, after_id: { type: "string" } }, ["workspace_id"]),
  },
  {
    name: "search",
    description: "Search title, description, external id, comments, and tags inside one workspace. Does not search other workspaces.",
    inputSchema: schema({
      ...workspaceProp,
      query: { type: "string" },
      fields: { type: "array", items: { type: "string" } },
      cursor: { type: "string" },
      limit: { type: "integer", minimum: 1, maximum: 100 },
    }, ["workspace_id", "query"]),
  },
  {
    name: "list_projects",
    description: "Projects and their lifecycle status in one workspace. Archived and deleted projects are hidden unless requested.",
    inputSchema: schema({
      ...workspaceProp,
      include_archived: { type: "boolean" },
      include_deleted: { type: "boolean" },
    }, ["workspace_id"]),
  },
  {
    name: "get_project",
    description: "One project in the given workspace.",
    inputSchema: schema({ ...workspaceProp, project_id: { type: "string" } }, ["workspace_id", "project_id"]),
  },
  {
    name: "duplicate_item",
    description: "Copy one item. Children, comments, history, and external_id are not copied. Optional target_workspace_id must be on the token.",
    inputSchema: schema({
      ...workspaceProp,
      item_id: { type: "string" },
      target_workspace_id: { type: "string" },
    }, ["workspace_id", "item_id"]),
  },
  {
    name: "restore_item",
    description: "Restore a soft-deleted item. Requires the delete permission.",
    inputSchema: schema({ ...workspaceProp, item_id: { type: "string" } }, ["workspace_id", "item_id"]),
  },
  {
    name: "add_subtask",
    description: "Create a Sub Task under a PBI, story, or task. Uses the same fields and external_id idempotency as create_item. This is a child item, not a checklist line.",
    inputSchema: schema({
      ...workspaceProp,
      parent_id: { type: "string" },
      ...commonItemProps,
      verbose: verboseProp,
    }, ["workspace_id", "parent_id", "title"]),
  },
  {
    name: "update_subtask",
    description: "Patch a Sub Task. Refuses items that are not subtasks.",
    inputSchema: schema({
      ...workspaceProp,
      item_id: { type: "string" },
      title: { type: "string" },
      description: { type: "string" },
      due_date: { type: "string" },
      status: { type: "string" },
      priority: {},
    }, ["workspace_id", "item_id"]),
  },
  {
    name: "delete_subtask",
    description: "Soft-delete a Sub Task. Requires the delete permission.",
    inputSchema: schema({ ...workspaceProp, item_id: { type: "string" } }, ["workspace_id", "item_id"]),
  },
  {
    name: "add_checklist_line",
    description: "Add a checklist line on the item. This is not a Sub Task.",
    inputSchema: schema({ ...workspaceProp, item_id: { type: "string" }, text: { type: "string" } }, ["workspace_id", "item_id", "text"]),
  },
  {
    name: "toggle_checklist_line",
    description: "Check or uncheck a checklist line.",
    inputSchema: schema({
      ...workspaceProp,
      item_id: { type: "string" },
      line_id: { type: "string" },
      done: { type: "boolean" },
    }, ["workspace_id", "item_id", "line_id"]),
  },
  {
    name: "delete_checklist_line",
    description: "Remove a checklist line. Does not delete a Sub Task.",
    inputSchema: schema({ ...workspaceProp, item_id: { type: "string" }, line_id: { type: "string" } }, ["workspace_id", "item_id", "line_id"]),
  },
  {
    name: "list_comments",
    description: "Comments on one item.",
    inputSchema: schema({ ...workspaceProp, item_id: { type: "string" } }, ["workspace_id", "item_id"]),
  },
  {
    name: "set_assignee",
    description: "Set or clear the assignee. Requires the assign permission, which is off by default. Empty assignee clears it.",
    inputSchema: schema({
      ...workspaceProp,
      item_id: { type: "string" },
      assignee: { type: "string" },
    }, ["workspace_id", "item_id"]),
  },
  {
    name: "list_members",
    description: "Members of one workspace. Available to every token, including read-only.",
    inputSchema: schema(workspaceProp, ["workspace_id"]),
  },
  {
    name: "bulk_move_to_workspace",
    description: "Move up to 200 items, with their children, to another workspace on this token. dry_run writes nothing.",
    inputSchema: schema({
      ...workspaceProp,
      target_workspace_id: { type: "string" },
      target_parent_id: { type: "string" },
      item_ids: { type: "array", items: { type: "string" } },
      dry_run: { type: "boolean" },
    }, ["workspace_id", "target_workspace_id", "item_ids"]),
  },
  {
    name: "create_client_option",
    description: "Create a client. Requires the admin permission. Without it, unknown clients are an error that lists the valid ones.",
    inputSchema: schema({ ...workspaceProp, name: { type: "string" } }, ["workspace_id", "name"]),
  },
  {
    name: "create_delivery_option",
    description: "Create a delivery. Requires the admin permission.",
    inputSchema: schema({ ...workspaceProp, name: { type: "string" } }, ["workspace_id", "name"]),
  },
  {
    name: "create_tag",
    description: "Create a tag. Requires the admin permission.",
    inputSchema: schema({ ...workspaceProp, name: { type: "string" } }, ["workspace_id", "name"]),
  },
  {
    name: "list_views",
    description: "Personal and team saved views for this workspace.",
    inputSchema: schema(workspaceProp, ["workspace_id"]),
  },
  {
    name: "create_view",
    description: "Save a personal My Work view. Pass filters and sort, or preset: hoy, solo_yo, esperando_a_terceros, sin_dueno_ni_fecha, vencidos.",
    inputSchema: schema({
      ...workspaceProp,
      name: { type: "string" },
      preset: { type: "string" },
      filters: { type: "array", items: { type: "object" } },
      sort: { type: "array", items: { type: "object" } },
    }, ["workspace_id"]),
  },
];

const RETRY_SAFE_TOOLS = new Set(["create_item", "add_subtask", "update_item", "add_comment", "set_parent", "bulk_update", "delete_item", "bulk_delete", "bulk_set_parent", "archive_project", "delete_project", "set_hierarchy_policy", "cleanup_tag_references"]);

function orderedJson(value) {
  if (Array.isArray(value)) return value.map(orderedJson);
  return value && typeof value === "object"
    ? Object.fromEntries(Object.keys(value).sort().map(key => [key, orderedJson(value[key])]))
    : value;
}

export async function executeTool(repo, token, name, args = {}, now = Date.now()) {
  if (!Object.hasOwn(args, "idempotency_key")) return executeToolInternal(repo, token, name, args, now);
  const { idempotency_key: key, ...input } = args;
  if (!RETRY_SAFE_TOOLS.has(name) || typeof key !== "string" || !/^[\w.:@-]{1,128}$/.test(key)) {
    throw new McpError("invalid_idempotency_key", "Use a 1–128 character idempotency key on a supported write tool.", 400);
  }
  if (input.dry_run === true) return executeToolInternal(repo, token, name, input, now);
  requireWrite(token);
  const workspaceId = await requireWorkspace(repo, token, input.workspace_id);
  if (typeof repo.reserveReceipt !== "function") throw new McpError("idempotency_unavailable", "This server does not have idempotency storage.", 503);
  const id = await sha256Hex(JSON.stringify([token.id, workspaceId, name, key]));
  const fingerprint = await sha256Hex(JSON.stringify(orderedJson(input)));
  if (!await repo.reserveReceipt(id, fingerprint)) {
    const receipt = await repo.readReceipt(id);
    if (receipt && receipt.fingerprint !== fingerprint) throw new McpError("idempotency_conflict", "This key was used for different request arguments.", 409);
    if (receipt?.state === "complete") return receipt.result ? JSON.parse(receipt.result) : { idempotent_replay: true, result_available: false };
    if (receipt?.state === "rejected") throw new McpError(receipt.code, receipt.message, receipt.status);
    throw new McpError("idempotency_pending", "This request is pending or its outcome could not be confirmed. Check the affected records; do not use a new key to retry.", 409);
  }
  let result;
  try {
    result = await executeToolInternal(repo, token, name, input, now);
  } catch (error) {
    if (error instanceof McpError && error.status >= 400 && error.status < 500) {
      await repo.finishReceipt(id, { state: "rejected", code: error.code, message: error.message, status: error.status });
    }
    throw error;
  }
  const serialized = JSON.stringify(result);
  await repo.finishReceipt(id, { state: "complete", result: new TextEncoder().encode(serialized).byteLength <= 400000 ? serialized : "" });
  return result;
}

async function executeToolInternal(repo, token, name, args, now) {
  if (hasRunDelegation(token) && name !== "list_workspaces") {
    await requireWorkspace(repo,token,args?.workspace_id);
    if(name==="get_readiness")return runReadiness(repo,token,args||{},now);
    if(RUN_WORKFLOW_NAMES.includes(name))return executeRunWorkflow(repo,token,name,args||{},now);
    if (RUN_TOOL_NAMES.includes(name)) {
      const result=await executeRunTool(repo,token,name,args||{});
      if(name==="get_caps"||!args?.queue||args.queue==="decide") {
        const {proposals}=await executeRunWorkflow(repo,token,"list_proposals",args||{},now);
        result.pending_proposals=proposals;
        if(name==="get_caps")result.counts.decide+=proposals.length;
      }
      return result;
    }
    if (["create_item","update_item","add_comment"].includes(name)) return mutateRunItem(repo,token,name,args||{},now);
    throw new McpError("run_tool_unavailable", "This private Run delegation cannot use that tool. Call get_readiness for missing capabilities.",403);
  }
  const run = Object.hasOwn(TOOL_RUNNERS, name) ? TOOL_RUNNERS[name] : undefined;
  if (!run) throw new McpError("unknown_tool", `Unknown tool: ${name}`, 404);
  if (name !== "list_workspaces") {
    await requireWorkspace(repo, token, args?.workspace_id);
  }
  const data = await run(repo, token, args || {}, now);
  if (data && typeof data === "object" && !Array.isArray(data)) {
    const workspaceId = data.workspace_id || data.item?.workspace_id;
    if (workspaceId && (data.workspace_id == null || data.workspace_name == null)) {
      const workspace = await repo.getWorkspace(workspaceId);
      if (data.workspace_id == null) data.workspace_id = workspaceId;
      if (data.workspace_name == null) data.workspace_name = workspace?.name || workspaceId;
    }
  }
  return data;
}

function bearer(authorization) {
  const header = text(authorization);
  const match = header.match(/^Bearer\s+(\S+)$/i);
  return match ? match[1] : "";
}

export async function authenticateMcp(repo, authorization, now = Date.now()) {
  const secret = bearer(authorization);
  if (!secret) throw new McpError("unauthorized", "Send the API token in Authorization: Bearer.", 401);
  const hash = await sha256Hex(secret);
  const token = await repo.getTokenByHash(hash);
  if (!token || token.tokenHash !== hash) {
    throw new McpError("invalid_token", "This API token is not valid.", 401);
  }
  if (token.revokedAt) throw new McpError("token_revoked", "This API token was revoked.", 401);
  if (token.expiresAt && Date.parse(token.expiresAt) <= now) {
    throw new McpError("token_expired", "This API token has expired.", 401);
  }
  const start = Number(token.rateWindowStart || 0);
  const count = Number(token.rateCount || 0);
  let patch;
  if (!start || now - start >= RATE_WINDOW_MS) {
    patch = { rateWindowStart: now, rateCount: 1, lastUsedAt: new Date(now).toISOString() };
  } else if (count >= RATE_LIMIT) {
    throw new McpError("rate_limited", `This token is limited to ${RATE_LIMIT} requests per minute.`, 429);
  } else {
    patch = { rateWindowStart: start, rateCount: count + 1, lastUsedAt: new Date(now).toISOString() };
  }
  await repo.patchToken(token.id, patch);
  const remaining = RATE_LIMIT - patch.rateCount;
  return { token: { ...token, ...patch }, remaining };
}

function rpcError(id, code, message, data) {
  return { jsonrpc: "2.0", id: id ?? null, error: { code, message, data } };
}

function wantsSse(accept) {
  return text(accept).includes("text/event-stream");
}

function pack(status, payload, accept, extra = {}) {
  const headers = {
    "mcp-protocol-version": MCP_PROTOCOL_VERSION,
    "cache-control": "no-store",
    ...extra,
  };
  if (payload == null) return { status, headers, body: "" };
  if (wantsSse(accept) && status === 200) {
    headers["content-type"] = "text/event-stream";
    return {
      status,
      headers,
      body: `event: message\ndata: ${JSON.stringify(payload)}\n\n`,
    };
  }
  headers["content-type"] = "application/json; charset=utf-8";
  return { status, headers, body: JSON.stringify(payload) };
}

function requestFailure(error) {
  if (error instanceof McpError) return { code: error.code, message: error.message, status: error.status };
  if (Number.isInteger(error?.status) && error.status >= 400 && error.status < 500
      && typeof error.code === "string" && typeof error.message === "string") {
    return { code: error.code, message: error.message, status: error.status };
  }
  if (error?.name === "TimeoutError" || error?.name === "AbortError" || [429, 502, 503, 504].includes(error?.upstreamStatus)) {
    return { code: "storage_unavailable", message: "Certo storage is temporarily unavailable. Retry shortly.", status: 503 };
  }
  return { code: "internal", message: "Certo could not complete the request. Check the item before retrying a write.", status: 500 };
}

function logTool({ name, args, token, started, failure }) {
  const known = MCP_TOOLS.some(tool => tool.name === name)
    || RUN_TOOL_NAMES.includes(name) || RUN_WORKFLOW_NAMES.includes(name) || name === "get_readiness";
  const workspace = args?.workspace_id;
  const workspaceId = typeof workspace === "string" && /^[\w-]{1,128}$/.test(workspace)
    && !workspace.startsWith("cw_mcp_") && token?.workspaceIds?.includes(workspace) ? workspace : null;
  // Never send raw exception messages: validation and upstream errors can echo input.
  const code = failure ? String(failure.code || "internal") : null;
  const safeCode = code && /^[a-z_]{1,50}$/.test(code) ? code : failure ? "internal" : null;
  const errorMessage = !failure ? null : failure.status >= 500 ? "Tool or storage request failed."
    : failure.status === 429 ? "Token rate limit reached." : "Tool request rejected.";
  console.info(JSON.stringify({
    event: "certo_mcp_tool", tool: known ? name : "unknown", workspace_id: workspaceId,
    duration_ms: Math.max(0, Math.round(performance.now() - started)),
    result: failure ? "error" : "ok", error_code: safeCode, error_message: errorMessage,
    status: failure?.status || 200,
  }));
}

async function dispatchMethod(repo, token, message, now) {
  const method = message.method;
  if (method === "initialize") {
    const requested = message.params?.protocolVersion;
    // MCP lifecycle: echo a supported request, otherwise offer our latest version.
    // The client decides whether it can use the negotiated version. New clients
    // must not receive an HTTP 400 merely for advertising a newer protocol.
    return {
      protocolVersion: SUPPORTED_PROTOCOL_VERSIONS.includes(requested) ? requested : MCP_PROTOCOL_VERSION,
      capabilities: { tools: { listChanged: false } },
      serverInfo: { name: "Certo Work", version: "1.0.0" },
      instructions: "Pass workspace_id on every tool except list_workspaces. Never infer the workspace. Item reads include workspace_id and workspace_name. Write tools default to compact results; use verbose:true for full details. Do not invent clients, deliveries, tags, or projects unless the token has admin.",
    };
  }
  if (method === "ping") return {};
  if (method === "tools/list") {
    const withRetryKey = tool => RETRY_SAFE_TOOLS.has(tool.name) ? { ...tool, inputSchema: { ...tool.inputSchema,
      properties: { ...tool.inputSchema.properties, idempotency_key: { type: "string", maxLength: 128 } } } } : tool;
    if (!hasRunDelegation(token)) return {tools:MCP_TOOLS.map(withRetryKey)};
    const fields=Object.fromEntries(["lane","decision","epic","feature","context","deliverable","doneWhen","done_when","nextStep","next_step","source","owner","dueDate","due_date","outcome","evidence_source_id"].map(key=>[key,{type:"string"}]));
    const tools=MCP_TOOLS.filter(tool=>["list_workspaces","create_item","update_item","add_comment"].includes(tool.name)).map(tool=> tool.name==="list_workspaces" ? tool : ({...tool,description:`Private Run ${tool.name}. Completion requires evidence; no delete or access changes. Existing title/priority changes must use propose_decision for human approval.`,inputSchema:{type:"object",properties:{workspace_id:{type:"string"},item_id:{type:"string"},title:{type:"string"},external_id:{type:"string"},priority:{type:"string",enum:["P1","P2","P3","P4"]},comment:{type:"string"},...fields,dry_run:{type:"boolean"}},required:tool.name==="create_item"?["workspace_id","title","external_id","lane","decision","epic","context","deliverable","doneWhen","nextStep","source"]:["workspace_id","item_id"],additionalProperties:false}}));
    return {tools:[...tools.map(withRetryKey),...RUN_TOOLS,...RUN_WORKFLOW_TOOLS]};
  }
  if (method === "tools/call") {
    const name = text(message.params?.name);
    const args = message.params?.arguments || {};
    try {
      const data = await executeTool(repo, token, name, args, now);
      return {
        content: [{ type: "text", text: JSON.stringify(data) }],
        structuredContent: data,
        isError: false,
      };
    } catch (error) {
      const failure = requestFailure(error);
      const body = {
        ...failure,
        ...(failure.status < 500 && error.current ? {current:error.current} : {}),
      };
      return {
        content: [{ type: "text", text: JSON.stringify(body) }],
        structuredContent: body,
        isError: true,
      };
    }
  }
  throw new McpError("method_not_found", `Unknown method: ${method}`, 404);
}

export async function handleMcpHttp({ repo, method, authorization, accept, body, now = Date.now() }) {
  const started = performance.now();
  const verb = text(method).toUpperCase();
  if (verb === "OPTIONS") return { status: 204, headers: { allow: "POST, OPTIONS" }, body: "" };
  if (verb === "GET" || verb === "DELETE") {
    return pack(405, {
      code: "method_not_allowed",
      message: "Send JSON-RPC with POST. This server does not keep a server-initiated stream.",
    }, "application/json", { allow: "POST, OPTIONS" });
  }
  if (verb !== "POST") {
    return pack(405, { code: "method_not_allowed", message: "Use POST." }, accept, { allow: "POST, OPTIONS" });
  }
  if (Array.isArray(body)) {
    return pack(400, { code: "invalid_request", message: "JSON-RPC batches are not accepted." }, accept);
  }
  let session;
  try {
    session = await authenticateMcp(repo, authorization, now);
  } catch (error) {
    const failure = requestFailure(error);
    const { status, code, message } = failure;
    if (body?.method === "tools/call") logTool({ name: body.params?.name, started, failure });
    const payload = body && typeof body === "object" && body.id != null
      ? rpcError(body.id, status === 429 ? -32029 : status >= 500 ? -32603 : -32001, message, { code, message })
      : { code, message };
    return pack(status, payload, accept, status === 429 || status === 503
      ? { "retry-after": status === 429 ? "60" : "2" }
      : status === 401 ? { "www-authenticate": `Bearer realm="certo-mcp", error="${code}"` } : {});
  }
  const rateHeaders = {
    "ratelimit-limit": String(RATE_LIMIT),
    "ratelimit-remaining": String(Math.max(session.remaining, 0)),
  };
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return pack(400, { code: "parse_error", message: "Body must be one JSON-RPC object." }, accept, rateHeaders);
  }
  if (body.jsonrpc !== "2.0" || typeof body.method !== "string") {
    return pack(400, rpcError(body.id, -32600, "Invalid Request"), accept, rateHeaders);
  }
  if (body.id == null && body.method.startsWith("notifications/")) {
    return { status: 202, headers: { ...rateHeaders, "mcp-protocol-version": MCP_PROTOCOL_VERSION }, body: "" };
  }
  try {
    const result = await dispatchMethod(repo, session.token, body, now);
    if (body.method === "tools/call") logTool({
      name: body.params?.name, args: body.params?.arguments, token: session.token, started,
      failure: result.isError ? result.structuredContent
        : result.structuredContent?.applied === false && result.structuredContent.results?.some(row => row.ok === false)
          ? { code: "validation_failed", status: 400 } : null,
    });
    return pack(200, { jsonrpc: "2.0", id: body.id ?? null, result }, accept, rateHeaders);
  } catch (error) {
    const failure = requestFailure(error);
    if (body.method === "tools/call") logTool({ name: body.params?.name, started, failure });
    const code = failure.code === "method_not_found" ? -32601 : -32603;
    return pack(failure.status, rpcError(body.id, code, failure.message, { code: failure.code, message: failure.message }), accept, rateHeaders);
  }
}

export async function issueToken(repo, user, input, now = Date.now()) {
  const name = text(input?.name);
  if (!name || name.length > 80) {
    throw new McpError("invalid_name", "Give the token a name up to 80 characters.", 400);
  }
  const workspaceIds = [...new Set((input?.workspaceIds || []).map((id) => text(id)).filter(Boolean))];
  if (!workspaceIds.length || workspaceIds.length > 20) {
    throw new McpError("workspace_required", "Choose one or more workspaces for this token.", 400);
  }
  for (const workspaceId of workspaceIds) {
    const allowed = await repo.userCanAccess(user.uid, workspaceId);
    if (!allowed) {
      throw new McpError("workspace_forbidden", `You cannot grant access to workspace ${workspaceId}.`, 403);
    }
  }
  const permission = input?.permission === "read-write" || input?.permission === "read" ? input.permission : "";
  if (!permission) throw new McpError("invalid_permission", "Permission must be read or read-write.", 400);
  let runDelegation;
  try { runDelegation = validateRunDelegation(user,input?.runDelegation,workspaceIds); }
  catch(error) { throw new McpError(error.code || "invalid_run_delegation",error.message,error.status || 400); }
  if(runDelegation && (permission!=="read-write" || input?.canDelete || input?.admin)) throw new McpError("invalid_run_permissions","Run delegation requires read-write, without delete or admin.",400);
  if (input?.assign && permission !== "read-write") {
    throw new McpError("assign_requires_write", "The assign permission requires read-write.", 400);
  }
  if (input?.canDelete && permission !== "read-write") {
    throw new McpError("delete_requires_write", "The delete permission requires read-write.", 400);
  }
  if (input?.admin && permission !== "read-write") {
    throw new McpError("admin_requires_write", "The admin permission requires read-write.", 400);
  }
  const days = Number(input?.expiresInDays ?? 90);
  if (!Number.isInteger(days) || days < 1 || days > 365) {
    throw new McpError("invalid_expiry", "Expiration must be between 1 and 365 days.", 400);
  }
  const secret = randomToken();
  const record = {
    id: createId("pat"),
    name,
    tokenHash: await sha256Hex(secret),
    tokenPrefix: secret.slice(0, 12),
    userId: user.uid,
    workspaceIds,
    permission,
    ...(runDelegation ? {runDelegation,canDelete:false} : {}),
    assign: Boolean(input?.assign),
    admin: Boolean(input?.admin) && permission === "read-write",
    ...(runDelegation ? {canDelete:false} : input?.canDelete === undefined ? {} : { canDelete: Boolean(input.canDelete) && permission === "read-write" }),
    expiresAt: new Date(now + days * 24 * 60 * 60 * 1000).toISOString(),
    revokedAt: null,
    createdAt: new Date(now).toISOString(),
    lastUsedAt: null,
    rateWindowStart: 0,
    rateCount: 0,
  };
  await repo.saveToken(record);
  await repo.writeAudit({
    id: createId("aud"),
    action: "token.create",
    tokenId: record.id,
    tokenName: name,
    userId: user.uid,
    at: record.createdAt,
    before: null,
    after: {
      workspaceIds,
      permission,
      assign: record.assign,
      canDelete: record.canDelete !== false && permission === "read-write",
      admin: record.admin,
      runDelegation: record.runDelegation || null,
      expiresAt: record.expiresAt,
    },
  });
  return { token: secret, access_token: secret, ...publicToken(record) };
}

export async function listTokenRecords(repo, user) {
  const rows = await repo.listTokens(user.uid);
  return rows.map(publicToken);
}

export async function revokeToken(repo, user, tokenId, now = Date.now()) {
  const rows = await repo.listTokens(user.uid);
  const token = rows.find((row) => row.id === tokenId);
  if (!token || token.userId !== user.uid) throw new McpError("not_found", "Token not found.", 404);
  if (token.revokedAt) return publicToken(token);
  const revokedAt = new Date(now).toISOString();
  await repo.patchToken(token.id, { revokedAt });
  await repo.writeAudit({
    id: createId("aud"),
    action: "token.revoke",
    tokenId: token.id,
    tokenName: token.name,
    userId: user.uid,
    at: revokedAt,
    before: { revokedAt: null },
    after: { revokedAt },
  });
  return publicToken({ ...token, revokedAt });
}

export async function handleMcpAdmin({ repo, method, path, body, user, now = Date.now() }) {
  if (!user?.uid) throw new McpError("unauthorized", "Sign in to manage API tokens.", 401);
  const verb = text(method).toUpperCase();
  if (verb === "GET" && path === "/api/mcp/tokens") {
    return { status: 200, body: { tokens: await listTokenRecords(repo, user) } };
  }
  if (verb === "POST" && path === "/api/mcp/tokens") {
    return { status: 201, body: await issueToken(repo, user, body || {}, now) };
  }
  const revoke = String(path || "").match(/^\/api\/mcp\/tokens\/([^/]+)\/revoke$/);
  if (verb === "POST" && revoke) {
    const token = await revokeToken(repo, user, decodeURIComponent(revoke[1]), now);
    return { status: 200, body: { token } };
  }
  return { status: 404, body: { code: "not_found", message: "Unknown token route." } };
}

export function createMemoryMcpRepo() {
  const receipts = new Map();
  const state = {
    tokens: [],
    items: [],
    audits: [],
    workspaces: [],
    categories: [],
    members: [],
    projects: [],
    views: [],
    runControls: {},
  };
  let runQueue = Promise.resolve();
  return {
    async getRunControl(id) { return state.runControls[id] || null; },
    async listRunItems(workspaceId,userId,world) {return state.items.filter(row=>row.workspaceId===workspaceId&&row.userId===userId&&row.runWorld===world);},
    async listOwnedRunCandidates(workspaceId,userId) {return state.items.filter(row=>row.workspaceId===workspaceId&&row.userId===userId);},
    async mutateRun(workspaceId,build,options={}) {
      const work=runQueue.then(async()=>{
        const records=options.readItems===false?[]:state.items.filter(item=>item.workspaceId===workspaceId&&(!options.ownerId||item.userId===options.ownerId&&(item.runWorld===options.world||options.legacyExternalId&&item.externalId===options.legacyExternalId)));
        const result=await build(records,state.runControls[options.controlId] || null);
        for(const write of result.writes||[]) {
          if(write.collection==="tasks") {
            const index=state.items.findIndex(item=>item.id===write.id);
            const row={id:write.id,...write.data};
            if(index<0)state.items.push(row);else state.items[index]=row;
          } else if(write.collection==="mcp_audit_events")state.audits.push({id:write.id,...write.data});
          else if(write.collection==="run_agent_state")state.runControls[write.id]=write.data;
        }
        return result.value;
      });
      runQueue=work.catch(()=>{});
      return work;
    },
    state,
    async getTokenByHash(hash) {
      return state.tokens.find((token) => token.tokenHash === hash) || null;
    },
    async listTokens(userId) {
      return state.tokens.filter((token) => token.userId === userId);
    },
    async saveToken(record) {
      const index = state.tokens.findIndex((token) => token.id === record.id);
      if (index >= 0) state.tokens[index] = record;
      else state.tokens.push(record);
    },
    async patchToken(id, patch) {
      const token = state.tokens.find((row) => row.id === id);
      if (!token) throw new McpError("not_found", "Token not found.", 404);
      Object.assign(token, patch);
    },
    async userCanAccess(userId, workspaceId) {
      const workspace = state.workspaces.find((row) => row.id === workspaceId);
      if (!workspace) return false;
      if (workspace.ownerId === userId) return true;
      return state.members.some((member) => {
        const status = text(member.status || "active").toLowerCase();
        return member.workspaceId === workspaceId && member.userId === userId && (status === "active" || status === "accepted");
      });
    },
    async userCanManageWorkspace(userId, workspaceId) {
      return state.workspaces.some(row => row.id === workspaceId && row.ownerId === userId)
        || state.members.some(row => row.workspaceId === workspaceId && row.userId === userId
          && ["active", "accepted"].includes(row.status) && ["admin", "owner"].includes(row.role));
    },
    async getWorkspace(workspaceId) {
      const workspace = state.workspaces.find((row) => row.id === workspaceId);
      return workspace ? { id: workspace.id, name: workspace.name || workspace.id, orphanPolicy: workspace.mcpOrphanPolicy } : null;
    },
    async listItems(workspaceId) {
      return state.items.filter((item) => item.workspaceId === workspaceId).slice(0, ITEM_FETCH_CAP);
    },
    async listDirectChildren(workspaceId, parentId) {
      return state.items.filter(row => row.workspaceId === workspaceId && row.parentId === parentId).slice(0, ITEM_FETCH_CAP);
    },
    async hasAudit(auditId) {
      return state.audits.some(row => row.id === auditId);
    },
    async reserveReceipt(id, fingerprint) {
      if (receipts.has(id)) return false;
      receipts.set(id, { fingerprint, state: "pending" });
      return true;
    },
    async readReceipt(id) {
      return receipts.get(id) || null;
    },
    async finishReceipt(id, result) {
      receipts.set(id, { ...receipts.get(id), ...result });
    },
    async getItem(itemId) {
      return state.items.find((item) => item.id === itemId) || null;
    },
    async getItemsByIds(ids) {
      const wanted = new Set(ids);
      return state.items.filter(item => wanted.has(item.id));
    },
    async saveBulkItems(patches, audits) {
      const byId = new Map(patches.map(patch => [patch.id, patch]));
      state.items = state.items.map(item => byId.has(item.id) ? { ...item, ...byId.get(item.id) } : item);
      state.audits.push(...audits);
    },
    async saveItem(item) {
      const index = state.items.findIndex((row) => row.id === item.id);
      if (index >= 0) state.items[index] = item;
      else state.items.push(item);
    },
    async writeAudit(event) {
      state.audits.push(event);
    },
    async loadCatalog(workspaceId, userId) {
      const categories = state.categories.filter((row) => {
        const rowWorkspace = text(row.workspaceId);
        if (rowWorkspace === workspaceId) return true;
        return !rowWorkspace && row.userId === userId;
      });
      const members = state.members.filter((member) => member.workspaceId === workspaceId);
      return { categories, members };
    },
    async listProjects(workspaceId) {
      return state.projects.filter((project) => project.workspaceId === workspaceId);
    },
    async getProject(projectId) {
      return state.projects.find((project) => project.id === projectId) || null;
    },
    async updateProjectLifecycle(projectId, workspaceId, patch, validate) {
      const project = state.projects.find(row => row.id === projectId && row.workspaceId === workspaceId);
      if (!project) throw new McpError("not_found", "Project not found.", 404);
      validate(state.items, project);
      Object.assign(project, patch);
    },
    async setHierarchyPolicy(workspaceId, orphanPolicy) {
      const workspace = state.workspaces.find(row => row.id === workspaceId);
      if (!workspace) throw new McpError("not_found", "Workspace not found.", 404);
      workspace.mcpOrphanPolicy = orphanPolicy;
    },
    async saveCategory(record) {
      const index = state.categories.findIndex((row) => row.id === record.id);
      if (index >= 0) state.categories[index] = record;
      else state.categories.push(record);
    },
    async listViews(workspaceId) {
      return state.views.filter((view) => view.workspaceId === workspaceId);
    },
    async saveView(record) {
      const index = state.views.findIndex((row) => row.id === record.id);
      if (index >= 0) state.views[index] = record;
      else state.views.push(record);
    },
  };
}
