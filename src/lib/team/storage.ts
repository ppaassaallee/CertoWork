import {
  collection,
  doc,
  getDocsFromServer,
  query,
  where,
  limit,
  runTransaction,
  type Firestore,
} from "firebase/firestore";
import { db } from "../firebase";
import { callTeamWork, type TeamCommand } from "./commands";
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
  run: TeamCommand = callTeamWork,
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
      return run<Allocation>({ action: "allocate", workspaceId, week, value, responsibility });
    },
    async capacity(week: string, value: Capacity) {
      if (!manage || !validCapacity(value)) throw new Error("invalid_capacity");
      await run({ action: "capacity", workspaceId, week, value });
    },
    async remove(week: string, value: Allocation) {
      if (!manage) throw new Error("permission_denied");
      await run({ action: "remove", workspaceId, week, id: value.id, revision: value.revision });
    },
  };
}
