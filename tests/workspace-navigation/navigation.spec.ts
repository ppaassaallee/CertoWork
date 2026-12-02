import { expect, test } from "@playwright/test";

const fixture = "/tests/workspace-navigation/harness.html";

test.beforeEach(async ({ page }) => {
  // Only the local Express host may receive requests from this fixture.
  await page.route("**/*", (route) => route.request().url().startsWith("http://localhost:3124/") ? route.continue() : route.abort());
});

test("task-oriented navigation keeps routes, current location and browser history", async ({ page }) => {
  await page.goto(`${fixture}#/home`);
  const nav = page.getByRole("navigation", { name: "Workspace navigation" });
  await expect(nav.locator('a[aria-current="page"]')).toHaveText("Home");
  await nav.getByRole("link", { name: "Requests" }).click();
  await expect(page.getByRole("heading", { name: "Requests" })).toBeVisible();
  await expect(nav.locator('a[aria-current="page"]')).toHaveAccessibleName("Requests");
  await page.getByRole("link", { name: "Waiting" }).click();
  await expect(page.getByRole("link", { name: "Waiting" })).toHaveAttribute("aria-current", "page");
  await page.goBack();
  await expect(page.getByRole("link", { name: "Inbox" })).toHaveAttribute("aria-current", "page");
  await page.goForward();
  await expect(page.getByRole("link", { name: "Waiting" })).toHaveAttribute("aria-current", "page");
  await expect(nav.getByRole("link", { name: "Certo Run" })).toHaveCount(0);
});

test("deep-linked resolved requests open even with nothing in Inbox", async ({ page }) => {
  await page.goto(`${fixture}#/requests?ticket=c`);
  await expect(page.getByRole("heading", { name: "Resolve duplicate import" })).toBeVisible();
  await expect(page.getByText("No requests here")).toBeVisible();
});

test("Spanish mobile navigation reaches Team Work and keeps browser history", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${fixture}?locale=es#/home`);
  await page.locator('button[aria-controls="workspace-sidebar"]').click();
  const link = page.getByRole("link", { name: "Trabajo en equipo", exact: true });
  await link.focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/#\/team-work$/);
  await page.goBack();
  await expect(page).toHaveURL(/#\/home$/);
  await page.goForward();
  await expect(page).toHaveURL(/#\/team-work$/);
  await page.goto(`${fixture}?locale=es#/team-work/reporting`);
  await expect(page.getByRole("heading", { name: "Route fixture: /team-work/reporting" })).toBeVisible();
});

test("request drafts stay with their request and visibility, including while sending", async ({ page }) => {
  await page.goto(`${fixture}#/requests`);
  await page.getByRole("button", { name: /Update client access/ }).click();
  await page.getByTestId("requests-reply-internal").click();
  await page.getByRole("textbox", { name: "Internal note" }).fill("Internal follow-up");
  await page.getByTestId("requests-reply-public").click();
  await expect(page.getByRole("textbox", { name: "Public reply" })).toBeEmpty();
  await page.getByRole("button", { name: /Confirm delivery date/ }).click();
  await expect(page.getByRole("textbox", { name: "Public reply" })).toBeEmpty();
  await page.getByRole("textbox", { name: "Public reply" }).fill("Draft for Ben");
  await page.getByRole("button", { name: /Update client access/ }).click();
  await page.getByTestId("requests-reply-internal").click();
  await expect(page.getByRole("textbox", { name: "Internal note" })).toHaveValue("Internal follow-up");
  await page.getByRole("button", { name: "Save note" }).click();
  await page.getByRole("button", { name: /Confirm delivery date/ }).click();
  await expect(page.getByTestId("sent-reply")).toHaveText("a:internal:Internal follow-up");
  await expect(page.getByRole("textbox", { name: "Public reply" })).toHaveValue("Draft for Ben");
});

test("a failed reply preserves the draft and is not presented as sent", async ({ page }) => {
  await page.goto(`${fixture}#/requests`);
  await page.getByRole("button", { name: /Update client access/ }).click();
  await page.getByRole("textbox", { name: "Public reply" }).fill("reject-fixture");
  await page.getByRole("button", { name: "Send reply" }).click();
  await expect(page.getByRole("alert")).toContainText("Could not confirm this message");
  await expect(page.getByRole("textbox", { name: "Public reply" })).toHaveValue("reject-fixture");
  await expect(page.getByTestId("sent-reply")).toBeEmpty();
});

test("mobile workspace navigation exposes real routes and preserves back and forward", async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${fixture}?locale=es#/home`);
  await page.locator('button[aria-controls="workspace-sidebar"]').click();
  const nav = page.getByRole("navigation", { name: "Navegación del espacio" });
  await expect(nav.getByRole("link", { name: "Aprobaciones" })).toBeVisible();
  await page.screenshot({ path: info.outputPath("mobile-navigation.png"), animations: "disabled" });
  await nav.getByRole("link", { name: "Aprobaciones" }).click();
  await expect(page.getByRole("heading", { name: "Aprobaciones" })).toBeVisible();
  await page.screenshot({ path: info.outputPath("mobile-approvals.png"), animations: "disabled" });
  await expect(page.getByRole("button", { name: /Pendientes/ })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: /Aprobadas/ }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByText("Reviewed: release checklist")).toBeVisible();
  await page.goBack();
  await expect(page.getByText("Home fixture")).toBeVisible();
  await page.goForward();
  await expect(page.getByRole("heading", { name: "Aprobaciones" })).toBeVisible();
  await page.goto(`${fixture}?locale=es#/requests/new`);
  await expect(page.getByRole("heading", { name: "Solicitudes" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Nueva solicitud" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("button", { name: "EN", exact: true })).toHaveCount(0);
  await page.goto(`${fixture}#/invoices`);
  await expect(page.getByRole("heading", { name: "Invoices" })).toBeVisible();
  await page.goto(`${fixture}#/run/week`);
  await expect(page.getByRole("heading", { name: "Module unavailable" })).toBeVisible();
  await page.goto(`${fixture}?role=run-fixture#/run/week`);
  await expect(page.getByRole("heading", { name: "Route fixture: /run/week" })).toBeVisible();
});

test("request form shares the same location and action hierarchy", async ({ page }, info) => {
  await page.goto(`${fixture}#/requests/new`);
  await expect(page.getByRole("textbox", { name: "Short title" })).toBeVisible();
  await expect(page.getByRole("link", { name: "New request" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("button", { name: "Create request" })).toBeDisabled();
  await page.screenshot({ path: info.outputPath("desktop-request-form.png"), animations: "disabled" });
});

test("brief disclosure only appears when a description is truncated", async ({ page }) => {
  await page.goto(`${fixture}#/work/projects/short`);
  await expect(page.getByText("Release the new account dashboard.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Read brief" })).toHaveCount(0);
  await page.goto(`${fixture}#/work/projects/long`);
  await page.getByRole("button", { name: "Read brief" }).click();
  await expect(page.getByRole("dialog", { name: "Project brief" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "Project brief" })).toHaveCount(0);
});
