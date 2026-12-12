import { expect, test } from "@playwright/test";

const fixture = "/tests/workspace-navigation/kanban.html";
test.beforeEach(async ({ page }) => {
  await page.route("**/*", route => route.request().url().startsWith("http://localhost:3124/") ? route.continue() : route.abort());
});

test("project Kanban previews expand independently and connect cards across status columns", async ({ page }) => {
  await page.goto(fixture);
  const feature = page.getByTestId("kanban-card").filter({ has: page.getByRole("button", { name: "Customer onboarding", exact: true }) });
  const pbi = page.getByTestId("kanban-card").filter({ has: page.getByRole("button", { name: "Invite a customer", exact: true }) });
  await expect(feature.locator(".do-kanban-parent-trail")).toHaveText("Epic · New customer portal");
  const expand = feature.getByRole("button", { name: "Expand: Customer onboarding" });
  await expect(expand).toHaveAttribute("aria-expanded", "false");
  await expect(feature.getByText("Guide new customers", { exact: false })).toHaveCount(0);
  await expand.press("Enter");
  await expect(feature.getByText("Guide new customers", { exact: false })).toBeVisible();
  await expect(feature.getByRole("button", { name: /PBI.*Invite a customer/ })).toBeVisible();
  await expect(pbi.getByRole("button", { name: "Expand: Invite a customer" })).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByTestId("selected-card")).toBeEmpty();
  await feature.getByRole("button", { name: /PBI.*Invite a customer/ }).click();
  await expect(page.getByTestId("selected-card")).toHaveText("pbi");
  await page.getByTestId("item-modal-v2").getByRole("button", { name: "Close", exact: true }).click();
  await feature.getByRole("button", { name: "Collapse: Customer onboarding" }).click();
  await expect(feature.getByText("Guide new customers", { exact: false })).toHaveCount(0);
});

test("My Work offers the same compact board in Spanish without indenting standalone PBIs", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 740 });
  await page.goto(`${fixture}?my-work&es`);
  await page.getByRole("button", { name: "Tablero", exact: true }).click();
  const standalone = page.getByTestId("kanban-card").filter({ hasText: "Review competitor portals" });
  await expect(standalone.locator(".do-kanban-parent-trail")).toHaveCount(0);
  await standalone.getByRole("button", { name: "Expandir: Review competitor portals" }).click();
  await expect(standalone.getByText("Todavía no hay descripción.")).toBeVisible();
  await page.getByRole("button", { name: "Lista", exact: true }).click();
  await expect(page.getByTestId("kanban-board")).toHaveCount(0);
});

test("My Work hierarchy controls expand Features through a collapsed project and Epic", async ({ page }) => {
  await page.goto(`${fixture}?my-work`);
  const select = page.getByTestId("tree-level-select");
  const expand = page.getByTestId("tree-expand-level");
  const collapse = page.getByTestId("tree-collapse-level");
  const project = page.getByTestId("my-work-project-section").filter({ hasText: "Sample project" });
  const projectToggle = project.getByRole("button", { name: /^Sample project/ });
  const feature = page.getByText("Customer onboarding", { exact: true });
  const pbi = page.getByText("Invite a customer", { exact: true });
  await select.selectOption("epic");
  await collapse.click();
  await expect(feature).toHaveCount(0);
  await projectToggle.click();
  await expect(projectToggle).toHaveAttribute("aria-expanded", "false");
  await select.selectOption("feature");
  await expand.click();
  await expect(projectToggle).toHaveAttribute("aria-expanded", "true");
  await expect(feature).toBeVisible();
  await expect(pbi).toBeVisible();
  await collapse.click();
  await expect(feature).toBeVisible();
  await expect(pbi).toHaveCount(0);
});

test("My Work keeps the project and its Epic visible when grouped by project type in Spanish", async ({ page }) => {
  await page.route(/\/src\/lib\/views\/storage\.ts(?:\?|$)/, (route) =>
    route.fulfill({ contentType: "application/javascript", body: `
      export async function listViews() { return []; }
      export async function createView(value) { return { ...value, id: "fixture-view", isDefault: false }; }
      export async function updateView(id, patch) { return { ...patch, id }; }
      export function nextPersonalViewName() { return "Mi vista"; }
      export async function persistDefaultCopy(value) { return createView(value); }
      export function getLastUsedViewId() { return null; }
      export async function setLastUsedView() {}
    ` }),
  );
  await page.goto(`${fixture}?my-work&es&category-blocks`);
  await page.getByTestId("views-group").click();
  const editor = page.getByTestId("views-customizer");
  await editor.getByRole("combobox").selectOption({ label: "Tipo de proyecto" });
  await editor.getByRole("button", { name: "Aplicar", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Entrega a clientes" })).toBeVisible();
  const project = page.getByTestId("my-work-project-section").filter({ hasText: "Sample project" });
  await expect(project).toContainText("New customer portal");
  const groupToggle = page.getByRole("button", { name: /Entrega a clientes/ });
  await groupToggle.press("Enter");
  await expect(groupToggle).toHaveAttribute("aria-expanded", "false");
  await expect(project).toHaveCount(0);
  await expect(page.getByTestId("my-work-project-section").filter({ hasText: "Operations project" })).toContainText("Review operations");
  await page.getByTestId("tree-level-select").selectOption("feature");
  await page.getByTestId("tree-expand-level").click();
  await expect(groupToggle).toHaveAttribute("aria-expanded", "true");
  await expect(project).toContainText("New customer portal");
  await expect(project).toContainText("Invite a customer");
  await expect(page.getByRole("heading", { name: "Sin proyecto" })).toHaveCount(0);
});

test("My Work keeps one Inbox and reveals archived projects and removed items only on request", async ({ page }) => {
  await page.route(/\/src\/lib\/views\/storage\.ts(?:\?|$)/, (route) =>
    route.fulfill({ contentType: "application/javascript", body: `
      export async function listViews() { return []; }
      export async function createView(value) { return { ...value, id: "fixture-view", isDefault: false }; }
      export async function updateView(id, patch) { return { ...patch, id }; }
      export function nextPersonalViewName() { return "My view"; }
      export async function persistDefaultCopy(value) { return createView(value); }
      export function getLastUsedViewId() { return null; }
      export async function setLastUsedView() {}
    ` }),
  );
  await page.goto(`${fixture}?my-work&history`);
  await expect(page.getByText("Archived epic", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Deleted feature", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Open item in retired project", { exact: true })).toHaveCount(0);
  const inbox = page.getByTestId("my-work-project-section").filter({ hasText: "No project (Inbox)" });
  await expect(inbox).toHaveCount(1);
  await expect(inbox).toContainText("Loose item one");
  await expect(inbox).toContainText("Loose item two");
  await page.getByRole("button", { name: "Show archived projects", exact: true }).click();
  await expect(page.getByText("Open item in retired project", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Hide archived projects", exact: true }).click();
  await expect(page.getByText("Open item in retired project", { exact: true })).toHaveCount(0);
  await page.getByTestId("views-filter").click();
  const editor = page.getByTestId("views-customizer");
  await editor.getByRole("combobox", { name: "Field" }).selectOption("status");
  await editor.getByRole("combobox", { name: "Value" }).selectOption("deleted");
  await editor.getByRole("button", { name: "Apply", exact: true }).click();
  await expect(page.getByText("Deleted feature", { exact: true })).toBeVisible();
  await expect(page.getByText("Archived epic", { exact: true })).toHaveCount(0);
});
