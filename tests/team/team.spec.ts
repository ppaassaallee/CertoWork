import { test, expect, type Page } from "@playwright/test";

test("send requires preview and explicit confirmation; only owners see team review", async ({
  page,
}) => {
  await page.goto("/tests/team/harness.html?sharing");
  await page
    .getByRole("button", { name: "Send timesheet", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Preview hours" }),
  ).toBeDisabled();
  await page.getByRole("combobox", { name: "Recipient" }).selectOption("ben");
  await page.getByRole("button", { name: "Preview hours" }).click();
  await expect(page.getByText("ana fixture work")).toBeVisible();
  await page.getByRole("button", { name: "Confirm and send" }).click();
  await expect(page.getByText("Timesheet sent to Received.")).toBeVisible();
  await page.getByRole("button", { name: "Review team hours" }).click();
  await page.getByRole("combobox", { name: "Person" }).selectOption("ben");
  await page.getByRole("button", { name: "Preview hours" }).click();
  await expect(page.getByText("ben fixture work")).toBeVisible();
  await page.goto("/tests/team/harness.html?sharing&member");
  await expect(
    page.getByRole("button", { name: "Review team hours" }),
  ).toHaveCount(0);
});

test("an external person and a new project become plannable without leaving the matrix", async ({
  page,
}) => {
  await page.getByRole("button", { name: "Add external person" }).click();
  await page
    .getByRole("textbox", { name: "Person’s name" })
    .fill("Outside Designer");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(
    page.getByRole("rowheader", { name: /Outside Designer/ }),
  ).toBeVisible();
  await page.getByRole("button", { name: "New project", exact: true }).click();
  await page.getByRole("textbox", { name: "Project name" }).fill("Launch Prep");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page
    .getByRole("button", { name: /Outside Designer · Launch Prep:/ })
    .click();
  await expect(page.getByRole("dialog").getByText("Launch Prep")).toBeVisible();
});
test.beforeEach(async ({ page }) => {
  await page.route(/https:\/\/.*(googleapis|firebaseio)\.com/, (route) =>
    route.abort(),
  );
  await page.goto("/tests/team/harness.html");
});
async function capacity(page: Page) {
  await page.getByRole("button", { name: /Ana Martínez.*available/ }).click();
  const d = page.getByRole("dialog");
  await d.getByLabel("Protected reserve (hours)", { exact: true }).fill("8");
  await d.getByRole("button", { name: "Save plan", exact: true }).click();
  await expect(d).not.toBeVisible();
}
async function activity(
  page: Page,
  name: string,
  hours: string,
  project = "Certo platform",
  indirect = false,
) {
  await page
    .getByRole("button", { name: new RegExp(`Ana Martínez · ${project}:`) })
    .click();
  const d = page.getByRole("dialog");
  await d.getByRole("button", { name: "+ Add activity", exact: true }).click();
  await d.getByLabel("Activity", { exact: true }).fill(name);
  await d.getByLabel("Weekly allocation", { exact: true }).fill(hours);
  if (indirect)
    await d
      .getByRole("combobox", { name: "Contribution", exact: true })
      .selectOption("indirect");
  await d.getByRole("button", { name: "Save plan", exact: true }).click();
  await expect(d.getByRole("button", { name: new RegExp(name) })).toBeVisible();
  await d.getByRole("button", { name: "Close", exact: true }).click();
}
test("capacity, direct/indirect breakdown, full load remains visible under filter, persistence", async ({
  page,
}) => {
  await capacity(page);
  await activity(page, "Implementation", "24");
  await activity(page, "Reviews & mentoring", "4", "Certo platform", true);
  await activity(page, "Client delivery", "8", "Client onboarding");
  await expect(page.getByRole("row", { name: /Ana Martínez/ })).toContainText(
    "36:00 h",
  );
  await expect(page.getByRole("row", { name: /Ana Martínez/ })).toContainText(
    "0:00 h unallocated",
  );
  const matrix = page.getByRole("table", { name: /Weekly allocations/ });
  await expect(matrix.locator("tfoot")).toContainText("36:00");
  await page.getByText("Organize matrix", { exact: true }).click();
  const columns = page.getByRole("group", { name: "Project columns" });
  await columns.getByRole("combobox").selectOption("q");
  await columns.getByRole("button", { name: "Hide", exact: true }).click();
  await expect(
    matrix.getByRole("columnheader", { name: "Client onboarding" }),
  ).toHaveCount(0);
  await expect(matrix.getByRole("row", { name: /Ana Martínez/ })).toContainText(
    "36:00 h",
  );
  await columns.getByRole("button", { name: "Show", exact: true }).click();
  await columns.getByRole("button", { name: "Move earlier" }).click();
  await expect(matrix.getByRole("columnheader").nth(1)).toHaveText(
    "Client onboarding",
  );
  const people = page.getByRole("group", { name: "People rows" });
  await people.getByRole("combobox").selectOption("ben");
  await people.getByRole("button", { name: "Move earlier" }).click();
  await expect(matrix.locator("tbody tr").first()).toContainText("Ben Torres");
  await people.getByRole("button", { name: "Hide", exact: true }).click();
  await expect(matrix.getByRole("row", { name: /Ben Torres/ })).toHaveCount(0);
  await page
    .getByRole("combobox", { name: "Project", exact: true })
    .selectOption("p");
  await expect(page.getByRole("row", { name: /Ana Martínez/ })).toContainText(
    "0:00 h unallocated",
  );
  await page.getByRole("button", { name: "Refresh", exact: true }).click();
  await expect(page.getByRole("row", { name: /Ana Martínez/ })).toContainText(
    "36:00 h",
  );
  await page.locator(".cw-team-work").screenshot({
    path: "test-results/team/matrix-desktop.png",
  });
  await page.getByRole("button", { name: "Next week", exact: true }).click();
  await expect(page.getByRole("row", { name: /Ana Martínez/ })).toContainText(
    "44:00 h available",
  );
  await page
    .getByRole("button", { name: "Previous week", exact: true })
    .click();
  await expect(page.getByRole("row", { name: /Ana Martínez/ })).toContainText(
    "36:00 h",
  );
});

test("44-hour guard counts hidden projects and rejects an additional hour", async ({
  page,
}) => {
  await activity(page, "Weekly focus", "44");
  await page.getByText("Organize matrix", { exact: true }).click();
  const columns = page.getByRole("group", { name: "Project columns" });
  await columns.getByRole("combobox").selectOption("p");
  await columns.getByRole("button", { name: "Hide", exact: true }).click();
  await page
    .getByRole("button", { name: /Ana Martínez · Client onboarding:/ })
    .click();
  const dialog = page.getByRole("dialog");
  await dialog
    .getByRole("button", { name: "+ Add activity", exact: true })
    .click();
  await dialog.getByLabel("Activity", { exact: true }).fill("Over limit");
  await dialog.getByLabel("Weekly allocation", { exact: true }).fill("1");
  await dialog.getByRole("button", { name: "Save plan", exact: true }).click();
  await expect(dialog.getByRole("alert")).toContainText(
    "exceed available weekly capacity",
  );
});
test("RACI validation, percent allocation and explicit removal", async ({
  page,
}) => {
  await capacity(page);
  await page
    .getByRole("button", { name: /Ana Martínez · Certo platform:/ })
    .click();
  const d = page.getByRole("dialog");
  await d.getByRole("button", { name: "+ Add activity" }).click();
  await d.getByLabel("Activity", { exact: true }).fill("QA");
  await d
    .getByRole("combobox", { name: "Unit", exact: true })
    .selectOption("percent");
  await d.getByLabel("Weekly allocation", { exact: true }).fill("50");
  await expect(d.getByRole("button", { name: "Save plan" })).toBeEnabled();
  await d
    .getByRole("checkbox", { name: "Ana Martínez", exact: true })
    .uncheck();
  await d.getByRole("button", { name: "Save plan" }).click();
  await expect(d.getByRole("alert")).toContainText("at least one R");
  await d.getByRole("checkbox", { name: "Ana Martínez", exact: true }).check();
  await d.getByRole("button", { name: "Save plan" }).click();
  await expect(d.getByRole("button", { name: /QA.*18:00 h/ })).toBeVisible();
  await d.getByRole("button", { name: /QA.*18:00 h/ }).click();
  await expect(d.getByRole("combobox", { name: /Accountable/ })).toHaveValue(
    "ana",
  );
  await d.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(d.getByRole("alert")).toContainText("Recorded timesheets");
  await d.getByRole("button", { name: "Confirm removal" }).click();
  await expect(d.getByRole("button", { name: /QA.*18:00 h/ })).toHaveCount(0);
});
test("Spanish, phone scrolling, drawer navigation and read-only member", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Español" }).click();
  await expect(
    page.getByRole("heading", { name: "Planificación del equipo" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: /Ana Martínez · Certo platform:/ })
    .click();
  await page.getByRole("button", { name: "+ Agregar actividad" }).click();
  await page.getByLabel("Actividad", { exact: true }).fill("Revisión");
  await expect(
    page.getByRole("dialog").getByRole("button", { name: "Guardar plan" }),
  ).toBeEnabled();
  await page.screenshot({
    path: "test-results/team/drawer-mobile-es.png",
    fullPage: true,
  });
  const consulted = page
    .getByRole("dialog")
    .locator("details")
    .filter({ hasText: "C · Consultado" });
  await consulted.locator("summary").click();
  await consulted
    .getByRole("checkbox", { name: "Ben Torres", exact: true })
    .check();
  await expect(
    consulted.getByRole("checkbox", { name: "Ben Torres", exact: true }),
  ).toBeChecked();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).not.toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.goto("/tests/team/harness.html?member=1");
  await expect(page.getByRole("row", { name: /Ben Torres/ })).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: /Ana Martínez.*available/ }),
  ).toBeDisabled();
});
test("pending saves cannot be dismissed with Escape or close", async ({
  page,
}) => {
  await page.goto("/tests/team/harness.html?slow=1");
  await page
    .getByRole("button", { name: /Ana Martínez · Certo platform:/ })
    .click();
  const d = page.getByRole("dialog");
  await d.getByRole("button", { name: "+ Add activity" }).click();
  await d.getByLabel("Activity", { exact: true }).fill("Slow confirmation");
  await d.getByLabel("Weekly allocation", { exact: true }).fill("1");
  await d.getByRole("button", { name: "Save plan" }).click();
  await expect(
    d.getByRole("button", { name: "Close", exact: true }),
  ).toBeDisabled();
  await page.keyboard.press("Escape");
  await expect(d).toBeVisible();
  await expect(
    d.getByRole("button", { name: /Slow confirmation.*1:00 h/ }),
  ).toBeVisible();
});
