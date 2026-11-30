import {
  collection,
  doc,
  getDocsFromServer,
  query,
  where,
  limit,
  runTransaction,
  serverTimestamp,
  type Firestore,
} from "firebase/firestore";
import { db } from "../firebase";
import {
  scopeKey,
  validAllocation,
  validCapacity,
  validRaci,
  validWeek,
  type Allocation,
  type Capacity,
  type Plan,
  type Raci,
} from "../../features/team/model";

/** Bounded, route-only reads. No listeners, cron, AI or reads of another author's timesheets. */
export function teamStore(
  workspaceId: string,
  userId: string,
  manage: boolean,
  database: Firestore = db,
) {
  const root = `workspaces/${workspaceId}`;
  const weekPath = (week: string) => {
    if (!validWeek(week)) throw new Error("invalid_week");
    return `${root}/team_weeks/${week}`;
  };
  return {
    async load(week: string): Promise<Plan> {
      const path = weekPath(week);
      const [allocations, capacities] = await Promise.all([
        getDocsFromServer(
          query(
            collection(database, `${path}/allocations`),
            ...(!manage ? [where("personId", "==", userId)] : []),
            limit(501),
          ),
        ),
        getDocsFromServer(
          query(
            collection(database, `${path}/capacities`),
            ...(!manage ? [where("personId", "==", userId)] : []),
            limit(201),
          ),
        ),
      ]);
      if (allocations.size > 500 || capacities.size > 200)
        throw new Error("plan_limit");
      return {
        allocations: allocations.docs.map(
          (d) => ({ ...d.data(), id: d.id }) as Allocation,
        ),
        capacities: capacities.docs.map(
          (d) => ({ ...d.data(), id: d.id }) as Capacity,
        ),
        raci: [],
      };
    },
    async raci(id: string): Promise<Raci | null> {
      // Transaction avoids silently presenting a stale cached responsibility matrix.
      return runTransaction(database, async (tx) => {
        const row = await tx.get(doc(database, `${root}/team_raci/${id}`));
        return row.exists() ? ({ ...row.data(), id: row.id } as Raci) : null;
      });
    },
    async save(
      week: string,
      value: Allocation,
      responsibility: Raci,
      peopleIds: string[],
    ) {
      if (
        !manage ||
        !validAllocation(value) ||
        !peopleIds.includes(value.personId) ||
        !validRaci(
          responsibility,
          peopleIds.map((id) => ({ id, name: id })),
        ) ||
        ![
          responsibility.accountable,
          ...responsibility.responsible,
          ...responsibility.consulted,
          ...responsibility.informed,
        ].includes(value.personId)
      )
        throw new Error("invalid_plan");
      const scopeId = await scopeKey(
        value.projectId,
        value.itemId,
        value.activity,
      );
      if (
        scopeId !== value.scopeId ||
        responsibility.id !== scopeId ||
        responsibility.projectId !== value.projectId ||
        responsibility.itemId !== value.itemId
      )
        throw new Error("invalid_plan");
      const id =
        value.id || `${value.personId}_${scopeId}_${value.contribution}`;
      const ref = doc(database, `${weekPath(week)}/allocations/${id}`);
      const raciRef = doc(database, `${root}/team_raci/${scopeId}`);
      return runTransaction(database, async (tx) => {
        const [old, oldRaci] = await Promise.all([
          tx.get(ref),
          tx.get(raciRef),
        ]);
        if (
          (old.data()?.revision || 0) !== value.revision ||
          (oldRaci.data()?.revision || 0) !== responsibility.revision
        )
          throw new Error("plan_conflict");
        const saved = {
          ...value,
          id,
          activity: value.activity.trim(),
          revision: value.revision + 1,
        };
        const { id: _id, ...data } = saved;
        void _id;
        const { id: _raciId, ...raciData } = responsibility;
        void _raciId;
        tx.set(ref, { ...data, updatedAt: serverTimestamp() });
        tx.set(raciRef, {
          ...raciData,
          activity: value.activity.trim(),
          revision: responsibility.revision + 1,
          updatedAt: serverTimestamp(),
        });
        return saved;
      });
    },
    async capacity(week: string, value: Capacity) {
      if (!manage || !validCapacity(value)) throw new Error("invalid_capacity");
      const ref = doc(database, `${weekPath(week)}/capacities/${value.id}`);
      return runTransaction(database, async (tx) => {
        const old = await tx.get(ref);
        if ((old.data()?.revision || 0) !== value.revision)
          throw new Error("plan_conflict");
        const { id, ...data } = value;
        tx.set(ref, {
          ...data,
          personId: id,
          revision: value.revision + 1,
          updatedAt: serverTimestamp(),
        });
      });
    },
    async remove(week: string, value: Allocation) {
      if (!manage) throw new Error("permission_denied");
      const ref = doc(database, `${weekPath(week)}/allocations/${value.id}`);
      await runTransaction(database, async (tx) => {
        const old = await tx.get(ref);
        if (!old.exists() || old.data().revision !== value.revision)
          throw new Error("plan_conflict");
        tx.delete(ref);
      });
    },
  };
}
