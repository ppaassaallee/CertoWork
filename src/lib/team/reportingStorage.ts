import { collection, doc, getDocFromServer, getDocsFromServer, limit, query, where, setDoc, deleteDoc, serverTimestamp, type Firestore } from "firebase/firestore";
import { db } from "../firebase";
import { timeStore, type PageCursor } from "../time/storage";
import type { ReportingWeek } from "../../features/team/reportingCalendar";
import type { TimeEntry } from "../../features/time/model";

export type ReportingTeam = { id: string; name: string; supervisorId: string };
export type ReportingAssignment = { id: string; teamId: string; startMs: number };
export type WeeklyReceipt = { startMs: number; submittedAt: number };
export function reportingStore(workspaceId: string, database: Firestore = db) {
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
    members: (id: string) => readRows<ReportingAssignment>(assigned, "teamId", id),
    async assignment(uid: string): Promise<ReportingAssignment | null> {
      const row = await getDocFromServer(doc(assigned, uid));
      return row.exists() ? { ...row.data(), id: uid } as ReportingAssignment : null;
    },
    async saveTeam(id: string, name: string, supervisorId: string) {
      const ref = id ? doc(teams, id) : doc(teams);
      await setDoc(ref, { name, supervisorId, updatedAt: serverTimestamp() });
      return ref.id;
    },
    assign(uid: string, teamId: string, startMs: number) {
      return setDoc(doc(assigned, uid), { teamId, startMs, updatedAt: serverTimestamp() });
    },
    unassign(uid: string) { return deleteDoc(doc(assigned, uid)); },
    async receipts(uid: string, firstMs: number, lastMs: number): Promise<WeeklyReceipt[]> {
      const ref = collection(database, root, "time_users", uid, "weekly_receipts");
      const result = await getDocsFromServer(query(ref, where("startMs", ">=", firstMs), where("startMs", "<=", lastMs)));
      return result.docs.map(row => ({ startMs: row.data().startMs, submittedAt: row.data().submittedAt.toMillis() }));
    },
    async submit(uid: string, week: ReportingWeek) {
      const evidence = await getDocsFromServer(query(collection(database, root, "time_users", uid, "entries"),
        where("date", ">=", week.from), where("date", "<=", week.to), limit(1)));
      if (evidence.empty) throw new Error("week_empty");
      return setDoc(doc(database, root, "time_users", uid, "weekly_receipts", String(week.startMs)), {
        startMs: week.startMs, evidenceId: evidence.docs[0].id, submittedAt: serverTimestamp(),
      });
    },
    async hours(uid: string, from: string, to: string): Promise<TimeEntry[]> {
      const repo = timeStore(workspaceId, uid, database);
      let cursor: PageCursor | undefined;
      const rows: TimeEntry[] = [];
      for (let i = 0; i < 21; i++) {
        const page = await repo.loadWeek(from, to, cursor, true);
        rows.push(...page.rows);
        if (rows.length > 2000) break;
        if (!page.more) return rows;
        cursor = page.cursor;
      }
      throw new Error("reporting_limit");
    },
  };
}
