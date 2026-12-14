import { FieldValue } from "firebase-admin/firestore";
import { onDocumentDeleted } from "firebase-functions/v2/firestore";
import { CERTO_FIRESTORE_DATABASE, getCertoFirestore } from "../firestore";
import { removeDeletedTag } from "./tagDeletionCleanup";

export const onTagDeleted = onDocumentDeleted(
  { document: "categories/{tagId}", database: CERTO_FIRESTORE_DATABASE, region: "us-central1", retry: true },
  async event => {
    const row = event.data?.data();
    if (!row || !["tag", "tags", "category"].includes(String(row.group || "tag").toLowerCase())) return;
    await removeDeletedTag(getCertoFirestore(), String(row.workspaceId || ""), event.params.tagId, id => FieldValue.arrayRemove(id));
  },
);
