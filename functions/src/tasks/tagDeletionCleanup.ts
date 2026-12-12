import type { Firestore, QueryDocumentSnapshot } from "firebase-admin/firestore";

/** Delete references by exact ID; never delete work or guess from display names. */
export async function removeDeletedTag(db: Firestore, workspaceId: string, tagId: string, arrayRemove: (id: string) => unknown) {
  if (!workspaceId || !tagId) return;
  const writer = db.bulkWriter();
  const updates: Promise<unknown>[] = [];
  const check = async () => {
    await writer.flush();
    const failures = (await Promise.all(updates.splice(0))).filter(error => error && (error as { code?: number }).code !== 5);
    if (failures.length) throw new Error("Could not remove every tag reference; retry the event.");
  };
  try {
    for (const field of ["tagIds", "categoryIds", "tags", "labels"]) {
      const query = db.collection("tasks").where("workspaceId", "==", workspaceId).where(field, "array-contains", tagId);
      for await (const snap of query.stream() as unknown as AsyncIterable<QueryDocumentSnapshot>) {
        updates.push(writer.update(snap.ref, { [field]: arrayRemove(tagId) }).then(() => null, error => error));
        if (updates.length >= 200) await check();
      }
    }
    await check();
  } finally {
    await writer.close();
  }
}
