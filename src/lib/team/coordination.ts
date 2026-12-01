import {
  collection,
  doc,
  getDocsFromServer,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
  orderBy,
  startAfter,
  type QueryDocumentSnapshot,
  type DocumentData,
} from "firebase/firestore";
import { db } from "../firebase";
import { civilDate } from "../../features/time/model";
import type { Person } from "../../features/team/model";

export type SubmittedRow = {
  date: string;
  description: string;
  minutes: number;
  billable: boolean;
  project: string;
  sheet: string;
};
export type TimeSubmission = {
  senderId: string;
  recipientId: string;
  from: string;
  to: string;
  rows: SubmittedRow[];
};
export const SUBMISSION_MAX = 50;
export const validTimeRange = (from: string, to: string) =>
  [from, to].every(
    (value) =>
      /^\d{4}-\d{2}-\d{2}$/.test(value) &&
      civilDate(new Date(value + "T12:00:00")) === value,
  ) &&
  from <= to &&
  Date.parse(to) - Date.parse(from) < 366 * 86400000;

export function teamCoordination(workspaceId: string, database = db) {
  const root = `workspaces/${workspaceId}`;
  const people = collection(database, root, "planning_people");
  const reports = collection(database, root, "time_submissions");
  return {
    async loadPeople(): Promise<Person[]> {
      const result = await getDocsFromServer(query(people, limit(501)));
      if (result.size > 500) throw new Error("roster_limit");
      return result.docs.map((row) => ({
        id: row.id,
        name: String(row.data().name),
      }));
    },
    async addPerson(id: string, name: string) {
      await setDoc(doc(people, id), { name, createdAt: serverTimestamp() });
    },
    async send(id: string, report: TimeSubmission) {
      if (
        !validTimeRange(report.from, report.to) ||
        !report.rows.length ||
        report.rows.length > SUBMISSION_MAX
      )
        throw new Error("invalid_report");
      await setDoc(doc(reports, id), {
        ...report,
        createdAt: serverTimestamp(),
      });
    },
    async inbox(userId: string, cursor?: QueryDocumentSnapshot<DocumentData>) {
      const result = await getDocsFromServer(
        query(
          reports,
          where("recipientId", "==", userId),
          orderBy("createdAt", "desc"),
          ...(cursor ? [startAfter(cursor)] : []),
          limit(10),
        ),
      );
      return {
        rows: result.docs.map(
          (row) =>
            ({ ...row.data(), id: row.id }) as TimeSubmission & { id: string },
        ),
        cursor: result.docs[result.docs.length - 1],
        more: result.size === 10,
      };
    },
  };
}
