import { expect, test } from "@playwright/test";
const url = "/tests/workspace-navigation/start-working.html";

test.beforeEach(async ({ page }) => {
  await page.route("**/*", route => route.request().url().startsWith("http://localhost:3124/") ? route.continue() : route.abort());
});

test("focus plans a next action, saves a private draft and writes only after explicit review", async ({ page }) => {
  await page.goto(url);
  const opener = page.getByRole("button", { name: "Start working" });
  await opener.click();
  const dialog = page.getByRole("dialog", { name: "Start working" });
  await dialog.getByLabel("What needs your attention?").fill("The brief is due today.");
  await dialog.getByLabel("Minutes available").fill("30");
  await dialog.getByRole("button", { name: "Build my focus" }).click();
  await expect(dialog.getByText("Draft the opening paragraph.")).toBeVisible();
  await dialog.getByLabel("What did you do?").fill("I drafted the opening.");
  await page.keyboard.press("Escape");
  await expect(opener).toBeFocused();
  await opener.click();
  await expect(dialog.getByLabel("What did you do?")).toHaveValue("I drafted the opening.");
  await dialog.getByRole("button", { name: "Review changes" }).click();
  await expect(dialog.getByLabel("Shared comment")).toHaveValue("The opening is drafted.");
  await expect(page.getByTestId("focus-update")).toBeEmpty();
  await dialog.getByRole("button", { name: "Create follow-up" }).click();
  await expect(page.getByTestId("focus-update")).toHaveText("work/followUp/Check the revised numbers");
  await expect(dialog.getByRole("button", { name: "Create follow-up" })).toBeDisabled();
});

test("Spanish mobile can plan from task signals when the AI is unavailable", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 740 });
  await page.goto(`${url}?es&offline`);
  await page.getByRole("button", { name: "Empezar a trabajar" }).click();
  await page.getByLabel("Minutos disponibles").fill("30");
  await page.getByRole("button", { name: "Preparar mi enfoque" }).click();
  await expect(page.getByText("La IA no está disponible. El plan usa tus prioridades y fechas.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Write the brief" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "En espera" })).toBeVisible();
  expect(await page.getByRole("dialog").evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
});
