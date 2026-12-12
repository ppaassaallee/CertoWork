import { isCertoRunItem } from "../../lib/certoRun/item";
import { ancestorCandidateIds, hierarchyKind, normalizeItemId } from "../../lib/itemHierarchy";
import { isRemovedWorkItem } from "../../lib/itemRemoval";

export const FOCUS_LIMIT = 3;
export type FocusItem = Record<string, unknown> & { id: string };
const CLOSED = new Set(["done", "completed", "closed", "resolved", "archived", "cancelled", "canceled", "deleted"]);

export const titleOf = (item: FocusItem) => String(item.title || item.name || item.id);
export const kindOf = (item: FocusItem) => hierarchyKind(item);
export const isFocusDone = (item: FocusItem) => CLOSED.has(String(item.status || "").toLowerCase());

export function focusItems(rows: FocusItem[], workspaceId: string) {
  return rows.filter(item => item.workspaceId === workspaceId && !isCertoRunItem(item) && !isRemovedWorkItem(item));
}

export function nextFocusIds(ids: string[], itemId: string, add: boolean): string[] | null {
  if (!add) return ids.filter(id => id !== itemId);
  if (ids.includes(itemId)) return ids;
  if (ids.length >= FOCUS_LIMIT) return null;
  return [...ids, itemId];
}

export function readFocusIds(data: unknown, date: string): string[] {
  if (!data || typeof data !== "object" || !("date" in data) || data.date !== date
      || !("ids" in data) || !Array.isArray(data.ids)) return [];
  return [...new Set(data.ids.filter((id): id is string => typeof id === "string" && !!id))].slice(0, FOCUS_LIMIT);
}

export function focusBreadcrumb(item: FocusItem, byId: Map<string, FocusItem>, projectTitles: Map<string, string>) {
  const chain: string[] = [];
  const seen = new Set([item.id]);
  const parentOf = (row: FocusItem) => ancestorCandidateIds(row).find(id => byId.has(id) && !seen.has(id)) || "";
  let parentId = parentOf(item);
  let projectId = normalizeItemId(item.projectId);
  while (parentId && !seen.has(parentId) && chain.length < 4) {
    seen.add(parentId);
    const parent = byId.get(parentId);
    if (!parent) break;
    chain.unshift(titleOf(parent));
    projectId ||= normalizeItemId(parent.projectId);
    parentId = parentOf(parent);
  }
  const project = projectTitles.get(projectId);
  return project ? [project, ...chain] : chain;
}
