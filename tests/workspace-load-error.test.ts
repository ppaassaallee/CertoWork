import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  firestoreUsageConsoleUrl,
  isFirestoreQuotaError,
  workspaceRecoveryMessage,
  workspaceRecoveryReason,
} from "../src/lib/workspaceLoadError";

test("quota failures are identified and explained without blaming the user", () => {
  const error = { code: "resource-exhausted", message: "Quota exceeded." };
  assert.equal(isFirestoreQuotaError(error), true);
  assert.match(workspaceRecoveryMessage(workspaceRecoveryReason(error), "en"), /reached a usage limit/);
});

test("recovery distinguishes failures from invitation and approval and uses the chosen language", () => {
  assert.equal(workspaceRecoveryReason({ code: "firestore/resource-exhausted" }), "usage");
  assert.equal(workspaceRecoveryReason(new Error("Missing or insufficient permissions")), "membership");
  assert.equal(workspaceRecoveryReason({ code: "firestore/unavailable" }), "temporary");
  assert.equal(workspaceRecoveryReason(new Error("offline")), "temporary");
  assert.equal(workspaceRecoveryReason(null), "unknown");
  assert.match(workspaceRecoveryMessage("usage", "es"), /límite de uso/);
  assert.match(workspaceRecoveryMessage("membership", "es"), /membresía/);
  assert.match(workspaceRecoveryMessage("temporary", "es"), /no eliminó tus registros/);
  assert.match(workspaceRecoveryMessage("invite", "es"), /misma dirección/);
  assert.match(workspaceRecoveryMessage("approval", "en"), /awaiting approval/);
});

test("other workspace failures keep an appropriate recovery message", () => {
  assert.match(workspaceRecoveryMessage(workspaceRecoveryReason({ code: "permission-denied" }), "en"), /membership/);
  assert.equal(workspaceRecoveryReason(new Error("Workspace owner lookup timed out")), "temporary");
});

test("workspace boot resumes the last workspace without waiting on collection scans", () => {
  const auth = readFileSync(resolve("src/lib/AuthContext.tsx"), "utf8");
  assert.match(auth, /Stored workspace lookup/);
  assert.match(auth, /activeWorkspaceId/);
  assert.match(auth, /openedFromStoredResume/);
  assert.match(auth, /if \(openedFromStoredResume \|\| openedEarly\)/);
  assert.match(auth, /getDoc\(doc\(db, 'workspaces', storedId\)\)/);
});

test("workspace reads do not wait on a multi-tab IndexedDB lease", () => {
  const firebaseSource = readFileSync(resolve("src/lib/firebase.ts"), "utf8");
  assert.match(firebaseSource, /memoryLocalCache/);
  assert.doesNotMatch(firebaseSource, /persistentMultipleTabManager/);
  assert.doesNotMatch(firebaseSource, /persistentLocalCache/);
});

test("usage console URL points at the Certo Firebase project", () => {
  assert.match(firestoreUsageConsoleUrl(), /gen-lang-client-0277783597/);
  assert.match(firestoreUsageConsoleUrl(), /usage\/details/);
});
