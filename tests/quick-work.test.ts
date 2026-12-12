import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { quickDate, quickKinds, quickPatch, quickPool, orderQuickRows } from "../src/features/quick-work/model";
import { lensToPath, QUICK_WORK_PATH, resolveDelivereeLens, showsWorkspaceItemDialog } from "../src/lib/delivereeRoutes";
import { mobileCoreTab } from "../src/lib/mobileCore";

const tags = new Map([["quick-tag", "2 minutos"], ["remind-tag", "Recordatorio"], ["errand-tag", "Mandados"]]);

test("deduplicates explicit categories and legacy estimates, contexts and tags", () => {
  assert.deepEqual(quickKinds({ id:"a", estimateHours: 2 / 60 }, tags), ["two-minutes"]);
  assert.deepEqual(quickKinds({ id:"a", estimateHours: "0.01", gtdContext:"@errands", labels:["remind-tag"] }, tags),
    ["two-minutes","errand","reminder"]);
  assert.deepEqual(quickKinds({ id:"a", quickActionKind:"reminder", tags:["reminder","quick-tag","errand-tag"] }, tags),
    ["reminder","two-minutes","errand"]);
  for (const estimate of [0, -1, 0.04, null, "", "invalid"])
    assert.deepEqual(quickKinds({ id:"a", estimateHours:estimate, workCategory:"Personal / Errand" }, tags), []);
  assert.deepEqual(quickKinds({ id:"a", dueDate:"2030-01-01" }, tags), []);
});

test("filters closed, removed, Run, table records and other workspaces", () => {
  const local = { workspaceId:"local" };
  const rows = [
    { id:"ok", ...local }, { id:"done", ...local, status:"completed" }, { id:"elsewhere", workspaceId:"foreign" },
    { id:"trash", ...local, deletedAt:"2030-01-01" }, { id:"run", ...local, runWorld:"Pure AI" },
    { id:"table", ...local, entityKind:"record" },
  ];
  assert.deepEqual(quickPool(rows, "local").map(row => row.id), ["ok"]);
});

test("orders calendar reminders and rejects malformed dates", () => {
  assert.equal(quickDate({ id:"a", dueDate:"2028-02-29" }), "2028-02-29");
  assert.equal(quickDate({ id:"a", dueDate:"2029-02-29" }), "");
  assert.equal(quickDate({ id:"a", dueDate:"bad" }), "");
  assert.deepEqual(orderQuickRows([
    { id:"later", dueDate:"2026-12-30" }, { id:"none" }, { id:"earliest", dueDate:"2026-12-12" },
  ], "en").map(row => row.id), ["earliest","later","none"]);
});

test("classify the original item without altering its status or unrelated fields", () => {
  assert.deepEqual(quickPatch("errand",""), { quickActionKind:"errand" });
  assert.deepEqual(quickPatch("reminder","2026-12-15"), { quickActionKind:"reminder", dueDate:"2026-12-15" });
  assert.deepEqual(quickPatch("two-minutes",""), { quickActionKind:"two-minutes", estimateHours:2/60 });
});

test("Quick list belongs to My Work and both quick surfaces mount the common item detail", () => {
  const quick = resolveDelivereeLens(QUICK_WORK_PATH);
  const focus = resolveDelivereeLens("/my-work/focus");
  const context = { home:false, focusAllowed:false, history:false, workspaceItem:true };
  assert.equal(lensToPath(quick), QUICK_WORK_PATH);
  assert.equal(mobileCoreTab(QUICK_WORK_PATH), "my-work");
  assert.equal(showsWorkspaceItemDialog(quick, context), true);
  assert.equal(showsWorkspaceItemDialog(quick, { ...context, workspaceItem:false }), false);
  assert.equal(showsWorkspaceItemDialog(focus, context), false);
  assert.equal(showsWorkspaceItemDialog(focus, { ...context, focusAllowed:true }), true);
  assert.equal(showsWorkspaceItemDialog(focus, { ...context, focusAllowed:true, history:true }), false);
  const shell = readFileSync("src/components/DelivereeWorkspace.tsx", "utf8");
  assert.match(shell, /selectedWorkItem && showsWorkspaceItemDialog\(lens,[\s\S]{0,500}createPortal\(\s*<ItemModal/);
});
