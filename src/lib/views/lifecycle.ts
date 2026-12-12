import { REMOVED_WORK_STATUSES, removedLifecycleStatus, type RemovedStatus } from "../itemRemoval";
import type { FilterRule } from "./types";

export function requestedRemovedStatuses(filters: readonly FilterRule[]): RemovedStatus[] {
  return REMOVED_WORK_STATUSES.filter((status) => filters.some((rule) => {
    if (rule.columnId !== "status" || (rule.op !== "eq" && rule.op !== "in")) return false;
    const values = rule.op === "in" && Array.isArray(rule.value) ? rule.value : [rule.value];
    return values.some((value) => String(value).trim().toLowerCase() === status);
  }));
}

export function visibleForLifecycle(row: unknown, explicit: readonly RemovedStatus[]) {
  const removed = removedLifecycleStatus(row);
  return removed === null || explicit.includes(removed);
}
