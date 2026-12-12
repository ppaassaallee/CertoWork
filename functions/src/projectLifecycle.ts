import { createHash } from "node:crypto";
import { FieldValue, Timestamp, type Firestore } from "firebase-admin/firestore";
import { HttpsError, onCall } from "firebase-functions/v2/https";
import { z } from "zod";
import { getCertoFirestore } from "./firestore";
import { canManageProjectLifecycle, isOpenProjectLifecycleItem, planProjectLifecycle, projectLifecycleState, type ProjectLifecycleItem } from "./projectLifecyclePlan";

const MAX_ITEMS = 400;
const id = z.string().regex(/^[^/]{1,128}$/).refine((value) => value !== "." && value !== "..");
const command = z.object({
  workspaceId: id,
  projectIds: z.array(id).min(1).max(20),
  operation: z.enum(["archive", "delete"]),
  confirm: z.object({
    version: z.string().regex(/^[a-f0-9]{64}$/),
    disposition: z.enum(["archive_items", "move_items", "keep_open"]),
    destinationId: id.optional(),
  }).optional(),
});

export async function runProjectLifecycle(db: Firestore, identity: { uid?: string; portal?: boolean }, input: unknown) {
  const uid = identity.uid;
  if (!uid || !id.safeParse(uid).success || identity.portal === true) {
    throw new HttpsError("unauthenticated", "project_lifecycle_auth");
  }
  const parsed = command.safeParse(input);
  if (!parsed.success) throw new HttpsError("invalid-argument", "project_lifecycle_input");
  const { workspaceId, operation, confirm } = parsed.data;
  const projectIds = [...new Set(parsed.data.projectIds)].sort();
  const now = Date.now();
  return db.runTransaction(async (tx) => {
    const [workspace, member, ...sources] = await tx.getAll(
      db.doc(`workspaces/${workspaceId}`),
      db.doc(`workspace_members/${workspaceId}_${uid}`),
      ...projectIds.map((projectId) => db.doc(`projects/${projectId}`)),
    );
    const owner = workspace.get("ownerId");
    const membership = member.data();
    for (const source of sources) {
      const project = source.data();
      if (!workspace.exists || !project || project.workspaceId !== workspaceId ||
          !canManageProjectLifecycle(workspaceId, uid, owner, project, membership)) {
        throw new HttpsError("permission-denied", "project_lifecycle_access");
      }
      const state = projectLifecycleState({ ...project, id: source.id });
      if (state === "deleted" || (operation === "archive" && state === "archived")) {
        throw new HttpsError("failed-precondition", "project_lifecycle_changed");
      }
    }
    const destinationId = confirm?.destinationId;
    if (confirm?.disposition === "move_items") {
      if (!destinationId || projectIds.includes(destinationId)) throw new HttpsError("invalid-argument", "project_lifecycle_destination");
      const destination = (await tx.get(db.doc(`projects/${destinationId}`))).data();
      if (!destination || destination.workspaceId !== workspaceId ||
          !canManageProjectLifecycle(workspaceId, uid, owner, destination, membership) ||
          ["archived", "deleted", "completed", "done", "closed", "cancelled", "canceled"].includes(projectLifecycleState({ ...destination, id: destinationId }))) {
        throw new HttpsError("failed-precondition", "project_lifecycle_destination");
      }
    }
    const snapshots = [];
    let total = 0;
    for (const source of sources) {
      const snapshot = await tx.get(db.collection("tasks").where("workspaceId", "==", workspaceId)
        .where("projectId", "==", source.id).limit(MAX_ITEMS - total + 1));
      total += snapshot.size;
      if (total > MAX_ITEMS) throw new HttpsError("resource-exhausted", "project_lifecycle_limit");
      snapshots.push(snapshot);
    }
    const linked = snapshots.flatMap((snapshot) => snapshot.docs);
    // Project managers must not gain visibility into someone else's private work.
    if (owner !== uid && linked.some((row) => row.get("visibility") === "private" &&
      ![row.get("userId"), row.get("createdBy"), row.get("ownerId")].includes(uid))) {
      throw new HttpsError("permission-denied", "project_lifecycle_access");
    }
    const rows = linked.map((row) => ({ ...row.data(), id: row.id }) as ProjectLifecycleItem);
    const version = createHash("sha256").update(JSON.stringify([
      operation,
      [...sources, ...linked].map((row) => [row.ref.path, row.updateTime?.seconds, row.updateTime?.nanoseconds])
        .sort(([a], [b]) => String(a).localeCompare(String(b))),
    ])).digest("hex");
    const preview = { version, openCount: rows.filter(isOpenProjectLifecycleItem).length, linkedCount: total };
    if (!confirm) return preview;
    if (version !== confirm.version) throw new HttpsError("aborted", "project_lifecycle_changed");
    const changes = planProjectLifecycle(rows, operation, confirm.disposition, destinationId);
    for (const { id: itemId, patch } of changes) {
      tx.update(db.doc(`tasks/${itemId}`), {
        ...patch,
        ...(patch.status === "archived" ? { archivedAt: FieldValue.serverTimestamp() } : {}),
        updatedAt: FieldValue.serverTimestamp(),
      });
    }
    for (const source of sources) {
      const previousStatus = projectLifecycleState({ ...source.data(), id: source.id });
      tx.update(source.ref, {
        status: operation === "archive" ? "archived" : "deleted",
        previousStatus,
        archivedAt: operation === "archive" ? FieldValue.serverTimestamp() : null,
        ...(operation === "delete" ? {
          deletedAt: Timestamp.fromMillis(now),
          purgeAfter: Timestamp.fromMillis(now + 30 * 86_400_000),
        } : {}),
        updatedAt: FieldValue.serverTimestamp(),
      });
    }
    return { ...preview, updatedItems: changes.length };
  });
}

export const projectLifecycleCommand = onCall({ region: "us-central1" }, (request) => runProjectLifecycle(
  getCertoFirestore(),
  { uid: request.auth?.uid, portal: request.auth?.token.portal === true },
  request.data,
));
