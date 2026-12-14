import { hierarchyKind, normalizeItemId, parentLinkPatch } from "../../lib/itemHierarchy";
import { isRemovedWorkItem } from "../../lib/itemRemoval";
import { canonicalWorkStatus } from "../../lib/workStatuses";
import { quickKinds } from "../quick-work/model";

export type FocusWorkItem = Record<string, unknown> & { id: string };
export type FocusCandidate = { id: string; title: string; minutes: number; due: string; context: string; score: number; estimateKnown: boolean };
export type FocusStep = { id: string; next: string; reason: string; minutes?: number; start?: number; end?: number };
export type FocusProject = { id: string; title?: string; name?: string; description?: string };
export type FocusCalendarEvent = { start: string; end?: string; allDay?: boolean; status?: string };
export type FocusWindow = { start: number; end: number };
export type FocusRole = "lead" | "hands_on";
export type ProgressSuggestion = { status: "in_progress" | "blocked" | "done" | ""; followUp: string; comment: string };

export const focusTitle = (item: FocusWorkItem) => String(item.title || item.name || item.id);
export const noteText = (input: unknown, limit: number) => typeof input === "string" ? input.trim().slice(0, limit) : "";
export const emptyProgress = (): ProgressSuggestion => ({ status: "", followUp: "", comment: "" });

export function focusStatus(item: FocusWorkItem) {
  return canonicalWorkStatus({ status: String(item.status || ""), deletedAt: item.deletedAt });
}

export function focusEligible(item: FocusWorkItem) {
  return !isRemovedWorkItem(item) && !["done", "cancelled"].includes(focusStatus(item));
}

const actionOf = (item: FocusWorkItem) => String(item.gtdActionType || item.actionType || item.gtdContext || item.runQueue || "").toLowerCase();

export function isWaiting(item: FocusWorkItem) {
  const action = actionOf(item);
  return focusStatus(item) === "blocked" || /wait|delegat|owed|espera/.test(action);
}

export function focusCandidates(items: FocusWorkItem[], day: string, intent: string, limit = 24) {
  const terms = [...new Set(intent.toLowerCase().match(/[\p{L}\p{N}]{4,}/gu) || [])].slice(0, 40);
  const tagNames = new Map<string, string>();
  return items.filter(item => focusEligible(item) && !isWaiting(item)
    && !["someday", "reference"].includes(actionOf(item))
    && !quickKinds(item, tagNames).length
    && !["epic", "feature"].includes(hierarchyKind(item))).map(item => {
    const title = focusTitle(item);
    const due = noteText(item.dueDate || item.targetDate, 10);
    const estimate = Number(item.estimateMinutes) || Number(item.estimateHours || item.estimatedHours) * 60;
    const context = noteText(item.description, 180);
    const priority = String(item.priority || "").toLowerCase();
    const score = (due && due <= day ? 8 : 0) + (["1", "p1", "critical", "high"].includes(priority) ? 4 : 0)
      + (focusStatus(item) === "in_progress" ? 2 : 0)
      + terms.reduce((sum, term) => sum + (title.toLowerCase().includes(term) ? 6 : context.toLowerCase().includes(term) ? 2 : 0), 0);
    const estimateKnown = estimate > 0 && Number.isFinite(estimate);
    return { id: item.id, title: title.slice(0, 180), due, minutes: estimateKnown ? Math.max(1, Math.ceil(estimate)) : 25, context, score, estimateKnown };
  }).filter(item => item.minutes > 2).sort((a, b) => b.score - a.score || a.minutes - b.minutes || a.id.localeCompare(b.id)).slice(0, limit);
}

export function focusHierarchy(items: readonly FocusWorkItem[], projects: readonly FocusProject[]) {
  const byId = new Map(items.filter(row => !isRemovedWorkItem(row)).map(row => [row.id, row]));
  const projectsById = new Map(projects.map(row => [row.id, row]));
  return (item: FocusWorkItem) => {
    const ancestors: FocusWorkItem[] = [];
    const seen = new Set([item.id]);
    let node = item;
    while (true) {
      const id = [node.parentId, node.featureId, node.epicId].map(normalizeItemId).find(Boolean);
      const parent = id ? byId.get(id) : null;
      if (!parent || seen.has(parent.id) ||
        (parent.workspaceId && node.workspaceId && parent.workspaceId !== node.workspaceId) ||
        (parent.projectId && node.projectId && parent.projectId !== node.projectId)) break;
      ancestors.unshift(parent);
      seen.add(parent.id);
      node = parent;
    }
    const project = projectsById.get(normalizeItemId(item.projectId || node.projectId));
    return {
      project: noteText(project?.title || project?.name, 150),
      projectId: project?.id || "",
      hasProject: Boolean(item.projectId || node.projectId),
      path: [...ancestors, item].map(row => ({ id: row.id, kind: hierarchyKind(row), title: focusTitle(row) })),
    };
  };
}

/** Find free windows on the current day. Meeting names and attendees never leave the client. */
export function focusWindows(events: readonly FocusCalendarEvent[], connected: boolean, now: number, minutes: number): FocusWindow[] {
  const round = 5 * 60000;
  const from = Math.ceil(now / round) * round;
  const midnight = new Date(now);
  midnight.setHours(24, 0, 0, 0);
  const until = Math.min(midnight.valueOf(), from + (connected ? 4 * 60 : minutes) * 60000);
  const busy = events.flatMap(event => {
    const start = Date.parse(event.start), end = Date.parse(event.end || "");
    return event.allDay || /cancel/i.test(event.status || "") || !Number.isFinite(start) || !Number.isFinite(end) || end <= start
      ? [] : [{ start, end }];
  }).sort((a, b) => a.start - b.start);
  const windows: FocusWindow[] = [];
  let cursor = from;
  for (const block of busy) {
    if (block.end <= cursor || block.start >= until) continue;
    if (block.start > cursor) windows.push({ start: cursor, end: block.start });
    cursor = Math.max(cursor, Math.ceil(block.end / round) * round);
  }
  if (until > cursor) windows.push({ start: cursor, end: until });
  return windows.filter(block => block.end - block.start >= 10 * 60000);
}

export function scheduleFocus(steps: FocusStep[], candidates: FocusCandidate[], windows: FocusWindow[], budget: number) {
  const scheduled: FocusStep[] = [];
  const available = windows.map(window => ({ ...window }));
  for (const step of steps) {
    const row = candidates.find(candidate => candidate.id === step.id);
    if (!row || scheduled.some(entry => entry.id === step.id) || scheduled.length >= 3 || budget < 10) continue;
    const suggested = step.minutes && Number.isFinite(step.minutes) ? Math.max(10, Math.min(60, Math.round(step.minutes))) : Math.max(10, Math.min(40, row.minutes));
    const window = available.find(block => block.end - block.start >= 10 * 60000);
    if (!window) continue;
    const minutes = Math.min(suggested, budget, Math.floor((window.end - window.start) / 60000));
    const start = window.start, end = start + minutes * 60000;
    scheduled.push({ ...step, minutes, start, end });
    window.start = end + 5 * 60000;
    budget -= minutes;
  }
  return scheduled;
}

export function readAgenda(output: unknown): FocusStep[] {
  const raw = output as { steps?: unknown } | null;
  if (!Array.isArray(raw?.steps)) return [];
  return raw.steps.slice(0, 3).flatMap(row => {
    const id = noteText(row?.id, 128), next = noteText(row?.next, 230), reason = noteText(row?.reason, 230);
    return id && next && reason ? [{ id, next, reason, minutes: Number(row.minutes) || undefined }] : [];
  });
}

export function calendarBudget(requested: number, events: readonly { start: string; end?: string; allDay?: boolean; status?: string }[], now: number) {
  let budget = Number.isFinite(requested) ? Math.min(480, Math.max(0, Math.floor(requested))) : 0;
  for (const event of events) {
    const start = Date.parse(event.start);
    const end = Date.parse(event.end || "");
    if (event.allDay || /cancel/i.test(event.status || "") || !Number.isFinite(start) || (Number.isFinite(end) && end <= now) || (!Number.isFinite(end) && start < now)) continue;
    budget = Math.min(budget, Math.max(0, Math.floor((start - now) / 60_000)));
  }
  return budget;
}

export function makeFocusPlan(candidates: FocusCandidate[], budget: number, output?: unknown): FocusStep[] {
  const response = output as { steps?: unknown } | null;
  const byId = new Map(candidates.map(row => [row.id, row]));
  const seen = new Set<string>();
  const steps: FocusStep[] = [];
  const add = (id: string, next = "", reason = "") => {
    const candidate = byId.get(id);
    if (!candidate || seen.has(id) || steps.length >= 3 || candidate.minutes > budget) return;
    budget -= candidate.minutes;
    seen.add(id);
    steps.push({ id, next, reason });
  };
  if (Array.isArray(response?.steps)) for (const step of response.steps.slice(0, 3)) {
    add(noteText(step?.id, 128), noteText(step?.next, 220), noteText(step?.reason, 220));
  }
  if (steps.length === 0) for (const candidate of candidates) add(candidate.id);
  return steps;
}

export function parseProgress(output: unknown): ProgressSuggestion {
  const row = output as Record<string, unknown> | null;
  const status = row?.status;
  return {
    status: status === "in_progress" || status === "blocked" || status === "done" ? status : "",
    followUp: noteText(row?.followUp, 160),
    comment: noteText(row?.comment, 900),
  };
}

export function followUpPatch(item: FocusWorkItem) {
  const kind = hierarchyKind(item);
  const child = ["pbi", "task", "story"].includes(kind);
  const feature = kind === "feature";
  return {
    workItemType: child ? "subtask" : "pbi",
    ...parentLinkPatch(child || feature ? item : null),
    sourceItemId: item.id,
    ...(item.visibility === "private" || item.private === true || item.isPrivate === true ? { visibility: "private", isPrivate: true } : {}),
  };
}
