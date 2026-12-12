export type ProjectDisposition = "archive_items" | "move_items" | "keep_open";
export type ProjectLifecycleOperation = "archive" | "delete";
export type ProjectLifecycleItem = {
  id: string;
  status?: unknown;
  deletedAt?: unknown;
  archived?: unknown;
  deleted?: unknown;
  parentId?: unknown;
  epicId?: unknown;
  featureId?: unknown;
};

const text = (value: unknown) => typeof value === "string" ? value.trim() : "";

export function projectLifecycleState(row: ProjectLifecycleItem) {
  const status = text(row.status).toLowerCase();
  if (row.deletedAt || row.deleted || status === "deleted") return "deleted";
  if (row.archived || status === "archived") return "archived";
  return status || "planning";
}

export function isOpenProjectLifecycleItem(row: ProjectLifecycleItem) {
  return !["archived", "deleted", "completed", "done", "closed", "canceled", "cancelled"].includes(projectLifecycleState(row));
}

/** Move whole connected trees that contain open work, never split a parent from its children. */
export function planProjectLifecycle(
  items: ProjectLifecycleItem[],
  operation: ProjectLifecycleOperation,
  disposition: ProjectDisposition,
  destinationId?: string,
) {
  const byId = new Map(items.map((row) => [row.id, row]));
  const adjacent = new Map(items.map(({ id }) => [id, new Set<string>()]));
  for (const row of items) {
    for (const field of [row.parentId, row.featureId, row.epicId]) {
      const parent = text(field);
      if (!byId.has(parent) || parent === row.id) continue;
      adjacent.get(row.id)!.add(parent);
      adjacent.get(parent)!.add(row.id);
    }
  }
  const openRows = items.filter(isOpenProjectLifecycleItem);
  const moving = new Set<string>();
  if (disposition === "move_items") {
    const stack = openRows.map((row) => row.id);
    while (stack.length) {
      const id = stack.pop()!;
      if (moving.has(id)) continue;
      moving.add(id);
      for (const other of adjacent.get(id) || []) if (!moving.has(other)) stack.push(other);
    }
  }
  return items.flatMap((row) => {
    const patch: Record<string, unknown> = {};
    if (moving.has(row.id)) patch.projectId = destinationId;
    else if (operation === "delete") patch.projectId = null;
    if (disposition === "archive_items" && isOpenProjectLifecycleItem(row)) {
      patch.previousStatus = text(row.status) || "backlog";
      patch.status = "archived";
    }
    return Object.keys(patch).length ? [{ id: row.id, patch }] : [];
  });
}

export function canManageProjectLifecycle(
  workspaceId: string, uid: string, ownerId: unknown, project: { projectManagerId?: unknown }, member?: { status?: unknown; userId?: unknown; workspaceId?: unknown; role?: unknown },
) {
  if (ownerId === uid) return true;
  if (!member || member.userId !== uid || member.workspaceId !== workspaceId ||
      !["active", "accepted"].includes(text(member.status)) || member.role === "viewer") return false;
  return project.projectManagerId === uid || project.projectManagerId === `${workspaceId}_${uid}`;
}
