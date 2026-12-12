import { expect, test } from "@playwright/test";

const fixture = "/tests/workspace-navigation/harness.html";
test.beforeEach(async ({ page }) => {
  await page.route("**/*", route => route.request().url().startsWith("http://localhost:3124/") ? route.continue() : route.abort());
});

test("copying outside a grouped My Work list cannot complete its items", async ({ page }) => {
  await page.goto(`${fixture}#/my-work?grouped=1`);
  await expect(page.getByTestId("grouped-items-list")).toBeVisible();
  await page.keyboard.press("Meta+c");
  await page.keyboard.press("Control+c");
  await expect(page.getByTestId("sent-reply")).toBeEmpty();
  await page.getByRole("button", { name:"Account setup", exact:true }).click();
  await expect(page.getByRole("dialog", { name:/detail/i })).toBeVisible();
  await expect(page.getByTestId("item-modal-v2").locator("textarea").first()).toHaveValue("Account setup");
  await page.getByRole("button", { name:"Close", exact:true }).click();
  await page.getByRole("button", { name:"Mark done: Account setup", exact:true }).click();
  await expect(page.getByTestId("sent-reply")).toHaveText("pbi");
});

test("one list shows short work and errands, closes items and keeps future reminders separate", async ({ page }) => {
  await page.goto(`${fixture}#/my-work/quick`);
  await expect(page.getByRole("heading", { name:"Quick list", exact:true })).toBeVisible();
  await expect(page.getByRole("button", { name:"Return a call", exact:true })).toBeVisible();
  await expect(page.getByRole("button", { name:"Pick up the parcel", exact:true })).toBeVisible();
  await expect(page.getByRole("button", { name:"Renew the pass", exact:true })).toBeHidden();
  await page.getByRole("button", { name:"Errands", exact:true }).click();
  await expect(page.getByRole("button", { name:"Return a call", exact:true })).toHaveCount(0);
  await page.getByRole("button", { name:"Mark done: Pick up the parcel", exact:true }).click();
  await expect(page.getByRole("button", { name:"Pick up the parcel", exact:true })).toHaveCount(0);
  await page.getByRole("button", { name:"Reminders", exact:true }).click();
  await expect(page.getByRole("button", { name:"Renew the pass", exact:true })).toBeVisible();
});

test("create a dated reminder and bring an existing item into the quick list on Spanish mobile", async ({ page }) => {
  await page.setViewportSize({ width:390, height:740 });
  await page.goto(`${fixture}?locale=es#/my-work/quick`);
  await page.getByRole("textbox", { name:"Título del ítem", exact:true }).fill("Renovar licencia");
  await page.getByRole("combobox", { name:"Categoría de lista rápida" }).selectOption("reminder");
  await expect(page.getByRole("button", { name:"Agregar a la lista" })).toBeDisabled();
  await page.getByLabel("Fecha del recordatorio").fill("2099-01-03");
  await page.getByRole("button", { name:"Agregar a la lista" }).click();
  await expect(page.getByRole("button", { name:"Renovar licencia", exact:true })).toBeVisible();
  await page.getByRole("button", { name:"Usar un ítem existente" }).click();
  await page.getByRole("searchbox", { name:"Buscar un ítem existente" }).fill("vendor");
  await page.getByRole("combobox", { name:"Ítem existente", exact:true }).selectOption("vendor");
  await page.getByRole("combobox", { name:"Categoría de lista rápida" }).selectOption("errand");
  await page.getByRole("button", { name:"Agregar a la lista" }).click();
  await expect(page.getByRole("button", { name:"Check vendor reply", exact:true })).toHaveCount(1);
  expect(await page.getByTestId("quick-work").evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
});

test("opens the real item detail from Quick list and Focus", async ({ page }) => {
  await page.goto(`${fixture}#/my-work/quick`);
  await page.getByRole("button", { name:"Return a call", exact:true }).click();
  await expect(page.getByRole("dialog", { name:/detail/i })).toBeVisible();
  await expect(page.getByTestId("item-modal-v2").locator("textarea").first()).toHaveValue("Return a call");
  await page.goto(`${fixture}?role=run-fixture&detail=1#/my-work/focus`);
  await page.getByRole("button", { name:"Account setup", exact:true }).click();
  await expect(page.getByRole("dialog", { name:/detail/i })).toBeVisible();
  await expect(page.getByTestId("item-modal-v2").locator("textarea").first()).toHaveValue("Account setup");
});
