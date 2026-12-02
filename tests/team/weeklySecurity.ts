import assert from "node:assert/strict";
import { initializeApp, deleteApp } from "firebase/app";
import { connectFirestoreEmulator, getFirestore, terminate, doc, setDoc, serverTimestamp } from "firebase/firestore";
import { timeStore } from "../../src/lib/time/storage";
import { reportingStore } from "../../src/lib/team/reportingStorage";
import { reportingToday, reportingWeeks } from "../../src/features/team/reportingCalendar";

assert.equal(process.env.FIRESTORE_EMULATOR_HOST, "127.0.0.1:8097", "Only run against the local emulator");
const apps = ["owner", "member", "viewer", "outsider"].map(uid => {
  const app = initializeApp({ projectId: "demo-certo-time" }, "weekly-test-" + uid);
  const db = getFirestore(app);
  connectFirestoreEmulator(db, "127.0.0.1", 8097, { mockUserToken: { sub: uid, email: uid + "@example.com", email_verified: true } });
  return { app, db };
});
const [owner, member, viewer, outsider] = apps;
try {
  const reports = reportingStore("w", owner.db);
  const author = reportingStore("w", member.db);
  const supervisor = reportingStore("w", viewer.db);
  const today = reportingToday();
  const month = today.slice(0, 7);
  const active = reportingWeeks(month).find(row => row.from <= today && row.to >= today)!;
  const previousMonth = new Date(Date.parse(month + "-01T00:00:00Z") - 1000).toISOString().slice(0, 7);
  const closed = reportingWeeks(previousMonth).at(-1)!;
  const ownHours = timeStore("w", "member", member.db);
  const entry = { workspaceId: "w", userId: "member", sheetId: "default", projectId: "", itemId: "", description: "Reporting QA", minutes: 90, billable: false };
  assert.equal(await author.assignment("member"), null);
  const team = await reports.saveTeam("", "Engineering", "viewer");
  const otherTeam = await reports.saveTeam("", "Other", "owner");
  assert.deepEqual((await supervisor.teams(false, "viewer")).map(row => row.id), [team]);
  await assert.rejects(supervisor.teams(true, "viewer"));
  await assert.rejects(supervisor.saveTeam(team, "Forged", "viewer"));
  await assert.rejects(supervisor.assign("member", team, closed.startMs));
  await assert.rejects(reports.assign("outsider", team, closed.startMs));
  await reports.assign("member", team, closed.startMs);
  assert.deepEqual((await supervisor.members(team)).map(row => row.id), ["member"]);
  await assert.rejects(supervisor.members(otherTeam));
  await assert.rejects(reportingStore("w", outsider.db).members(team));
  await assert.rejects(supervisor.hours("four", active.from, active.to));
  await assert.rejects(author.submit("member", active), /week_empty/);
  await ownHours.save({ ...entry, id: "qa_closed", date: closed.to });
  await ownHours.save({ ...entry, id: "qa_active", date: active.to });
  const forge = (date: number, evidenceId: string) =>
    setDoc(doc(member.db, `workspaces/w/time_users/member/weekly_receipts/${date}`), {
      startMs: date, evidenceId, submittedAt: serverTimestamp(),
    });
  await assert.rejects(forge(active.startMs, "qa_closed"));
  await assert.rejects(forge(active.startMs, "nonexistent"));
  await assert.rejects(author.submit("member", closed));
  await author.submit("member", active);
  await assert.rejects(author.submit("member", active));
  assert.equal((await supervisor.receipts("member", active.startMs, active.startMs)).length, 1);
  assert.equal((await supervisor.hours("member", active.from, active.to)).some(row => row.id === "qa_active"), true);
  await assert.rejects(timeStore("w", "member", viewer.db).remove("qa_active"));
  await assert.rejects(timeStore("w", "member", viewer.db).timer());
  await assert.rejects(reportingStore("w", outsider.db).receipts("member", active.startMs, active.startMs));
  await reports.assign("member", otherTeam, closed.startMs);
  await assert.rejects(supervisor.hours("member", active.from, active.to));
  await assert.rejects(supervisor.receipts("member", active.startMs, active.startMs));
  assert.equal((await reports.receipts("member", active.startMs, active.startMs)).length, 1);
  console.log("PASS: weekly evidence, immutable receipts, hard cutoff, distinct teams, supervisor read-only scope and revocation");
} finally {
  for (const { db, app } of apps) {
    await terminate(db);
    await deleteApp(app);
  }
}
