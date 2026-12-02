import { collection, doc, getDocFromServer, getDocsFromServer, limit, query, where, setDoc, serverTimestamp, type Firestore } from "firebase/firestore";
import { db } from "../firebase";
import { callTeamWork, type TeamCommand } from "./commands";
import type { ReportingWeek } from "../../features/team/reportingCalendar";
import type { TimeEntry } from "../../features/time/model";

export type ReportingTeam = { id: string; name: string; supervisorId: string };
export type ReportingAssignment = { id: string; teamId: string; startMs: number; eligibleFrom?: number };
export type WeeklyReceipt = { startMs: number; submittedAt: number; version: number };
export type ReportingMember = {
  id: string; periods: { startMs: number; endMs: number | null }[]; current: boolean;
  receipts: WeeklyReceipt[]; rows: TimeEntry[]; canExport: boolean;
};
export function assignedInWeek(member: ReportingMember, week: ReportingWeek) {
  return member.periods.some(p => week.startMs >= p.startMs && (p.endMs === null || week.startMs < p.endMs));
}
export function reportingStore(workspaceId: string, database: Firestore = db, run: TeamCommand = callTeamWork) {
  const root = `workspaces/${workspaceId}`;
  const teams = collection(database, root, "reporting_teams");
  const assigned = collection(database, root, "reporting_assignments");
  const readRows = async <T>(ref: typeof teams, field?: string, value?: string): Promise<T[]> => {
    const result = await getDocsFromServer(query(ref, ...(field ? [where(field, "==", value)] : []), limit(201)));
    if (result.size > 200) throw new Error("reporting_limit");
    return result.docs.map(row => ({ ...row.data(), id: row.id }) as T);
  };
  return {
    teams: (owner: boolean, uid: string) => readRows<ReportingTeam>(teams, owner ? undefined : "supervisorId", uid),
    review: (teamId: string, first: number, last: number) => run<{ members: ReportingMember[] }>({ action: "review", workspaceId, teamId, first, last }),
    export: (teamId: string, first: number, last: number, personId?: string) => run<{ members: ReportingMember[] }>({
      action: "export", workspaceId, teamId, first, last, ...(personId ? { personId } : {}),
    }),
    async assignment(uid: string): Promise<ReportingAssignment | null> {
      const row = await getDocFromServer(doc(assigned, uid));
      return row.exists() ? { ...row.data(), id: uid } as ReportingAssignment : null;
    },
    async saveTeam(id: string, name: string, supervisorId: string) {
      const ref = id ? doc(teams, id) : doc(teams);
      await setDoc(ref, { name, supervisorId, updatedAt: serverTimestamp() });
      return ref.id;
    },
    async assign(uid: string, teamId: string) {
      await run({ action: "assign", workspaceId, personId: uid, teamId });
    },
    async unassign(uid: string) { await run({ action: "assign", workspaceId, personId: uid, teamId: null }); },
    async receipts(uid: string, firstMs: number, lastMs: number): Promise<WeeklyReceipt[]> {
      const ref = collection(database, root, "time_users", uid, "weekly_receipts");
      const result = await getDocsFromServer(query(ref, where("startMs", ">=", firstMs), where("startMs", "<=", lastMs)));
      return result.docs.map(row => ({ startMs: row.data().startMs, submittedAt: row.data().submittedAt.toMillis(), version: row.data().version ?? 0 }));
    },
    async submit(week: ReportingWeek, expectedVersion = 0) {
      await run({ action: "submit", workspaceId, week: week.startMs, expectedVersion });
    },
  };
}
