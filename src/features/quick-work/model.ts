import { isCertoRunItem } from "../../lib/certoRun/item";
import { isRemovedWorkItem } from "../../lib/itemRemoval";
import { dateKey } from "../../lib/workspaceDisplay";
import { isFocusDone, type FocusItem } from "../work-focus/model";

export const QUICK_KINDS = ["two-minutes", "errand", "reminder"] as const;
export type QuickKind = typeof QUICK_KINDS[number];

export function quickTitle(item: FocusItem) {
  return String(item.title || item.name || item.id);
}

const normalized = (value: unknown) => String(value ?? "").trim().toLowerCase();
const errandLabels = new Set(["errand", "errands", "mandado", "mandados"]);
const reminderLabels = new Set(["reminder", "reminders", "recordatorio", "recordatorios"]);
const quickLabels = new Set(["2 min", "2 minutes", "2 minutos", "two minutes"]);

export function quickKinds(item: FocusItem, tagNames: ReadonlyMap<string, string>): QuickKind[] {
  const tagValues = [item.tags, item.tagIds, item.labels].flatMap(value => Array.isArray(value) ? value : []);
  const tags = tagValues.map(value => normalized(tagNames.get(String(value)) || value));
  const estimated = item.estimateHours ?? item.estimatedHours;
  const hours = typeof estimated === "number" || typeof estimated === "string" ? Number(estimated) : NaN;
  const context = normalized(item.gtdContext).replace(/^@/, "");
  const explicit = QUICK_KINDS.find(kind => item.quickActionKind === kind);
  const kinds = new Set<QuickKind>(explicit ? [explicit] : []);
  if ((hours > 0 && hours <= 2 / 60) || tags.some(tag => quickLabels.has(tag))) kinds.add("two-minutes");
  if (errandLabels.has(context) || tags.some(tag => errandLabels.has(tag))) kinds.add("errand");
  if (tags.some(tag => reminderLabels.has(tag))) kinds.add("reminder");
  return [...kinds];
}

export function quickDate(item: FocusItem) {
  const key = dateKey(item.dueDate);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return "";
  const value = new Date(`${key}T12:00:00Z`);
  return Number.isFinite(value.getTime()) && value.toISOString().slice(0, 10) === key ? key : "";
}

export function quickPool(items: FocusItem[], workspaceId: string) {
  return items.filter(item => item.workspaceId === workspaceId && item.entityKind !== "record"
    && !isCertoRunItem(item) && !isRemovedWorkItem(item) && !isFocusDone(item));
}

export function orderQuickRows<T extends FocusItem>(items: T[], locale: string) {
  return items.slice().sort((a, b) =>
    (quickDate(a) || "9999-12-31").localeCompare(quickDate(b) || "9999-12-31")
    || quickTitle(a).localeCompare(quickTitle(b), locale));
}

export function quickPatch(kind: QuickKind, date: string): Record<string, unknown> {
  return {
    quickActionKind: kind,
    ...(kind === "two-minutes" ? { estimateHours: 2 / 60 } : {}),
    ...(kind === "reminder" ? { dueDate: date } : {}),
  };
}
