import { civilDate, weekDates } from "../time/model";
import {
  activeDirectoryMembers,
  type WorkspaceMember,
} from "../../lib/workspaceCollaboration";

export type Person = { id: string; name: string };
export type Allocation = {
  id: string;
  personId: string;
  projectId: string;
  itemId: string;
  activity: string;
  contribution: "direct" | "indirect";
  minutes: number;
  scopeId: string;
  revision: number;
};
export type Capacity = {
  id: string;
  minutes: number;
  unavailable: number;
  reserve: number;
  revision: number;
};
export type Raci = {
  id: string;
  projectId: string;
  itemId: string;
  activity: string;
  accountable: string;
  responsible: string[];
  consulted: string[];
  informed: string[];
  revision: number;
};
export type Plan = {
  allocations: Allocation[];
  capacities: Capacity[];
  raci: Raci[];
};
export const EMPTY_PLAN: Plan = { allocations: [], capacities: [], raci: [] };
export const WEEKLY_PRODUCTIVE_MINUTES = 44 * 60;

export type MatrixLayout = { order: string[]; hidden: string[] };
export function orderMatrix<T extends { id: string }>(
  rows: T[],
  layout: MatrixLayout,
) {
  const rank = new Map(layout.order.map((id, index) => [id, index]));
  return [...rows].sort(
    (a, b) => (rank.get(a.id) ?? Infinity) - (rank.get(b.id) ?? Infinity),
  );
}

export function teamPeople(
  members: WorkspaceMember[],
  workspaceId: string,
  owner: Person,
): Person[] {
  const joined = activeDirectoryMembers(
    members.filter((m) => !m.workspaceId || m.workspaceId === workspaceId),
  );
  const people = joined
    .filter((m) => m.userId && !m.userId.startsWith("pending:"))
    .map((m) => ({
      id: m.userId!,
      name: m.alias || m.displayName || m.email || m.userId!,
    }));
  if (!people.some((p) => p.id === owner.id)) people.push(owner);
  return [...new Map(people.map((p) => [p.id, p])).values()].sort((a, b) =>
    a.name.localeCompare(b.name),
  );
}
export const validWeek = (date: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(date) &&
  civilDate(new Date(`${date}T12:00:00`)) === date &&
  weekDates(date)[0] === date;
export function validCapacity(value: Capacity) {
  return (
    [value.minutes, value.unavailable, value.reserve].every(
      (n) => Number.isInteger(n) && n >= 0,
    ) &&
    value.minutes <= 10080 &&
    value.unavailable + value.reserve <= value.minutes
  );
}
export function validRaci(value: Raci, people: Person[]) {
  const ids = new Set(people.map((p) => p.id));
  const groups = [value.responsible, value.consulted, value.informed];
  const participants = [value.accountable, ...groups.flat()];
  // Keep rule access calls bounded: six distinct members, eight role assignments (R+A may overlap).
  return (
    new Set(participants).size <= 6 &&
    participants.length <= 8 &&
    ids.has(value.accountable) &&
    value.responsible.length > 0 &&
    groups.every(
      (group) =>
        group.length <= 20 &&
        new Set(group).size === group.length &&
        group.every((id) => ids.has(id)),
    ) &&
    !value.consulted.some(
      (id) => id === value.accountable || value.responsible.includes(id),
    ) &&
    !value.informed.some(
      (id) =>
        id === value.accountable ||
        value.responsible.includes(id) ||
        value.consulted.includes(id),
    )
  );
}
export function validAllocation(value: Allocation) {
  return (
    Boolean(value.personId && value.projectId && value.scopeId) &&
    value.activity.trim().length > 0 &&
    value.activity.length <= 160 &&
    Number.isInteger(value.minutes) &&
    value.minutes >= 0 &&
    value.minutes <= 10080 &&
    ["direct", "indirect"].includes(value.contribution)
  );
}
/** A project cell is a sum of leaf allocations; never add a second project total. */
export function workload(personId: string, plan: Plan) {
  const capacity = plan.capacities.find((c) => c.id === personId);
  const rows = plan.allocations.filter((a) => a.personId === personId);
  const planned = rows.reduce((n, a) => n + a.minutes, 0);
  const available = capacity
    ? Math.max(
        0,
        Math.min(capacity.minutes, WEEKLY_PRODUCTIVE_MINUTES) -
          capacity.unavailable -
          capacity.reserve,
      )
    : WEEKLY_PRODUCTIVE_MINUTES;
  return {
    planned,
    available,
    remaining: available - planned,
    ratio: available === 0 ? (planned ? Infinity : 0) : planned / available,
    direct: rows
      .filter((a) => a.contribution === "direct")
      .reduce((n, a) => n + a.minutes, 0),
    indirect: rows
      .filter((a) => a.contribution === "indirect")
      .reduce((n, a) => n + a.minutes, 0),
    projects: new Set(rows.filter((a) => a.minutes > 0).map((a) => a.projectId))
      .size,
  };
}

/** Existing overload can be reduced, but should not be increased by a new edit. */
export function fitsWeeklyAllocation(
  plan: Plan,
  personId: string,
  id: string,
  minutes: number,
) {
  const { planned, available } = workload(personId, plan);
  const previous =
    plan.allocations.find((row) => row.id === id && row.personId === personId)
      ?.minutes ?? 0;
  return planned - previous + minutes <= Math.max(available, planned);
}
export async function scopeKey(
  projectId: string,
  itemId: string,
  activity: string,
) {
  const bytes = new TextEncoder().encode(
    JSON.stringify([
      projectId,
      itemId,
      activity.trim().toLocaleLowerCase("en"),
    ]),
  );
  return [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))]
    .map((n) => n.toString(16).padStart(2, "0"))
    .join("");
}
