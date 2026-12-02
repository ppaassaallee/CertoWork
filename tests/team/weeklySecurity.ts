import assert from "node:assert/strict";
import { initializeApp, deleteApp } from "firebase/app";
import { connectFirestoreEmulator, getFirestore, terminate, doc, setDoc, serverTimestamp } from "firebase/firestore";
import { timeStore } from "../../src/lib/time/storage";
import { reportingStore } from "../../src/lib/team/reportingStorage";
import { reportingWeeks } from "../../src/features/team/reportingCalendar";
import { teamBackend } from "./backendFixture";

let now = Date.parse("2026-12-10T16:00:00Z");
const backend = teamBackend("weekly-integrity", () => now);
const apps = ["owner", "member", "viewer", "outsider"].map(uid => {
  const app = initializeApp({ projectId: "demo-certo-time" }, "weekly-test-" + uid);
  const db = getFirestore(app);
  connectFirestoreEmulator(db, "127.0.0.1", 8097, { mockUserToken: { sub: uid, email: uid + "@example.com", email_verified: true } });
  return { app, db, report: reportingStore("w", db, backend.run(uid)) };
});
const [owner, member, viewer, outsider] = apps;
try {
  const reports = owner.report;
  const author = member.report;
  const supervisor = viewer.report;
  const [first, active, next] = reportingWeeks("2026-12");
  const ownHours = timeStore("w", "member", member.db);
  const entry = { id: "weekly_evidence_fixture", workspaceId: "w", userId: "member", sheetId: "default", projectId: "", itemId: "", date: "2026-12-09", description: "Reporting QA", minutes: 90, billable: false };
  assert.equal(await author.assignment("member"), null);
  const team = await reports.saveTeam("", "Engineering", "viewer");
  const otherTeam = await reports.saveTeam("", "Other", "owner");
  assert.deepEqual((await supervisor.teams(false, "viewer")).map(row => row.id), [team]);
  await assert.rejects(supervisor.teams(true, "viewer"));
  await assert.rejects(supervisor.saveTeam(team, "Forged", "viewer"));
  await assert.rejects(supervisor.assign("member", team));
  await assert.rejects(reports.assign("outsider", team));
  await reports.assign("member", team);
  assert.deepEqual((await supervisor.review(team, active.startMs, active.startMs)).members.map(row => row.id), ["member"]);
  await assert.rejects(supervisor.review(otherTeam, active.startMs, active.startMs));
  await assert.rejects(outsider.report.review(team, active.startMs, active.startMs));
  await assert.rejects(author.submit(active), /week_empty/);
  await ownHours.save(entry);
  await assert.rejects(setDoc(doc(member.db, `workspaces/w/time_users/member/weekly_receipts/${active.startMs}`), {
    startMs: active.startMs, evidenceId: entry.id, submittedAt: serverTimestamp(),
  }));
  await assert.rejects(author.submit(first));
  await author.submit(active);
  await assert.rejects(author.submit(active), /submission_conflict/);
  assert.equal((await supervisor.export(team, active.startMs, active.startMs)).members[0].rows[0].minutes, 90);
  await ownHours.save({ ...entry, minutes: 120 });
  assert.equal((await supervisor.export(team, active.startMs, active.startMs)).members[0].rows[0].minutes, 90);
  await author.submit(active, 1);
  await ownHours.remove(entry.id);
  const after = (await supervisor.export(team, active.startMs, active.startMs)).members[0];
  assert.equal(after.rows[0].minutes, 120);
  assert.equal(after.receipts[0].version, 2);
  await assert.rejects(timeStore("w", "member", viewer.db).timer());
  await assert.rejects(outsider.report.receipts("member", active.startMs, active.startMs));
  await reports.assign("member", otherTeam);
  const old = (await supervisor.export(team, active.startMs, active.startMs)).members[0];
  assert.equal(old.current, false);
  assert.equal(old.canExport, false);
  assert.equal(old.receipts[0].version, 2);
  assert.deepEqual(old.rows, []);
  assert.equal(old.periods[0].endMs, next.startMs);
  assert.deepEqual((await reports.review(otherTeam, active.startMs, active.startMs)).members[0].receipts, []);
  assert.equal((await reports.export(team, active.startMs, active.startMs)).members[0].rows[0].minutes, 120);
  await assert.rejects(supervisor.receipts("member", active.startMs, active.startMs));
  const closedReceipt = backend.database.doc(`workspaces/w/time_users/member/weekly_receipts/${next.startMs}`);
  await closedReceipt.set({ startMs: next.startMs, submittedAt: new Date("2026-12-18T12:00:00Z"), evidenceId: "legacy" });
  const legacy = (await reports.export(otherTeam, next.startMs, next.startMs)).members[0];
  assert.equal(legacy.receipts[0].version, 0);
  assert.deepEqual(legacy.rows, []);
  now = Date.parse("2027-01-01T06:00:00Z");
  await assert.rejects(author.submit(active, 2), /week_closed/);
  console.log("PASS: immutable snapshot versions, deadline, historical compliance preserved, former supervisor receives status only");
} finally {
  for (const { db, app } of apps) {
    await terminate(db);
    await deleteApp(app);
  }
  await backend.close();
}
