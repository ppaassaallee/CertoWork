import { expect, test } from "@playwright/test";

const path = "/tests/workspace-navigation/harness.html?role=run-fixture&locale=es#/my-work/focus";
test.beforeEach(async ({ page }) => {
  await page.route("**/*", route => route.request().url().startsWith("http://localhost:3124/") ? route.continue() : route.abort());
});
test("choose actual workspace items by hierarchy and keep only three priorities", async ({ page }) => {
  await page.goto(path);
  await expect(page.getByRole("heading", { name: "Enfoque", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Certo Run", exact: true })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Mi trabajo", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("button", { name: "Platform launch", exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Todo lo visible" }).click();
  await expect(page.getByText("Release › Platform launch › Onboarding flow › Account setup", { exact: true })).toBeVisible();
  await expect(page.getByText("Private other tenant")).toHaveCount(0);
  for (const title of ["Platform launch", "Onboarding flow", "Account setup"]) {
    await page.getByRole("button", { name: `Priorizar: ${title}`, exact: true }).click();
  }
  await expect(page.getByRole("button", { name: "Priorizar: Write help copy" })).toBeDisabled();
  await page.getByRole("button", { name: "Quitar prioridad: Platform launch" }).click();
  await page.getByRole("searchbox", { name: "Buscar ítems" }).fill("subtarea");
  await expect(page.getByRole("button", { name: "Write help copy", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Write help copy", exact: true }).click();
  await expect(page.getByTestId("sent-reply")).toHaveText("subtask");
  await expect(page.getByRole("link", { name: "Decisiones", exact: true })).toHaveAttribute("href", /history=queue&queue=decide/);
});

test("the long list scrolls inside the shell on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 740 });
  await page.goto(path);
  await page.getByRole("button", { name: "Todo lo visible" }).click();
  await page.getByRole("button", { name: "Mostrar más" }).click();
  const row = page.getByRole("button", { name: "Work item 29", exact: true });
  await row.scrollIntoViewIfNeeded();
  await expect(row).toBeInViewport();
  const width = await page.getByTestId("work-focus").evaluate(el => el.scrollWidth - el.clientWidth);
  expect(width).toBeLessThanOrEqual(1);
});
