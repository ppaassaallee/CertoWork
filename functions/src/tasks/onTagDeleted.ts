import { FieldValue, type Firestore, type QueryDocumentSnapshot } from "firebase-admin/firestore";
import { onDocumentDeleted } from "firebase-functions/v2/firestore";
import { CERTO_FIRESTORE_DATABASE, getCertoFirestore } from "../firestore";

/** Delete references by exact ID; never delete work or guess from display names. */
export async function removeDeletedTag(db: Firestore, workspaceId: string, tagId: string) {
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
        // A promise is handled immediately; flush waits for BulkWriter before reporting failures.
        updates.push(writer.update(snap.ref, { [field]: FieldValue.arrayRemove(tagId) }).then(() => null, error => error));
        if (updates.length >= 200) await check();
      }
    }
  } finally {
    await writer.close();
  }
  const failures = (await Promise.all(updates)).filter(error => error && (error as { code?: number }).code !== 5);
  if (failures.length) throw new Error("Could not remove every tag reference; retry the event.");
}

export const onTagDeleted = onDocumentDeleted(
  { document: "categories/{tagId}", database: CERTO_FIRESTORE_DATABASE, region: "us-central1", retry: true },
  async event => {
    const row = event.data?.data();
    if (!row || !["tag", "tags", "category"].includes(String(row.group || "tag").toLowerCase())) return;
    await removeDeletedTag(getCertoFirestore(), String(row.workspaceId || ""), event.params.tagId);
  },
);
