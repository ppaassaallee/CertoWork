import assert from "node:assert/strict";
import { createRequire } from "node:module";

const host = process.env.FIRESTORE_EMULATOR_HOST;
assert.equal(host, "127.0.0.1:8101", "Run only on the local project lifecycle emulator");
const projectId = "demo-certo-project-lifecycle";
const req = createRequire(new URL("../../functions/package.json", import.meta.url));
const { initializeApp, deleteApp } = req("firebase-admin/app");
const { getFirestore, Timestamp } = req("firebase-admin/firestore");
const { runProjectLifecycle } = req("./lib/projectLifecycle.js");
const app = initializeApp({ projectId });
const db = getFirestore(app);

const token = (uid) => {
  const encode = (data) => Buffer.from(JSON.stringify(data)).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  return `${encode({ alg: "none", typ: "JWT" })}.${encode({
    sub: uid, user_id: uid, email: `${uid}@example.test`, aud: projectId,
    iss: `https://securetoken.google.com/${projectId}`, iat: now, exp: now + 3600,
    firebase: { sign_in_provider: "password" },
  })}.`;
};

async function createTaskWithClientRules(uid, id, target, expected) {
  const dbPath = `projects/${projectId}/databases/(default)`;
  const response = await fetch(`http://${host}/v1/${dbPath}/documents:commit`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token(uid)}`, "Content-Type": "application/json" },
    body: JSON.stringify({ writes: [{
      update: { name: `${dbPath}/documents/tasks/${id}`, fields: {
        userId: { stringValue: uid }, workspaceId: { stringValue: "w" }, title: { stringValue: id },
        status: { stringValue: "todo" }, projectId: { stringValue: target },
        createdAt: { timestampValue: "2026-12-12T10:00:00Z" },
      } },
      currentDocument: { exists: false },
    }] }),
  });
  assert.equal(response.status, expected, (await response.text()).slice(0, 700));
}

try {
  await db.doc("workspaces/w").set({ ownerId: "lead" });
  await db.doc("workspaces/other").set({ ownerId: "outside" });
  await db.doc("workspace_members/w_manager").set({ workspaceId: "w", userId: "manager", status: "active", role: "member" });
  for (const id of ["source", "dest", "keep", "archive"]) {
    await db.doc(`projects/${id}`).set({ userId: "lead", workspaceId: "w", status: "active", projectManagerId: "w_manager" });
  }
  await db.doc("projects/foreign").set({ userId: "outside", workspaceId: "other", status: "active" });
  const put = (id, fields) => db.doc(`tasks/${id}`).set({
    userId: "lead", workspaceId: "w", title: id, status: "todo",
    createdAt: Timestamp.fromMillis(1_700_000_000_000), ...fields,
  });
  await put("epic", { projectId: "source", status: "done" });
  await put("feature", { projectId: "source", parentId: "epic" });
  await put("history", { projectId: "source", status: "done" });
  const op = { workspaceId: "w", operation: "delete", projectIds: ["source"] };
  const lead = { uid: "lead" };
  await assert.rejects(runProjectLifecycle(db, { uid: "outside" }, op), { code: "permission-denied" });
  await assert.rejects(runProjectLifecycle(db, { uid: "lead", portal: true }, op), { code: "unauthenticated" });
  const preview = await runProjectLifecycle(db, { uid: "manager" }, op);
  assert.equal(preview.openCount, 1);
  assert.equal(preview.linkedCount, 3);
  await db.doc("tasks/feature").update({ title: "Updated after preview" });
  await assert.rejects(runProjectLifecycle(db, lead, { ...op, confirm: { version: preview.version, disposition: "keep_open" } }), { code: "aborted" });
  assert.equal((await db.doc("projects/source").get()).get("status"), "active");
  const next = await runProjectLifecycle(db, lead, op);
  await assert.rejects(runProjectLifecycle(db, lead, { ...op, confirm: {
    version: next.version, disposition: "move_items", destinationId: "foreign",
  } }), { code: "failed-precondition" });
  await runProjectLifecycle(db, lead, { ...op, confirm: {
    version: next.version, disposition: "move_items", destinationId: "dest",
  } });
  assert.equal((await db.doc("projects/source").get()).get("status"), "deleted");
  assert.equal((await db.doc("tasks/epic").get()).get("projectId"), "dest");
  assert.equal((await db.doc("tasks/feature").get()).get("parentId"), "epic");
  assert.equal((await db.doc("tasks/feature").get()).get("projectId"), "dest");
  assert.equal((await db.doc("tasks/history").get()).get("projectId"), null);
  assert.equal((await db.doc("tasks/history").get()).get("status"), "done");
  await put("archive-item", { projectId: "archive" });
  const archive = { workspaceId: "w", operation: "archive", projectIds: ["archive"] };
  const archivePreview = await runProjectLifecycle(db, lead, archive);
  await runProjectLifecycle(db, lead, { ...archive, confirm: { version: archivePreview.version, disposition: "archive_items" } });
  assert.equal((await db.doc("tasks/archive-item").get()).get("status"), "archived");
  await put("keep-item", { projectId: "keep" });
  const keep = { workspaceId: "w", operation: "archive", projectIds: ["keep"] };
  const keepPreview = await runProjectLifecycle(db, lead, keep);
  await runProjectLifecycle(db, lead, { ...keep, confirm: { version: keepPreview.version, disposition: "keep_open" } });
  assert.equal((await db.doc("tasks/keep-item").get()).get("status"), "todo");
  assert.equal((await db.doc("tasks/keep-item").get()).get("projectId"), "keep");
  await createTaskWithClientRules("lead", "with-live", "dest", 200);
  await createTaskWithClientRules("lead", "with-deleted", "source", 403);
  await createTaskWithClientRules("lead", "with-archived", "archive", 403);
  await createTaskWithClientRules("lead", "with-foreign", "foreign", 403);
  await createTaskWithClientRules("lead", "with-missing", "missing", 403);
  console.log("Project lifecycle transaction, permissions, all dispositions and client rules passed.");
} finally {
  await db.terminate();
  await deleteApp(app);
}
