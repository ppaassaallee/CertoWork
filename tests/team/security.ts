import assert from "node:assert/strict";
import { initializeApp, deleteApp } from "firebase/app";
import {
  connectFirestoreEmulator,
  getFirestore,
  terminate,
  doc,
  getDoc,
  setDoc,
  serverTimestamp,
} from "firebase/firestore";
import { teamStore } from "../../src/lib/team/storage";
import {
  scopeKey,
  type Allocation,
  type Raci,
} from "../../src/features/team/model";
assert.equal(
  process.env.FIRESTORE_EMULATOR_HOST,
  "127.0.0.1:8097",
  "Only run against the named local emulator",
);
const week = "2026-11-30";
const apps = ["owner", "member", "viewer", "outsider"].map((uid) => {
  const app = initializeApp(
    { projectId: "demo-certo-time" },
    `team-test-${uid}`,
  );
  const db = getFirestore(app);
  connectFirestoreEmulator(db, "127.0.0.1", 8097, {
    mockUserToken: {
      sub: uid,
      email: `${uid}@example.com`,
      email_verified: true,
    },
  });
  return { app, db, store: teamStore("w", uid, uid === "owner", db) };
});
const [owner, member, viewer, outsider] = apps;
const scopeId = await scopeKey("p", "public", "Implementation");
const row: Allocation = {
  id: "",
  personId: "member",
  projectId: "p",
  itemId: "public",
  activity: "Implementation",
  contribution: "direct",
  minutes: 1200,
  scopeId,
  revision: 0,
};
const raci: Raci = {
  id: scopeId,
  projectId: "p",
  itemId: "public",
  activity: "Implementation",
  accountable: "owner",
  responsible: ["member"],
  consulted: [],
  informed: ["viewer"],
  revision: 0,
};
try {
  await owner.store.capacity(week, {
    id: "member",
    minutes: 2400,
    unavailable: 240,
    reserve: 240,
    revision: 0,
  });
  const saved = await owner.store.save(week, row, raci, [
    "owner",
    "member",
    "viewer",
  ]);
  assert.equal((await owner.store.load(week)).allocations.length, 1);
  assert.equal((await member.store.load(week)).allocations.length, 1);
  assert.equal((await viewer.store.load(week)).allocations.length, 0);
  assert.equal((await member.store.raci(scopeId))?.accountable, "owner");
  assert.equal((await viewer.store.raci(scopeId))?.informed[0], "viewer");
  await assert.rejects(outsider.store.load(week));
  await assert.rejects(
    getDoc(
      doc(viewer.db, `workspaces/w/team_weeks/${week}/allocations/${saved.id}`),
    ),
  );
  await assert.rejects(
    owner.store.save(week, row, raci, ["owner", "member", "viewer"]),
    /plan_conflict/,
  );
  // A forged client-side manager flag never confers permission to write.
  const forged = teamStore("w", "member", true, member.db);
  await assert.rejects(
    forged.capacity(week, {
      id: "member",
      minutes: 2400,
      unavailable: 0,
      reserve: 0,
      revision: 1,
    }),
  );
  await assert.rejects(
    setDoc(doc(member.db, `workspaces/w/team_raci/${scopeId}`), {
      ...raci,
      updatedAt: serverTimestamp(),
      revision: 2,
    }),
  );
  // Raw writes bypass model validation to verify actual server rules.
  const rawCapacity = doc(
    owner.db,
    `workspaces/w/team_weeks/${week}/capacities/outsider`,
  );
  await assert.rejects(
    setDoc(rawCapacity, {
      personId: "outsider",
      minutes: 2400,
      unavailable: 0,
      reserve: 0,
      revision: 1,
      updatedAt: serverTimestamp(),
    }),
  );
  const foreignId = await scopeKey("foreign", "", "Foreign work");
  await assert.rejects(
    owner.store.save(
      week,
      { ...row, projectId: "foreign", itemId: "", scopeId: foreignId },
      { ...raci, id: foreignId, projectId: "foreign", itemId: "" },
      ["owner", "member", "viewer"],
    ),
  );
  await assert.rejects(
    setDoc(doc(owner.db, `workspaces/w/team_raci/invalid`), {
      projectId: "p",
      itemId: "",
      activity: "Invalid",
      accountable: "owner",
      responsible: [],
      consulted: [],
      informed: [],
      revision: 1,
      updatedAt: serverTimestamp(),
    }),
  );
  await assert.rejects(
    setDoc(doc(owner.db, `workspaces/w/team_raci/invalid-person`), {
      projectId: "p",
      itemId: "",
      activity: "Invalid",
      accountable: "owner",
      responsible: ["outsider"],
      consulted: [],
      informed: [],
      revision: 1,
      updatedAt: serverTimestamp(),
    }),
  );
  await owner.store.remove(week, saved);
  assert.equal((await owner.store.load(week)).allocations.length, 0);
  // Upper bound of six real participants, with an admin (not the workspace owner).
  const seedBase =
    "http://127.0.0.1:8097/v1/projects/demo-certo-time/databases/(default)/documents";
  for (const uid of ["viewer", "four", "five", "six"]) {
    const response = await fetch(`${seedBase}/workspace_members/w_${uid}`, {
      method: "PATCH",
      headers: {
        Authorization: "Bearer owner",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        fields: {
          workspaceId: { stringValue: "w" },
          userId: { stringValue: uid },
          status: { stringValue: "active" },
          role: { stringValue: uid === "viewer" ? "admin" : "member" },
        },
      }),
    });
    assert.equal(response.status, 200);
  }
  const adminStore = teamStore("w", "viewer", true, viewer.db);
  const largeId = await scopeKey("p", "public", "Six participants");
  const largeRaci = {
    ...raci,
    id: largeId,
    activity: "Six participants",
    accountable: "viewer",
    responsible: ["member", "four"],
    consulted: ["five"],
    informed: ["six", "owner"],
  };
  await adminStore.save(
    week,
    { ...row, scopeId: largeId, activity: "Six participants" },
    largeRaci,
    ["owner", "viewer", "member", "four", "five", "six"],
  );
  assert.equal((await adminStore.load(week)).allocations.length, 1);
  console.log(
    "PASS: six-participant RACI with non-owner admin, within rule evaluation/read budgets",
  );
  console.log(
    "PASS: owner plans, members read only own allocations, viewer RACI, outsider denied, forged manager denied, atomic revisions, foreign target denied, invalid RACI denied, nonmember denied, explicit removal",
  );
} finally {
  for (const { db, app } of apps) {
    await terminate(db);
    await deleteApp(app);
  }
}
