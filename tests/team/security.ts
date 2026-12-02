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
import { teamCoordination } from "../../src/lib/team/coordination";
import { timeStore } from "../../src/lib/time/storage";
import { teamBackend } from "./backendFixture";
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
const backend = teamBackend("planning-integrity");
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
  return { app, db, store: teamStore("w", uid, uid === "owner", db, backend.run(uid)) };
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
  const coordination = teamCoordination("w", owner.db);
  const externalId = "external_" + "ab".repeat(16);
  await assert.rejects(
    teamCoordination("w", member.db).addPerson(externalId, "External QA"),
  );
  await coordination.addPerson(externalId, "External QA");
  assert.deepEqual(await coordination.loadPeople(), [
    { id: externalId, name: "External QA" },
  ]);
  await assert.rejects(teamCoordination("w", member.db).loadPeople());
  await owner.store.capacity(week, {
    id: externalId,
    minutes: 600,
    unavailable: 0,
    reserve: 0,
    revision: 0,
  });
  const externalScope = await scopeKey(
    "p",
    "public",
    "External implementation",
  );
  const externalAllocation = await owner.store.save(
    week,
    {
      ...row,
      personId: externalId,
      minutes: 500,
      scopeId: externalScope,
      activity: "External implementation",
    },
    {
      ...raci,
      id: externalScope,
      activity: "External implementation",
      responsible: [externalId],
    },
    ["owner", externalId, "viewer"],
  );
  await owner.store.remove(week, externalAllocation);
  const ownerReview = timeStore("w", "member", owner.db);
  assert.equal(
    (await ownerReview.loadWeek("2026-11-24", "2026-11-24")).rows.length,
    1,
  );
  await assert.rejects(ownerReview.remove("e"));
  await assert.rejects(ownerReview.timer());
  await assert.rejects(
    timeStore("other", "outsider", owner.db).loadWeek(
      "2026-11-24",
      "2026-11-24",
      undefined,
      true,
    ),
  );
  const submission = {
    senderId: "member",
    recipientId: "viewer",
    from: "2026-11-24",
    to: "2026-11-24",
    rows: [
      {
        date: "2026-11-24",
        description: "QA snapshot",
        minutes: 90,
        billable: true,
        project: "",
        sheet: "",
      },
    ],
  };
  const sender = teamCoordination("w", member.db);
  await sender.send("fixture-report", submission);
  assert.equal(
    (await teamCoordination("w", viewer.db).inbox("viewer")).rows[0].rows[0]
      .minutes,
    90,
  );
  await assert.rejects(coordination.inbox("viewer"));
  await assert.rejects(
    sender.send("forged-sender", { ...submission, senderId: "owner" }),
  );
  await assert.rejects(
    sender.send("foreign-recipient", {
      ...submission,
      recipientId: "outsider",
    }),
  );
  await assert.rejects(
    sender.send("external-recipient", {
      ...submission,
      recipientId: externalId,
    }),
  );
  await assert.rejects(sender.send("fixture-report", submission)); // immutable; no duplicate retry
  console.log(
    "PASS: owner-only hours review, recipient-only inbox, immutable submission, and external planning without membership",
  );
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
  const forged = teamStore("w", "member", true, member.db, backend.run("member"));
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
  const adminStore = teamStore("w", "viewer", true, viewer.db, backend.run("viewer"));
  await assert.rejects(
    timeStore("w", "member", viewer.db).loadWeek(
      "2026-11-24",
      "2026-11-24",
      undefined,
      true,
    ),
  );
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
  const raceWeek = "2027-01-04";
  const concurrent = async (activity: string) => {
    const key = await scopeKey("p", "public", activity);
    return owner.store.save(raceWeek, { ...row, activity, scopeId: key, minutes: 1800 },
      { ...raci, id: key, activity }, ["owner", "member", "viewer"]);
  };
  const race = await Promise.allSettled([concurrent("Race Alpha"), concurrent("Race Beta")]);
  const succeeded = race.filter(result => result.status === "fulfilled");
  assert.equal(succeeded.length, 1);
  assert.match(String(race.find(result => result.status === "rejected")?.reason), /over_capacity/);
  assert.equal((await owner.store.load(raceWeek)).allocations.reduce((sum, row) => sum + row.minutes, 0), 1800);
  await assert.rejects(owner.store.capacity(raceWeek, { id: "member", minutes: 1200, unavailable: 0, reserve: 0, revision: 0 }), /over_capacity/);
  const validCap = { personId: "member", minutes: 2400, unavailable: 0, reserve: 0, revision: 1, updatedAt: serverTimestamp() };
  await assert.rejects(setDoc(doc(owner.db, `workspaces/w/team_weeks/${raceWeek}/capacities/member`), validCap));
  await assert.rejects(backend.run("owner", true)({ workspaceId: "w", action: "capacity", week: raceWeek,
    value: { id: "member", minutes: 2400, unavailable: 0, reserve: 0, revision: 0 } }));
  const legacyWeek = "2027-01-11";
  await backend.database.doc(`workspaces/w/team_weeks/${legacyWeek}/allocations/legacy`).set({
    ...row, id: "legacy", minutes: 2500, revision: 1,
  });
  assert.equal((await owner.store.load(legacyWeek)).allocations[0].minutes, 2500);
  await assert.rejects(owner.store.capacity(legacyWeek, { id: "member", minutes: 2400, unavailable: 0, reserve: 0, revision: 0 }), /over_capacity/);
  console.log("PASS: concurrent plans share a transactional capacity limit, reductions respect planned hours, direct writes denied");
  console.log(
    "PASS: six-participant RACI with non-owner admin, within rule evaluation/read budgets",
  );
  console.log(
    "PASS: owner plans, members read only own allocations, viewer RACI, outsider denied, forged manager denied, atomic revisions, foreign target denied, invalid RACI denied, nonmember denied, explicit removal",
  );
} finally {
  await backend.close();
  for (const { db, app } of apps) {
    await terminate(db);
    await deleteApp(app);
  }
}
