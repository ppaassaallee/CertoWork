import { hierarchyKind, parentLinkPatch } from "../../lib/itemHierarchy";
import { isRemovedWorkItem } from "../../lib/itemRemoval";
import { canonicalWorkStatus } from "../../lib/workStatuses";
import { quickKinds } from "../quick-work/model";

export type FocusWorkItem = Record<string, unknown> & { id: string };
export type FocusCandidate = { id: string; title: string; minutes: number; due: string; context: string; score: number };
export type FocusStep = { id: string; next: string; reason: string };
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

export function focusCandidates(items: FocusWorkItem[], day: string, intent: string) {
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
    return { id: item.id, title: title.slice(0, 180), due, minutes: estimate > 0 && Number.isFinite(estimate) ? Math.max(1, Math.ceil(estimate)) : 25, context, score };
  }).filter(item => item.minutes > 2).sort((a, b) => b.score - a.score || a.minutes - b.minutes || a.id.localeCompare(b.id)).slice(0, 24);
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
