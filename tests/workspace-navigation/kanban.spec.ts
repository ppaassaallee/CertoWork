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
