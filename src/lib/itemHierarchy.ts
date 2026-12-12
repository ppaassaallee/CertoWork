export function normalizeItemId(value: unknown): string {
  if (value == null || value === "") return "";
  if (typeof value === "object") {
    const record = value as { id?: unknown };
    if (record.id != null && record.id !== "") return String(record.id).trim();
  }
  const text = String(value).trim();
  return !text || text === "undefined" || text === "null" ? "" : text;
}

export function ancestorCandidateIds(item: any): string[] {
  const seen = new Set<string>();
  const ids: string[] = [];
  const selfId = normalizeItemId(item?.id);
  for (const value of [item?.parentId, item?.featureId, item?.epicId]) {
    const id = normalizeItemId(value);
    if (!id || seen.has(id) || id === selfId) continue;
    seen.add(id);
    ids.push(id);
  }
  return ids;
}

export function visibleParentId(item: any, presentIds: Set<string>): string {
  return ancestorCandidateIds(item).find((id) => presentIds.has(id)) || "";
}

export function presentItemIds(items: any[]): Set<string> {
  return new Set(items.map((item) => normalizeItemId(item?.id)).filter(Boolean));
}

export function hierarchyRoots(items: any[]): any[] {
  const ids = presentItemIds(items);
  return items.filter((item) => !visibleParentId(item, ids));
}

export function hierarchyChildren(items: any[], parentItemId: string): any[] {
  const parent = normalizeItemId(parentItemId);
  if (!parent) return [];
  const ids = presentItemIds(items);
  return items.filter((item) => visibleParentId(item, ids) === parent);
}

export function hierarchyRoot(item: any, items: any[]): any {
  const ids = presentItemIds(items);
  const byId = new Map(items.map((candidate) => [normalizeItemId(candidate?.id), candidate]));
  let current = item;
  const seen = new Set<string>();
  while (current) {
    const id = normalizeItemId(current?.id);
    if (!id || seen.has(id)) break;
    seen.add(id);
    const parentId = visibleParentId(current, ids);
    if (!parentId) break;
    const parent = byId.get(parentId);
    if (!parent) break;
    current = parent;
  }
  return current || item;
}

function kindRank(item: any): number {
  const value = String(
    item?.workItemType || item?.taskType || item?.issueType || item?.kind || item?.itemType || "",
  ).toLowerCase();
  if (value.includes("epic")) return 0;
  if (value.includes("feature")) return 1;
  if (value.includes("subtask") || value.includes("sub_task")) return 3;
  return 2;
}

export function compareHierarchySiblings(left: any, right: any): number {
  const rank = kindRank(left) - kindRank(right);
  if (rank) return rank;
  const order = Number(left?.order ?? left?.rank ?? 0) - Number(right?.order ?? right?.rank ?? 0);
  if (order) return order;
  return String(left?.title || "").localeCompare(String(right?.title || ""));
}

export function sortHierarchySiblings(
  items: any[],
  compare: typeof compareHierarchySiblings = compareHierarchySiblings,
): any[] {
  return [...items].sort(compare);
}

/** Flatten a forest so each parent keeps its descendants immediately after it. */
export function sortHierarchyForest(
  items: any[],
  compare: typeof compareHierarchySiblings = compareHierarchySiblings,
): any[] {
  const list = [...items];
  const ids = presentItemIds(list);
  const childrenByParent = new Map<string, any[]>();
  const roots: any[] = [];
  for (const item of list) {
    const parentId = visibleParentId(item, ids);
    if (!parentId) {
      roots.push(item);
      continue;
    }
    const siblings = childrenByParent.get(parentId) || [];
    siblings.push(item);
    childrenByParent.set(parentId, siblings);
  }

  const ordered: any[] = [];
  const seen = new Set<string>();
  const walk = (node: any) => {
    const id = normalizeItemId(node?.id);
    if (!id || seen.has(id)) return;
    seen.add(id);
    ordered.push(node);
    const children = sortHierarchySiblings(childrenByParent.get(id) || [], compare);
    children.forEach(walk);
  };

  sortHierarchySiblings(roots, compare).forEach(walk);
  for (const item of list) {
    const id = normalizeItemId(item?.id);
    if (id && !seen.has(id)) walk(item);
  }
  return ordered;
}

export type HierarchyKind = "epic" | "feature" | "pbi" | "story" | "task" | "bug" | "subtask" | "ticket" | "issue";

/** Planning roots are Epics/PBIs; customer-request tickets are a separate root workflow. */
export function canBeStandalone(kind: HierarchyKind | string): boolean {
  return kind === "epic" || kind === "pbi" || kind === "ticket";
}

export function hierarchyKind(item: any): HierarchyKind {
  const structuralValue = String(
    item?.workItemType || item?.taskType || item?.issueType || item?.kind || item?.type || "",
  ).toLowerCase();
  const legacyItemType = String(item?.itemType || "").toLowerCase();
  const value = structuralValue || legacyItemType;
  if (value.includes("epic")) return "epic";
  if (value.includes("feature")) return "feature";
  if (value.includes("subtask") || value.includes("sub_task")) return "subtask";
  if (value.includes("ticket")) return "ticket";
  if (value === "issue" || value.includes("issue")) return "issue";
  if (value.includes("story")) return "story";
  if (value.includes("bug")) return "bug";
  if (value === "task" || value.includes("project_task")) return "task";
  return "pbi";
}

export function allowedParentKinds(kind: HierarchyKind | string): HierarchyKind[] {
  if (kind === "epic" || kind === "ticket") return [];
  if (kind === "feature") return ["epic"];
  // Epic → Feature → PBI → Subtask. A PBI may also be a root.
  if (kind === "pbi" || kind === "story") return ["feature"];
  return ["pbi"];
}

/** Inverse of parent rules: which kinds may be created / dropped directly under a parent. */
export function allowedChildKinds(parentKind: HierarchyKind | string): HierarchyKind[] {
  if (parentKind === "epic") return ["feature"];
  if (parentKind === "feature") return ["pbi", "story"];
  if (parentKind === "pbi") return ["subtask", "task", "bug", "issue"];
  return [];
}

/** True when `childKind` is allowed to nest directly under `parentKind`. */
export function canNestUnder(
  childKind: HierarchyKind | string,
  parentKind: HierarchyKind | string,
): boolean {
  return allowedParentKinds(childKind).includes(parentKind as HierarchyKind);
}

/**
 * Tree expand defaults for list/hierarchy views.
 * A node is open only when its key is in the saved expanded set.
 * First visit (or lost cache) seeds epic keys as expanded; after that the set is remembered.
 */
export function treeNodeExpandedByDefault(_kind: HierarchyKind | string, _depth: number) {
  return false;
}

export type TreeExpandLevel = "epic" | "feature";

export type TreeExpandMemory = {
  expanded: string[];
  collapsedGroups: string[];
};

export function treeExpandStorageKey(scope: string) {
  return `certo-tree-expand:${scope || "default"}`;
}

export function treeNodeKey(itemId: string) {
  return `node:${normalizeItemId(itemId)}`;
}

/** Epics start open when there is no saved memory. Features stay closed until expanded. */
export function defaultExpandedTreeKeys(items: any[]): string[] {
  const keys: string[] = [];
  for (const item of items) {
    if (hierarchyKind(item) !== "epic") continue;
    const id = normalizeItemId(item?.id);
    if (id) keys.push(treeNodeKey(id));
  }
  return keys;
}

export function readTreeExpandMemory(
  storage: Pick<Storage, "getItem"> | null | undefined,
  scope: string,
): TreeExpandMemory | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(treeExpandStorageKey(scope));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { expanded?: unknown; collapsedGroups?: unknown };
    if (!parsed || !Array.isArray(parsed.expanded)) return null;
    return {
      expanded: parsed.expanded.filter((key): key is string => typeof key === "string"),
      collapsedGroups: Array.isArray(parsed.collapsedGroups)
        ? parsed.collapsedGroups.filter((key): key is string => typeof key === "string")
        : [],
    };
  } catch {
    return null;
  }
}

export function writeTreeExpandMemory(
  storage: Pick<Storage, "setItem"> | null | undefined,
  scope: string,
  memory: TreeExpandMemory,
) {
  if (!storage) return;
  try {
    storage.setItem(
      treeExpandStorageKey(scope),
      JSON.stringify({
        expanded: memory.expanded,
        collapsedGroups: memory.collapsedGroups,
      }),
    );
  } catch {
    /* Private mode or a full quota should not block the list. */
  }
}

/** Expand or collapse every epic or feature. Expanding features also opens their epic parents. */
export function applyTreeLevel(
  items: any[],
  current: Iterable<string>,
  level: TreeExpandLevel,
  action: "expand" | "collapse",
): string[] {
  const next = new Set(current);
  const parents = action === "expand" && level === "feature" ? presentItemIds(items) : null;
  const byId = parents ? new Map(items.map((item) => [normalizeItemId(item?.id), item])) : null;
  for (const item of items) {
    if (hierarchyKind(item) !== level) continue;
    const id = normalizeItemId(item?.id);
    if (!id) continue;
    const key = treeNodeKey(id);
    if (action === "collapse") {
      next.delete(key);
      continue;
    }
    next.add(key);
    if (!parents || !byId) continue;
    const visited = new Set([id]);
    for (let parent = visibleParentId(item, parents); parent && !visited.has(parent);
      parent = visibleParentId(byId.get(parent), parents)) {
      next.add(treeNodeKey(parent));
      visited.add(parent);
    }
  }
  return [...next];
}

export function isTreeNodeCollapsedState(options: {
  kind: HierarchyKind | string;
  depth: number;
  groupKey: string;
  collapsedEpicKeys?: Iterable<string>;
  expandedKeys?: Iterable<string>;
}) {
  const expandedByDefault = treeNodeExpandedByDefault(options.kind, options.depth);
  const collapsedDefaults = new Set(options.collapsedEpicKeys || []);
  const expanded = new Set(options.expandedKeys || []);
  if (expandedByDefault) return collapsedDefaults.has(options.groupKey);
  return !expanded.has(options.groupKey);
}

const NON_INHERITED_DATE_FIELDS = new Set(["dueDate", "targetDate", "startDate"]);

function fieldValueEmpty(value: unknown): boolean {
  if (value == null) return true;
  if (typeof value === "string") {
    const text = value.trim();
    return !text || text.toUpperCase() === "N/A";
  }
  if (Array.isArray(value)) return value.length === 0;
  return false;
}

function readInheritedField(item: any, field: string): unknown {
  if (field === "owner" || field === "assignee") {
    if (!fieldValueEmpty(item?.owner)) return item.owner;
    if (!fieldValueEmpty(item?.assignee)) return item.assignee;
    if (Array.isArray(item?.assignees) && item.assignees.length) return item.assignees[0];
    return "";
  }
  return item?.[field];
}

/** Root → … → item. Used so the highest ancestor's non-empty value wins. */
export function hierarchyChain(item: any, items: any[]): any[] {
  const ids = presentItemIds(items);
  const byId = new Map(items.map((candidate) => [normalizeItemId(candidate?.id), candidate]));
  const upward: any[] = [];
  let current = item;
  const seen = new Set<string>();
  while (current) {
    const id = normalizeItemId(current?.id);
    if (!id || seen.has(id)) break;
    seen.add(id);
    upward.push(current);
    const parentId = visibleParentId(current, ids);
    if (!parentId) break;
    const parent = byId.get(parentId);
    if (!parent) break;
    current = parent;
  }
  return upward.reverse();
}

/**
 * Walk from hierarchy root down; first non-empty ancestor value wins.
 * Never inherits dueDate / targetDate / startDate (those stay item-local).
 */
export function effectiveInheritedField(item: any, items: any[], field: string): unknown {
  if (NON_INHERITED_DATE_FIELDS.has(field)) {
    return item?.[field] ?? null;
  }
  const chain = hierarchyChain(item, items);
  for (const node of chain) {
    const value = readInheritedField(node, field);
    if (!fieldValueEmpty(value)) return value;
  }
  return readInheritedField(item, field) ?? null;
}

export function effectivePriority(item: any, items: any[]): unknown {
  return effectiveInheritedField(item, items, "priority");
}

export function parentLinkPatch(parent: any | null) {
  if (!parent) return { parentId: null, epicId: null, featureId: null };
  const kind = hierarchyKind(parent);
  const id = normalizeItemId(parent?.id) || null;
  return {
    parentId: id,
    epicId: kind === "epic" ? id : normalizeItemId(parent?.epicId) || null,
    featureId: kind === "feature" ? id : normalizeItemId(parent?.featureId) || null,
  };
}

/** True when assigning `child` under `parent` would create a cycle. */
export function wouldCreateHierarchyCycle(child: any, parent: any, items: any[]): boolean {
  const childId = normalizeItemId(child?.id);
  const parentId = normalizeItemId(parent?.id);
  if (!childId || !parentId) return false;
  if (childId === parentId) return true;
  const ids = presentItemIds(items);
  const byId = new Map(items.map((item) => [normalizeItemId(item?.id), item]));
  let current: any = parent;
  const seen = new Set<string>();
  while (current) {
    const id = normalizeItemId(current?.id);
    if (!id || seen.has(id)) break;
    if (id === childId) return true;
    seen.add(id);
    const nextId = visibleParentId(current, ids);
    if (!nextId) break;
    current = byId.get(nextId);
  }
  return false;
}

export function allowedParentItems(child: any, items: any[] = []): any[] {
  const allowed = new Set(allowedParentKinds(hierarchyKind(child)));
  if (!allowed.size) return [];
  const childId = normalizeItemId(child?.id);
  const projectId = normalizeItemId(child?.projectId);
  return sortHierarchySiblings(
    items.filter((item) => {
      const id = normalizeItemId(item?.id);
      if (!id || id === childId) return false;
      if (!allowed.has(hierarchyKind(item))) return false;
      const itemProject = normalizeItemId(item?.projectId);
      // Never offer a parent from another project — it confuses My Work / cross-project pickers.
      if (projectId) return itemProject === projectId;
      return !itemProject;
    }),
  );
}
