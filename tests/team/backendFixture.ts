import assert from "node:assert/strict";
import { createRequire } from "node:module";
import type { TeamCommand } from "../../src/lib/team/commands";

const load = createRequire(import.meta.url);
const functionsLoad = createRequire(new URL("../../functions/package.json", import.meta.url));
export function teamBackend(name: string, clock: () => number = Date.now) {
  assert.equal(process.env.FIRESTORE_EMULATOR_HOST, "127.0.0.1:8097", "Only run against the local emulator");
  const { initializeApp, deleteApp } = functionsLoad("firebase-admin/app");
  const { getFirestore } = functionsLoad("firebase-admin/firestore");
  const { runTeamWork } = load("../../functions/lib/teamWork.js");
  const app = initializeApp({ projectId: "demo-certo-time" }, name);
  const database = getFirestore(app);
  return {
    database,
    run: (uid: string, portal = false): TeamCommand => input => runTeamWork(database, { uid, portal, email: uid + "@example.com" }, input, clock),
    async close() { await database.terminate(); await deleteApp(app); },
  };
}
