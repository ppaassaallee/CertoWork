import { expect, test } from "@playwright/test";
const url = "/tests/workspace-navigation/start-working.html";

test.beforeEach(async ({ page }) => {
  await page.route("**/*", route => route.request().url().startsWith("http://localhost:3124/") ? route.continue() : route.abort());
  await page.clock.setFixedTime(new Date("2026-12-12T12:00:00-06:00"));
});

test("focus plans a next action, saves a private draft and writes only after explicit review", async ({ page }, testInfo) => {
  await page.goto(url);
  const opener = page.getByRole("button", { name: "Start working" });
  await opener.click();
  const dialog = page.getByRole("dialog", { name: "Start working" });
  await expect(dialog.getByText("Review the opening paragraph with the project owner.")).toBeVisible();
  await expect(dialog.locator(".sw-active").getByText("Vanguard", { exact: true })).toBeVisible();
  await expect(dialog.locator(".sw-active").getByRole("list", { name: "Item hierarchy" })).toContainText("Customer portal");
  await expect(dialog.locator(".sw-active").getByRole("list", { name: "Item hierarchy" })).toContainText("Intake flow");
  await expect(dialog.getByText(/FIRST RECOMMENDED BLOCK ·.+–/)).toBeVisible();
  await testInfo.attach("contextual-agenda", { body: await dialog.screenshot(), contentType: "image/png" });
  await dialog.getByRole("button", { name: "Record progress" }).click();
  await dialog.getByLabel("What did you do?").fill("I drafted the opening.");
  await page.keyboard.press("Escape");
  await expect(opener).toBeFocused();
  await opener.click();
  await dialog.getByRole("button", { name: "Record progress" }).click();
  await expect(dialog.getByLabel("What did you do?")).toHaveValue("I drafted the opening.");
  await dialog.getByRole("button", { name: "Review changes" }).click();
  await expect(dialog.getByLabel("Shared comment")).toHaveValue("The opening is drafted.");
  await expect(page.getByTestId("focus-update")).toBeEmpty();
  await dialog.getByRole("button", { name: "Create follow-up" }).click();
  await expect(page.getByTestId("focus-update")).toHaveText("work/followUp/Check the revised numbers");
  await expect(dialog.getByRole("button", { name: "Create follow-up" })).toBeDisabled();
  await dialog.getByLabel("Tell AI what to change").fill("Focus on the sponsor");
  await dialog.getByRole("button", { name: "Revise agenda" }).click();
  await expect(dialog.getByText("Ask the sponsor to choose one intake option.")).toBeVisible();
  await dialog.getByRole("button", { name: "Remove from plan" }).click();
  await expect(dialog.getByText("Ask the sponsor to choose one intake option.")).toHaveCount(0);
  await dialog.getByRole("button", { name: "Add an existing item" }).click();
  await dialog.getByRole("button", { name: /Write the brief/ }).click();
  await expect(dialog.locator(".sw-active")).toContainText("Write the brief");
});

test("Spanish mobile can plan from task signals when the AI is unavailable", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 740 });
  await page.goto(`${url}?es&offline`);
  await page.getByRole("button", { name: "Empezar a trabajar" }).click();
  await expect(page.getByText("La IA no está disponible. El plan usa tu calendario, prioridades y fechas.")).toBeVisible();
  await expect(page.locator(".sw-active")).toContainText("Confirma quién tiene el siguiente paso");
  await expect(page.getByText("En espera", { exact: true })).toBeVisible();
  expect(await page.getByRole("dialog").evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
});
