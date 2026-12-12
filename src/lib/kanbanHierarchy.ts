import { normalizeItemId } from "./itemHierarchy";
import { isRemovedWorkItem } from "./itemRemoval";

type BoardItem = {
  id: string;
  parentId?: unknown;
  featureId?: unknown;
  epicId?: unknown;
  workspaceId?: unknown;
  status?: unknown;
  deletedAt?: unknown;
};

/** Index the already-authorized item pool, not just the visible column. */
export function indexKanbanHierarchy<T extends BoardItem>(items: readonly T[], workspaceId?: string) {
  const compatible = (left: unknown, right: unknown) => !left || !right || left === right;
  const byId = new Map(items.filter(item => compatible(item.workspaceId, workspaceId) && !isRemovedWorkItem(item))
    .map(item => [normalizeItemId(item.id), item]));
  const parentOf = (item: T) => {
    const id = [item.parentId, item.featureId, item.epicId].map(normalizeItemId).find(Boolean);
    const parent = id && id !== normalizeItemId(item.id) ? byId.get(id) : undefined;
    return parent && compatible(parent.workspaceId, item.workspaceId) ? parent : undefined;
  };
  const childrenById = new Map<string, T[]>();
  for (const item of byId.values()) {
    const parent = parentOf(item);
    if (!parent) continue;
    const id = normalizeItemId(parent.id);
    const children = childrenById.get(id);
    if (children) children.push(item);
    else childrenById.set(id, [item]);
  }
  return {
    ancestors(item: T): T[] {
      const seen = new Set([normalizeItemId(item.id)]);
      const result: T[] = [];
      for (let parent = parentOf(item); parent; parent = parentOf(parent)) {
        const id = normalizeItemId(parent.id);
        if (seen.has(id)) return [];
        seen.add(id);
        result.push(parent);
      }
      return result.reverse();
    },
    children(item: T): readonly T[] {
      return childrenById.get(normalizeItemId(item.id)) || [];
    },
  };
}
