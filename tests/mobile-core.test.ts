import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  isMobileCoreViewport,
  mobileCoreTab,
} from "../src/lib/mobileCore";
import { usesPhoneHomeLayout, workspaceLens } from "../src/lib/workspaceNavigation";

test("mobile core keeps Home, My Work, Projects, and Notes", () => {
  assert.equal(isMobileCoreViewport(390), true);
  assert.equal(isMobileCoreViewport(1280), false);
  assert.equal(mobileCoreTab("/home"), "home");
  assert.equal(mobileCoreTab("/my-work"), "my-work");
  assert.equal(mobileCoreTab("/projects"), "projects");
  assert.equal(mobileCoreTab("/notes"), "notes");
  assert.equal(mobileCoreTab("/work/projects/abc/notes"), "projects");
  assert.equal(mobileCoreTab("/settings"), null);
  assert.equal(mobileCoreTab("/team-work"), null);
});

test("mobile uses responsive routes instead of substituting Home for unsupported overlays", () => {
  for (const path of ["/agents", "/approvals", "/feedback", "/invoices", "/workspace", "/settings", "/more/warroom", "/work/projects/abc/strategy", "/my-work", "/requests/waiting", "/team-work/planning", "/run/week", "/costs"]) {
    assert.equal(usesPhoneHomeLayout(path), false, path);
  }
  for (const path of ["/home", "/inbox", "/projects", "/work/projects/abc", "/notes"]) {
    assert.equal(usesPhoneHomeLayout(path), true, path);
  }
  assert.equal(usesPhoneHomeLayout("/notes", "?note=note-42"), false);
  assert.equal(usesPhoneHomeLayout("/work/projects/abc", "?view=board&item=abc"), false);
  assert.equal(usesPhoneHomeLayout("/projects", "?view=economics"), false);
  assert.deepEqual(workspaceLens("/my-work", "?view=today"), { kind: "my-work", section: "today" });
  assert.deepEqual(workspaceLens("/my-work", "?view=events"), { kind: "my-work", section: "week" });
  assert.deepEqual(workspaceLens("/my-work", "?view=today", true), { kind: "my-work", section: "assigned" });
});

test("mobile core hides advanced chrome in the live shell", () => {
  const css = readFileSync(resolve("src/index.css"), "utf8");
  const workspace = readFileSync(resolve("src/components/DelivereeWorkspace.tsx"), "utf8");
  const items = readFileSync(resolve("src/components/WorkItemsCenter.tsx"), "utf8");
  assert.match(css, /\.do-shell\.is-mobile-core \.do-mobile-advanced/);
  assert.match(css, /\.do-mobile-dock/);
  assert.match(workspace, /do-mobile-dock/);
  assert.match(workspace, /useMobileCore/);
  assert.match(workspace, /usesPhoneHomeLayout/);
  assert.doesNotMatch(workspace, /mobileCoreFallbackPath|mobileIds/);
  assert.match(workspace, /talk-odysseus/);
  assert.match(workspace, /header-settings/);
  assert.match(workspace, /header-collab/);
  assert.match(workspace, /"nav-settings"/);
  assert.match(workspace, /"nav-collab"/);
  assert.doesNotMatch(
    workspace,
    /do-nav-admin do-mobile-advanced/,
  );
  assert.match(css, /\.do-shell\.is-mobile-core \.do-panel \{[\s\S]*width: 100%/);
  assert.match(items, /do-mobile-advanced/);
  assert.match(items, /\["title", "status", "priority", "due"\]/);
});
