import test from "node:test";
import assert from "node:assert/strict";
import {
  EMPTY_PLAN,
  fitsWeeklyAllocation,
  orderMatrix,
  scopeKey,
  teamPeople,
  validAllocation,
  validCapacity,
  validRaci,
  validWeek,
  workload,
  type Allocation,
  type Raci,
} from "../src/features/team/model";
import { resolveDelivereeLens, lensToPath } from "../src/lib/delivereeRoutes";
const people = [
  { id: "a", name: "Ana" },
  { id: "b", name: "Ben" },
];
const allocation: Allocation = {
  id: "a",
  personId: "a",
  projectId: "p",
  itemId: "",
  activity: "Engineering",
  contribution: "direct",
  minutes: 1200,
  scopeId: "scope",
  revision: 0,
};
const raci: Raci = {
  id: "scope",
  projectId: "p",
  itemId: "",
  activity: "Engineering",
  accountable: "a",
  responsible: ["a"],
  consulted: [],
  informed: [],
  revision: 0,
};
test("Team Work keeps legacy timesheets and adds planning routes", () => {
  assert.deepEqual(resolveDelivereeLens("/team-work/reporting"), { kind: "timesheets", section: "reporting" });
  for (const route of ["/timesheets", "/team-work", "/team-work/planning"])
    assert.equal(resolveDelivereeLens(route).kind, "timesheets");
  assert.equal(resolveDelivereeLens("/workload").kind, "workload");
  assert.equal(
    lensToPath(resolveDelivereeLens("/team-work/planning")),
    "/team-work/planning",
  );
  assert.equal(lensToPath(resolveDelivereeLens("/timesheets")), "/team-work");
});
test("Capacity excludes time off and reserve; activity leaves avoid project double counting", () => {
  const plan = {
    ...EMPTY_PLAN,
    allocations: [
      allocation,
      {
        ...allocation,
        id: "b",
        contribution: "indirect" as const,
        minutes: 300,
      },
    ],
    capacities: [
      { id: "a", minutes: 2400, unavailable: 480, reserve: 240, revision: 0 },
    ],
  };
  assert.deepEqual(workload("a", plan), {
    planned: 1500,
    available: 1680,
    remaining: 180,
    ratio: 1500 / 1680,
    direct: 1200,
    indirect: 300,
    projects: 1,
  });
  const over = workload("a", {
    ...plan,
    allocations: [
      ...plan.allocations,
      { ...allocation, id: "c", projectId: "other", minutes: 600 },
    ],
  });
  assert.equal(over.remaining, -420);
  assert.equal(over.projects, 2);
});
test("Unconfigured weeks start at 44 hours, while zero capacity stays zero", () => {
  assert.equal(workload("a", EMPTY_PLAN).available, 44 * 60);
  assert.equal(workload("a", EMPTY_PLAN).ratio, 0);
  const zero = workload("a", {
    ...EMPTY_PLAN,
    allocations: [allocation],
    capacities: [
      { id: "a", minutes: 0, unavailable: 0, reserve: 0, revision: 0 },
    ],
  });
  assert.equal(zero.ratio, Infinity);
  assert.equal(zero.remaining, -1200);
});
test("the allocation guard accounts for existing work and allows reducing legacy overload", () => {
  const plan = {
    ...EMPTY_PLAN,
    allocations: [{ ...allocation, id: "old", minutes: 2700 }],
  };
  assert.equal(fitsWeeklyAllocation(EMPTY_PLAN, "a", "", 2640), true);
  assert.equal(fitsWeeklyAllocation(EMPTY_PLAN, "a", "", 2641), false);
  assert.equal(fitsWeeklyAllocation(plan, "a", "", 1), false);
  assert.equal(fitsWeeklyAllocation(plan, "a", "old", 2650), true);
});
test("matrix ordering places new people after saved positions without mutating source", () => {
  const rows = [{ id: "a" }, { id: "b" }, { id: "new" }];
  assert.deepEqual(
    orderMatrix(rows, { order: ["b", "a"], hidden: [] }).map((row) => row.id),
    ["b", "a", "new"],
  );
  assert.equal(rows[0].id, "a");
});
test("RACI requires one valid A and at least one R, permits R+A, rejects overlaps and removed users", () => {
  assert.ok(validRaci(raci, people));
  for (const change of [
    { accountable: "" },
    { accountable: "removed" },
    { responsible: [] },
    { responsible: ["a", "a"] },
    { consulted: ["a"] },
    { consulted: ["b"], informed: ["b"] },
  ])
    assert.equal(validRaci({ ...raci, ...change }, people), false);
  assert.ok(validRaci({ ...raci, informed: ["b"] }, people));
});
test("Canonical activity scope is stable across casing and separates item and project", async () => {
  assert.equal(
    await scopeKey("p", "i", "  Review  "),
    await scopeKey("p", "i", "review"),
  );
  assert.notEqual(
    await scopeKey("p", "i", "review"),
    await scopeKey("p", "other", "review"),
  );
  assert.notEqual(
    await scopeKey("p", "i", "review"),
    await scopeKey("other", "i", "review"),
  );
});
test("Planning validates capacity, minutes and Monday-based civil weeks", () => {
  assert.ok(
    validCapacity({
      id: "a",
      minutes: 2400,
      unavailable: 480,
      reserve: 120,
      revision: 0,
    }),
  );
  assert.equal(
    validCapacity({
      id: "a",
      minutes: 2400,
      unavailable: 2400,
      reserve: 1,
      revision: 0,
    }),
    false,
  );
  assert.equal(
    validCapacity({
      id: "a",
      minutes: NaN,
      unavailable: 0,
      reserve: 0,
      revision: 0,
    }),
    false,
  );
  assert.ok(validAllocation(allocation));
  assert.ok(validAllocation({ ...allocation, minutes: 0 }));
  for (const patch of [
    { minutes: -1 },
    { minutes: 1.5 },
    { activity: "  " },
    { projectId: "" },
    { contribution: "billable" },
  ])
    assert.equal(
      validAllocation({ ...allocation, ...patch } as Allocation),
      false,
    );
  assert.ok(validWeek("2026-11-30"));
  for (const date of ["2026-12-01", "2026-02-31", "garbage"])
    assert.equal(validWeek(date), false);
});
test("Planning uses deduplicated joined accounts, not pending invites or stakeholder tags", () => {
  const rows = teamPeople(
    [
      {
        id: "w_a",
        workspaceId: "w",
        userId: "a",
        email: "ana@x.test",
        status: "active",
        alias: "Ana",
      },
      { id: "dup", userId: "a", email: "ana@x.test", status: "active" },
      { id: "pending", userId: "pending:x", status: "invited" },
      { id: "foreign", workspaceId: "foreign", userId: "z", status: "active" },
      { id: "revoked", userId: "b", status: "revoked" },
    ],
    "w",
    { id: "owner", name: "Owner" },
  );
  assert.deepEqual(rows.map((p) => p.id).sort(), ["a", "owner"]);
});
