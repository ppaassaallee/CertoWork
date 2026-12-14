import { isCertoRunItem } from "./certoRun/item";

/** Soft-removed work items stay restorable and stay out of normal lists. */

export const REMOVED_WORK_STATUSES = ["archived", "deleted"] as const;
export type RemovedStatus = (typeof REMOVED_WORK_STATUSES)[number];
export const UNDO_WINDOW_MS = 10_000;
export const SOFT_DELETE_MS = 30 * 24 * 60 * 60 * 1000;

export function removedLifecycleStatus(item: unknown): RemovedStatus | null {
  if (!item || typeof item !== "object") return null;
  const record = item as { status?: unknown; deletedAt?: unknown; archivedAt?: unknown; archived?: unknown; deleted?: unknown };
  const status = String(record.status || "").trim().toLowerCase();
  if (record.deletedAt || record.deleted || status === "deleted") return "deleted";
  if (record.archived || status === "archived" || (!status && record.archivedAt)) return "archived";
  return null;
}

export function isRemovedWorkItem(item: unknown) {
  return removedLifecycleStatus(item) !== null;
}

/** Live lists, search, and calendars omit soft-deleted rows. Trash asks for them explicitly. */
export function visibleWorkItems<T>(items: readonly T[]): T[] {
  return items.filter((item) => !isRemovedWorkItem(item) && !isCertoRunItem(item));
}

/**
 * Removed items match only an explicit archived/deleted filter.
 * Every other status filter, including Done and Backlog, hides them.
 */
export function removedItemMatchesStatus(item: unknown, statusFilter: string) {
  const removed = removedLifecycleStatus(item);
  return !removed || statusFilter === removed;
}

export function softDeletePatch(previousStatus: unknown, now = Date.now()) {
  const status = String(previousStatus || "backlog").toLowerCase();
  const previous = status === "archived" || status === "deleted" ? "backlog" : status || "backlog";
  return {
    status: "deleted",
    previousStatus: previous,
    deletedAt: new Date(now).toISOString(),
    purgeAfter: new Date(now + SOFT_DELETE_MS).toISOString(),
    archivedAt: null,
  };
}

export function restoreItemPatch(previousStatus: unknown) {
  const status = String(previousStatus || "backlog").toLowerCase();
  const next = status === "archived" || status === "deleted" ? "backlog" : status || "backlog";
  return {
    status: next,
    deletedAt: null,
    purgeAfter: null,
    archivedAt: null,
    archived: false,
    deleted: false,
  };
}

let deleteArmedUntil = 0;

/** A second click in the same spot must not delete the row that slid up. */
export function consumeDeleteGesture(now = Date.now()) {
  if (now < deleteArmedUntil) return false;
  deleteArmedUntil = now + 500;
  return true;
}

export function resetDeleteGestureForTests() {
  deleteArmedUntil = 0;
}
