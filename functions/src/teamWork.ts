import { createHash } from "node:crypto";
import { FieldValue, Timestamp, type Firestore, type Transaction } from "firebase-admin/firestore";
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { z } from "zod";
import { getCertoFirestore } from "./firestore";

const DAY = 86_400_000;
const OFFSET = 6 * 3_600_000;
const LIMIT = 44 * 60;
const MAX_ROWS = 250;
const MAX_EXPORT = 2_000;
const id = z.string().regex(/^[^/]{1,128}$/).refine(value => value !== "." && value !== "..");
const revision = z.number().int().nonnegative().max(1_000_000_000);
const minutes = z.number().int().min(0).max(10_080);
const dateKey = (value: number) => new Date(value).toISOString().slice(0, 10);
const formatDate = z.string().regex(/^20\d{2}-\d{2}-\d{2}$/).refine(value => {
  const ms = Date.parse(value + "T00:00:00Z");
  return Number.isFinite(ms) && dateKey(ms) === value;
});
const weekDate = formatDate.refine(value => new Date(value + "T00:00:00Z").getUTCDay() === 1);
const start = z.number().int().min(Date.UTC(2000, 0, 1)).max(Date.UTC(2099, 11, 31)).multipleOf(DAY);
const target = z.object({ projectId: id, itemId: z.union([z.literal(""), id]), activity: z.string().trim().min(1).max(160) });
const allocation = target.extend({
  id: z.union([id, z.literal("")]), personId: id, contribution: z.enum(["direct", "indirect"]),
  minutes, scopeId: z.string().regex(/^[a-f0-9]{64}$/), revision,
});
const raci = target.extend({ id, revision, accountable: id, responsible: z.array(id).min(1).max(8), consulted: z.array(id).max(8), informed: z.array(id).max(8) });
const capacity = z.object({ id, minutes: minutes.max(LIMIT), unavailable: minutes, reserve: minutes, revision });
const base = z.object({ workspaceId: id });
const range = base.extend({ teamId: id, first: start, last: start });
const command = z.discriminatedUnion("action", [
  base.extend({ action: z.literal("allocate"), week: weekDate, value: allocation, responsibility: raci }),
  base.extend({ action: z.literal("capacity"), week: weekDate, value: capacity }),
  base.extend({ action: z.literal("remove"), week: weekDate, id, revision }),
  base.extend({ action: z.literal("assign"), personId: id, teamId: id.nullable() }),
  base.extend({ action: z.literal("submit"), week: start, expectedVersion: revision }),
  range.extend({ action: z.literal("review") }),
  range.extend({ action: z.literal("export"), personId: id.optional() }),
]);
type Command = z.infer<typeof command>;
type Identity = { uid: string; email?: string; portal?: boolean };
const denied = (): never => { throw new HttpsError("permission-denied", "team_access"); };
const invalid = (): never => { throw new HttpsError("invalid-argument", "invalid_team_command"); };
const conflict = (message: string): never => { throw new HttpsError("failed-precondition", message); };
const joined = (status: unknown) => status === "active" || status === "accepted";

function reportingPeriod(ms: number) {
  const d = new Date(ms);
  const next = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1);
  const weekday = d.getUTCDay() || 7;
  if (d.getUTCDate() !== 1 && weekday !== 1) invalid();
  const until = Math.min(next, ms + (8 - weekday) * DAY);
  return { from: dateKey(ms), to: dateKey(until - DAY), until, close: next + OFFSET };
}
function activePeriod(now: number) {
  const today = Math.floor((now - OFFSET) / DAY) * DAY;
  const d = new Date(today);
  return Math.max(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1), today - ((d.getUTCDay() + 6) % 7) * DAY);
}

// Read authorization inside the transaction so a simultaneous access removal is honored.
async function workspaceRole(db: Firestore, tx: Transaction, workspaceId: string, auth: Identity) {
  if (auth.portal || !id.safeParse(auth.uid).success) denied();
  const workspace = await tx.get(db.doc("workspaces/" + workspaceId));
  if (!workspace.exists) denied();
  const ownerId = workspace.get("ownerId");
  if (ownerId === auth.uid) return { ownerId, owner: true, manager: true };
  const member = await tx.get(db.doc("workspace_members/" + workspaceId + "_" + auth.uid));
  if (!member.exists || !joined(member.get("status"))) denied();
  return { ownerId, owner: false, manager: ["owner", "admin"].includes(member.get("role")) };
}

async function planningWrite(db: Firestore, tx: Transaction, auth: Identity,
  input: Extract<Command, { action: "allocate" | "capacity" | "remove" }>) {
  const { workspaceId, week } = input;
  const role = await workspaceRole(db, tx, workspaceId, auth);
  if (!role.manager) denied();
  const root = db.doc("workspaces/" + workspaceId);
  const plan = root.collection("team_weeks").doc(week);
  const alloc = plan.collection("allocations");
  const rowId = input.action === "allocate" ? input.value.id || `${input.value.personId}_${input.value.scopeId}_${input.value.contribution}`
    : input.action === "remove" ? input.id : "";
  const old = rowId ? await tx.get(alloc.doc(rowId)) : null;
  const person = input.action === "capacity" ? input.value.id : input.action === "allocate" ? input.value.personId : old?.get("personId");
  if (!id.safeParse(person).success) conflict("plan_conflict");
  const capRef = plan.collection("capacities").doc(person);
  const guardRef = plan.collection("capacity_totals").doc(person);
  const [cap, guard] = await tx.getAll(capRef, guardRef);
  // Existing weeks are initialized lazily under the same transaction lock.
  // All later writes touch the same guard, even across projects and activities.
  let total = guard.get("planned");
  if (!guard.exists) {
    const previous = await tx.get(alloc.where("personId", "==", person).limit(501));
    if (previous.size > 500) conflict("plan_limit");
    total = previous.docs.reduce((sum, row) => sum + Number(row.get("minutes")), 0);
  }
  if (!Number.isSafeInteger(total) || total < 0) conflict("plan_integrity");
  const capacityValues = [cap.get("minutes"), cap.get("unavailable"), cap.get("reserve")];
  if (cap.exists && capacityValues.some(value => !Number.isSafeInteger(value) || value < 0)) conflict("plan_integrity");
  const available = cap.exists ? Math.max(0, Math.min(LIMIT, capacityValues[0]) - capacityValues[1] - capacityValues[2]) : LIMIT;
  const stamp = FieldValue.serverTimestamp();
  if (input.action === "remove") {
    if (!old?.exists || old.get("revision") !== input.revision) conflict("plan_conflict");
    const remaining = total - Number(old!.get("minutes"));
    if (!Number.isSafeInteger(remaining) || remaining < 0) conflict("plan_integrity");
    tx.set(guardRef, { planned: remaining, updatedAt: stamp });
    tx.delete(alloc.doc(rowId));
    return { ok: true };
  }
  async function checkPeople(people: string[], allowExternal: boolean) {
    const unique = [...new Set(people)].filter(p => p !== role.ownerId);
    if (!unique.length) return;
    const refs = unique.map(p => allowExternal && /^external_[a-f0-9]{32}$/.test(p) ? root.collection("planning_people").doc(p) : db.doc("workspace_members/" + workspaceId + "_" + p));
    const docs = await tx.getAll(...refs);
    if (docs.some((row, i) => !row.exists || (!(allowExternal && /^external_[a-f0-9]{32}$/.test(unique[i])) && !joined(row.get("status"))))) denied();
  }
  if (input.action === "capacity") {
    const { id: personId, ...next } = input.value;
    if ((cap.get("revision") ?? 0) !== next.revision) conflict("plan_conflict");
    const usable = next.minutes - next.unavailable - next.reserve;
    if (usable < 0) invalid();
    if (usable < total && usable < available) conflict("over_capacity");
    await checkPeople([personId], true);
    tx.set(capRef, { ...next, personId, revision: next.revision + 1, updatedAt: stamp });
    tx.set(guardRef, { planned: total, updatedAt: stamp });
    return { ok: true };
  }
  const { value, responsibility: r } = input;
  if ((old?.get("revision") ?? 0) !== value.revision || (old?.exists && old.get("personId") !== person)) conflict("plan_conflict");
  const nextTotal = total - (old?.get("minutes") ?? 0) + value.minutes;
  if (!Number.isSafeInteger(nextTotal) || nextTotal < 0) conflict("plan_integrity");
  if (nextTotal > Math.max(available, total)) conflict("over_capacity");
  const key = createHash("sha256").update(JSON.stringify([value.projectId, value.itemId, value.activity.toLocaleLowerCase("en")])).digest("hex");
  if (key !== value.scopeId || r.id !== key || value.projectId !== r.projectId || value.itemId !== r.itemId) invalid();
  const people = [r.accountable, ...r.responsible, ...r.consulted, ...r.informed];
  if (people.length > 8 || new Set(people).size > 6 || !people.includes(person)
    || [r.responsible, r.consulted, r.informed].some(group => group.length !== new Set(group).size)
    || r.consulted.some(p => p === r.accountable || r.responsible.includes(p))
    || r.informed.some(p => p === r.accountable || r.responsible.includes(p) || r.consulted.includes(p))) invalid();
  const raciRef = root.collection("team_raci").doc(key);
  const projectRef = db.doc("projects/" + value.projectId);
  const refs = [raciRef, projectRef, ...(value.itemId ? [db.doc("tasks/" + value.itemId)] : [])];
  const [oldRaci, project, task] = await tx.getAll(...refs);
  if ((oldRaci.get("revision") ?? 0) !== r.revision) conflict("plan_conflict");
  if (project.get("workspaceId") !== workspaceId || (task && (task.get("workspaceId") !== workspaceId || task.get("projectId") !== value.projectId))) denied();
  if (task?.get("visibility") === "private" && !role.owner) {
    const direct = ["userId", "createdBy", "ownerId", "assigneeId"].some(key => task.get(key) === auth.uid);
    const grants = (field: string, subject: string | undefined) => Boolean(subject && Array.isArray(task.get(field)) && task.get(field).includes(subject));
    const memberId = workspaceId + "_" + auth.uid;
    if (!direct && !["visibleToUserIds", "sharedWithUserIds"].some(k => grants(k, auth.uid))
      && !["accessMemberIds", "assigneeIds"].some(k => grants(k, memberId))
      && ![auth.email, auth.email?.toLowerCase()].some(email => grants("visibleToEmails", email))) denied();
  }
  await checkPeople(people, true);
  const { id: _id, ...data } = value;
  const { id: _raciId, ...raciData } = r;
  void _id;
  void _raciId;
  tx.set(alloc.doc(rowId), { ...data, revision: value.revision + 1, updatedAt: stamp });
  tx.set(raciRef, { ...raciData, activity: value.activity, revision: r.revision + 1, updatedAt: stamp });
  tx.set(guardRef, { planned: nextTotal, updatedAt: stamp });
  return { ...value, id: rowId, revision: value.revision + 1 };
}

const entrySchema = z.object({ sheetId: id, projectId: z.union([z.literal(""), id]), itemId: z.union([z.literal(""), id]),
  description: z.string().min(1).max(2000), date: formatDate, minutes: z.number().int().min(1).max(1440), billable: z.boolean() });

async function submitWeek(db: Firestore, tx: Transaction, auth: Identity, input: Extract<Command, { action: "submit" }>, now: number) {
  await workspaceRole(db, tx, input.workspaceId, auth);
  const { from, to, close } = reportingPeriod(input.week);
  if (now < input.week + OFFSET || now >= close) conflict("week_closed");
  const root = db.doc("workspaces/" + input.workspaceId);
  const user = root.collection("time_users").doc(auth.uid);
  const receipt = user.collection("weekly_receipts").doc(String(input.week));
  const [assigned, prior] = await tx.getAll(root.collection("reporting_assignments").doc(auth.uid), receipt);
  if (!assigned.exists || input.week < (assigned.get("eligibleFrom") ?? assigned.get("startMs"))) denied();
  const version = Number(prior.get("version") ?? 0);
  if (version !== input.expectedVersion) conflict("submission_conflict");
  if (version >= 20) conflict("submission_limit");
  const rows = await tx.get(user.collection("entries").where("date", ">=", from).where("date", "<=", to).limit(MAX_ROWS + 1));
  if (rows.empty) conflict("week_empty");
  if (rows.size > MAX_ROWS) conflict("reporting_limit");
  // Keep historical versions independently immutable. Chunked to stay below the document size cap with long Unicode notes.
  const frozen = rows.docs.map(row => ({ ...entrySchema.parse(row.data()), id: row.id, userId: auth.uid, workspaceId: input.workspaceId }));
  const original = prior.get("submittedAt") ?? Timestamp.fromMillis(now);
  const next = version + 1;
  const snapshot = receipt.collection("versions").doc(String(next));
  tx.create(snapshot, { rowCount: frozen.length, createdAt: FieldValue.serverTimestamp() });
  for (let i = 0; i < frozen.length; i += 30) tx.create(snapshot.collection("weekly_snapshot_parts").doc(String(i)), { rows: frozen.slice(i, i + 30) });
  tx.set(receipt, { startMs: input.week, submittedAt: original, revisedAt: FieldValue.serverTimestamp(), version: next, rowCount: frozen.length });
  return { ok: true };
}

async function setAssignment(db: Firestore, tx: Transaction, auth: Identity, input: Extract<Command, { action: "assign" }>, now: number) {
  const role = await workspaceRole(db, tx, input.workspaceId, auth);
  if (!role.owner) denied();
  const root = db.doc("workspaces/" + input.workspaceId);
  const ref = root.collection("reporting_assignments").doc(input.personId);
  const transition = root.collection("reporting_assignment_transitions").doc(input.personId);
  const [prior, last] = await tx.getAll(ref, transition);
  if (prior.get("teamId") === input.teamId || (!prior.exists && !input.teamId)) return { ok: true };
  if (input.teamId) {
    const team = await tx.get(root.collection("reporting_teams").doc(input.teamId));
    if (!team.exists) invalid();
    if (input.personId !== role.ownerId) {
      const member = await tx.get(db.doc("workspace_members/" + input.workspaceId + "_" + input.personId));
      if (!joined(member.get("status"))) denied();
    }
  }
  const active = activePeriod(now);
  const boundary = reportingPeriod(active).until;
  const previousStart = prior.get("startMs");
  if (prior.exists && previousStart < boundary) {
    const history = root.collection("reporting_teams").doc(prior.get("teamId")).collection("membership_periods").doc();
    tx.create(history, { uid: input.personId, startMs: previousStart, endMs: boundary });
    tx.set(transition, { startMs: boundary });
  }
  if (input.teamId) {
    const next = Math.max(active, prior.exists ? boundary : last.get("startMs") ?? active);
    tx.set(ref, { teamId: input.teamId, startMs: next,
      eligibleFrom: prior.exists ? prior.get("eligibleFrom") ?? previousStart : next, updatedAt: FieldValue.serverTimestamp() });
  } else tx.delete(ref);
  return { ok: true };
}

type Period = { startMs: number; endMs: number | null };
async function reviewTeam(db: Firestore, tx: Transaction, auth: Identity, input: Extract<Command, { action: "review" | "export" }>) {
  if (input.first > input.last || input.last - input.first > 155 * DAY) invalid();
  reportingPeriod(input.first);
  reportingPeriod(input.last);
  const role = await workspaceRole(db, tx, input.workspaceId, auth);
  const root = db.doc("workspaces/" + input.workspaceId);
  const teamRef = root.collection("reporting_teams").doc(input.teamId);
  const team = await tx.get(teamRef);
  if (!team.exists || (!role.owner && team.get("supervisorId") !== auth.uid)) denied();
  const [current, former] = await Promise.all([
    tx.get(root.collection("reporting_assignments").where("teamId", "==", input.teamId).limit(201)),
    tx.get(teamRef.collection("membership_periods").where("endMs", ">", input.first).limit(501)),
  ]);
  if (current.size > 200 || former.size > 500) conflict("reporting_limit");
  const roster = new Map<string, { id: string; periods: Period[]; current: boolean }>();
  for (const row of current.docs) roster.set(row.id, { id: row.id, periods: [{ startMs: row.get("startMs"), endMs: null }], current: true });
  for (const row of former.docs) {
    const uid = row.get("uid");
    if (row.get("startMs") > input.last) continue;
    const member = roster.get(uid) ?? { id: uid, periods: [] as Period[], current: false };
    member.periods.push({ startMs: row.get("startMs"), endMs: row.get("endMs") });
    roster.set(uid, member);
  }
  const matches = (week: number, p: Period) => week >= p.startMs && (p.endMs === null || week < p.endMs);
  const out = [];
  let count = 0;
  const selected = [...roster.values()].filter(row => input.action === "review" || !input.personId || input.personId === row.id);
  for (let offset = 0; offset < selected.length; offset += 8) {
    const chunk = await Promise.all(selected.slice(offset, offset + 8).map(async member => {
      const path = root.collection("time_users").doc(member.id).collection("weekly_receipts");
      const snapshots = await tx.get(path.where("startMs", ">=", input.first).where("startMs", "<=", input.last));
      const filtered = snapshots.docs.filter(row => member.periods.some(p => matches(row.get("startMs"), p)));
      const receipts = filtered.map(row => ({ startMs: row.get("startMs"), submittedAt: row.get("submittedAt").toMillis(), version: row.get("version") ?? 0 }));
      const rows = [];
      if (input.action === "export" && (role.owner || member.current)) {
        for (const row of filtered) {
          if (!row.get("version")) continue; // Legacy receipt: no historical hours can be reconstructed truthfully.
          count += Number(row.get("rowCount"));
          if (count > MAX_EXPORT) conflict("reporting_limit");
          const parts = await tx.get(row.ref.collection("versions").doc(String(row.get("version"))).collection("weekly_snapshot_parts"));
          const lines = parts.docs.sort((a, b) => Number(a.id) - Number(b.id)).flatMap(p => p.get("rows") ?? []);
          if (lines.length !== row.get("rowCount")) conflict("reporting_integrity");
          rows.push(...lines);
        }
      }
      return { ...member, receipts, rows, canExport: role.owner || member.current };
    }));
    out.push(...chunk);
  }
  return { members: out };
}

export function runTeamWork(db: Firestore, auth: Identity, data: unknown, clock: () => number = Date.now) {
  const parsed = command.safeParse(data);
  if (!parsed.success) invalid();
  const input = parsed.data!;
  return db.runTransaction(async tx => {
    const now = clock();
    switch (input.action) {
      case "allocate": case "capacity": case "remove": return planningWrite(db, tx, auth, input);
      case "assign": return setAssignment(db, tx, auth, input, now);
      case "submit": return submitWeek(db, tx, auth, input, now);
      case "review": case "export": return reviewTeam(db, tx, auth, input);
    }
  }, input.action === "review" || input.action === "export" ? { readOnly: true } : { maxAttempts: 5 });
}

export const teamWorkCommand = onCall({ region: "us-central1", invoker: "public", maxInstances: 10 }, request => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in required");
  const { uid, token } = request.auth;
  return runTeamWork(getCertoFirestore(), { uid, email: token.email, portal: token.portal === true }, request.data);
});
