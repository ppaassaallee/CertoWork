import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import {
  lensToPath,
  resolveDelivereeLens,
} from "../src/lib/delivereeRoutes";
import { activeWorkspaceDestination, COORDINATION_DESTINATIONS, DAILY_DESTINATIONS } from "../src/lib/workspaceNavigation";

test("canonical IA routes resolve to mental-model lenses", () => {
  assert.deepEqual(resolveDelivereeLens("/home"), { kind: "home" });
  assert.deepEqual(resolveDelivereeLens("/collab"), { kind: "collab" });
  assert.deepEqual(resolveDelivereeLens("/my-work"), {
    kind: "my-work",
    section: "assigned",
  });
  assert.deepEqual(resolveDelivereeLens("/my-work/inbox"), {
    kind: "my-work",
    section: "inbox",
  });
  assert.deepEqual(resolveDelivereeLens("/my-work/waiting"), {
    kind: "my-work",
    section: "waiting",
  });
  assert.deepEqual(resolveDelivereeLens("/my-work/today"), {
    kind: "my-work",
    section: "today",
  });
  assert.deepEqual(resolveDelivereeLens("/projects"), {
    kind: "work",
    section: "portfolio",
  });
  assert.deepEqual(resolveDelivereeLens("/finance"), {
    kind: "work",
    section: "portfolio",
  });
  assert.deepEqual(resolveDelivereeLens("/costs"), {
    kind: "work",
    section: "portfolio",
  });
  assert.deepEqual(resolveDelivereeLens("/agents"), {
    kind: "agents",
    section: "home",
  });
  assert.deepEqual(resolveDelivereeLens("/agents/automations"), {
    kind: "routines",
  });
  assert.deepEqual(resolveDelivereeLens("/rutinas"), {
    kind: "routines",
  });
  assert.deepEqual(resolveDelivereeLens("/agents/activity"), {
    kind: "agents",
    section: "activity",
  });
  assert.deepEqual(resolveDelivereeLens("/workspace"), {
    kind: "more",
    section: "workspace",
  });
  assert.deepEqual(resolveDelivereeLens("/notes"), { kind: "notes" });
  assert.deepEqual(resolveDelivereeLens("/approvals"), { kind: "approvals" });
  assert.deepEqual(resolveDelivereeLens("/invoices"), { kind: "invoices" });
  assert.deepEqual(resolveDelivereeLens("/feedback"), {
    kind: "feedback",
    section: "submit",
  });
  assert.deepEqual(resolveDelivereeLens("/workspace/feedback"), {
    kind: "feedback",
    section: "queue",
  });
});

test("legacy URLs alias into the new IA", () => {
  assert.deepEqual(resolveDelivereeLens("/work"), {
    kind: "work",
    section: "portfolio",
  });
  assert.deepEqual(resolveDelivereeLens("/work/tasks"), {
    kind: "my-work",
    section: "assigned",
  });
  assert.deepEqual(resolveDelivereeLens("/capture"), {
    kind: "my-work",
    section: "inbox",
  });
  assert.deepEqual(resolveDelivereeLens("/more/automations"), {
    kind: "routines",
  });
  assert.deepEqual(resolveDelivereeLens("/digest"), {
    kind: "agents",
    section: "activity",
  });
  assert.deepEqual(resolveDelivereeLens("/work/agent-workspace"), {
    kind: "agents",
    section: "home",
  });
  assert.deepEqual(resolveDelivereeLens("/work/projects/abc/tasks"), {
    kind: "project",
    projectId: "abc",
    tab: "tasks",
  });
});

test("lens writers prefer semantic canonical paths", () => {
  assert.equal(lensToPath({ kind: "my-work", section: "assigned" }), "/my-work");
  assert.equal(lensToPath({ kind: "my-work", section: "inbox" }), "/my-work/inbox");
  assert.equal(lensToPath({ kind: "my-work", section: "today" }), "/my-work/today");
  assert.equal(lensToPath({ kind: "my-work", section: "this_week" }), "/my-work/this-week");
  assert.equal(lensToPath({ kind: "notes" }), "/notes");
  assert.equal(lensToPath({ kind: "dashboard" }), "/dashboard");
  assert.equal(lensToPath({ kind: "workload" }), "/workload");
  assert.equal(lensToPath({ kind: "work", section: "portfolio" }), "/projects");
  assert.equal(lensToPath({ kind: "agents", section: "home" }), "/agents");
  assert.equal(lensToPath({ kind: "agents", section: "automations" }), "/rutinas");
  assert.equal(lensToPath({ kind: "routines" }), "/rutinas");
  assert.equal(lensToPath({ kind: "more", section: "workspace" }), "/workspace");
  assert.equal(lensToPath({ kind: "invoices" }), "/invoices");
  assert.equal(lensToPath({ kind: "feedback", section: "submit" }), "/supportops");
  assert.equal(
    lensToPath({ kind: "feedback", section: "queue" }),
    "/workspace/supportops",
  );
});

test("primary sidebar keeps essentials short; management is secondary", () => {
  const source = readFileSync(
    resolve("src/components/DelivereeWorkspace.tsx"),
    "utf8",
  );
  const agents = readFileSync(
    resolve("src/components/agents/AgentsLibrary.tsx"),
    "utf8",
  );
  assert.deepEqual(DAILY_DESTINATIONS, ["home", "my-work", "projects", "team-work", "notes"]);
  assert.deepEqual(COORDINATION_DESTINATIONS, ["requests", "approvals", "rutinas"]);
  assert.match(source, /<WorkspaceNavigation/);
  const notes = readFileSync(resolve("src/components/NotesWorkspace.tsx"), "utf8");
  assert.match(notes, /data-testid="notes-workspace"/);
  assert.match(source, /data-testid="nav-management-toggle"/);
  assert.match(source, /canViewFinance && <WorkspaceNavLink[^\n]*id="costs"/);
  assert.match(source, /id="invoices"/);
  assert.doesNotMatch(source, /data-testid="nav-feedback"/);
  assert.match(source, /id="settings"/);
  assert.match(source, /data-testid="new-conversation"/);
  assert.doesNotMatch(source, /data-testid="nav-agents"/);
  assert.doesNotMatch(source, /className="do-new-conversation"/);
  assert.doesNotMatch(source, /data-testid="nav-workspace"/);
  assert.doesNotMatch(source, /data-testid="nav-settings"/);
  assert.match(source, /CollabArea/);
  assert.doesNotMatch(source, /ProductSwitcher/);
  assert.doesNotMatch(source, /ChatCollabModule/);
  assert.doesNotMatch(source, /\{t\("navMore"\)\}/);
  assert.doesNotMatch(source, /\? "Más" : "More"/);
  assert.doesNotMatch(source, /DesktopIconRail/);
  assert.doesNotMatch(source, /data-testid="nav-dashboard"/);
  assert.doesNotMatch(source, /data-testid="nav-workload"/);
  assert.doesNotMatch(source, /do-odiseus-hire/);
  assert.match(source, /tr\("Workspace tools", "Herramientas del espacio"\)/);
  assert.match(source, /data-testid="sidebar-search"/);
  assert.match(source, /data-testid="my-work-shell"/);
  assert.match(agents, /data-testid="agents-home"/);
  assert.match(agents, /data-testid="agents-library"/);
  assert.match(agents, /do-agents-list/);
  assert.match(agents, /do-agents-row/);
  assert.match(agents, /New agent/);
  assert.doesNotMatch(agents, />\s*Platform\s*</);
  // Agents library home breadcrumb is Agents only — no forced Odysseus segment.
  assert.match(
    source,
    /lens\.section === "automations"[\s\S]*lens\.section === "activity"[\s\S]*: \[\]/,
  );
});

test("each deep link belongs to one navigation destination", () => {
  const here = (path: string, search = "", role = {}) => activeWorkspaceDestination(resolveDelivereeLens(path), search, role);
  assert.equal(here("/work/projects/a/notes"), "projects");
  assert.equal(here("/notes", "?note=42"), "notes");
  assert.equal(here("/workload"), "team-work");
  assert.equal(here("/team-work/planning/"), "team-work");
  assert.equal(here("/requests/waiting", "?ticket=1"), "requests");
  assert.equal(here("/workspace/supportops"), "requests");
  assert.equal(here("/projects", "?view=economics"), "projects");
  assert.equal(here("/projects", "?view=economics", { canViewFinance: true }), "costs");
  assert.equal(here("/run/week"), null);
  assert.equal(here("/run/week", "", { runAllowed: true }), "my-work");
  assert.equal(here("/my-work/focus", "?history=queue", { runAllowed: true }), "my-work");
});

test("project breadcrumb walks Workspace, Projects, then the project", () => {
  const source = readFileSync(
    resolve("src/components/DelivereeWorkspace.tsx"),
    "utf8",
  );
  const crumbs = source.slice(
    source.indexOf("<AppBreadcrumbs"),
    source.indexOf("do-header-center"),
  );
  assert.match(crumbs, /label: workspace\?\.name \|\| tr\("Workspace", "Espacio de trabajo"\)/);
  assert.match(crumbs, /onClick: \(\) => navigate\("\/home"\)/);
  assert.match(
    crumbs,
    /activeProject[\s\S]*?label: t\("navProjects"\)[\s\S]*?navigate\("\/projects"\)[\s\S]*?entityTitle\(activeProject\)[\s\S]*?openProjectRecord\(activeProject\)/,
  );
  const portfolio = crumbs.match(
    /centerView === "portfolio"\s*\?\s*\[\{ label: t\("navProjects"\) \}\]/,
  );
  assert.ok(portfolio, "project list keeps Projects as the current page");
});

test("opening a project record stays on the project URL, not Home", () => {
  const source = readFileSync(
    resolve("src/components/DelivereeWorkspace.tsx"),
    "utf8",
  );
  const openMatch = source.match(
    /const openProjectRecord = \([\s\S]*?\n {2}\};/,
  );
  const selectMatch = source.match(
    /const selectProjectContext = \([\s\S]*?\n {2}\};/,
  );
  assert.ok(openMatch, "openProjectRecord missing");
  assert.ok(selectMatch, "selectProjectContext missing");
  assert.match(selectMatch[0], /staysOnProjectPath\(location\.pathname, project\.id\)/);
  assert.match(
    selectMatch[0],
    /navigate\(`\/work\/projects\/\$\{encodeURIComponent\(project\.id\)\}`\)/,
  );
  assert.doesNotMatch(selectMatch[0], /setPanel\(null\)/);
  assert.doesNotMatch(openMatch[0], /setPanel\(null\)/);
  assert.doesNotMatch(openMatch[0], /goCenterView\("project"\)/);
});

test("Home stays a personal conversation space", () => {
  const shell = readFileSync(
    resolve("src/components/DelivereeWorkspace.tsx"),
    "utf8",
  );
  const data = readFileSync(resolve("src/data/startWorkspaceData.ts"), "utf8");
  assert.match(data, /selectHomeConversation\(sorted\)/);
  assert.match(shell, /privacyScope|personalActor/);
});
