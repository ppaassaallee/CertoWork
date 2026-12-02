import { test, expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { read } from "xlsx";

test("weekly employee checklist nudges, records the week and switches language", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-10T16:00:00Z"));
  await page.goto("/tests/team/harness.html?weekly&member");
  await expect(page.getByRole("status").filter({ hasText: "Submit hours for" })).toBeVisible();
  await page.getByRole("button", { name: "Open weekly reporting" }).click();
  const checklist = page.getByRole("region", { name: "My weekly checklist" });
  await expect(checklist.getByText("Overdue")).toBeVisible();
  await checklist.getByRole("button", { name: "Submit week" }).first().click();
  await checklist.getByRole("button", { name: "Confirm submission" }).click();
  await expect(checklist.getByText("Submitted late")).toBeVisible();
  await expect(page.getByRole("button", { name: "New reporting team" })).toHaveCount(0);
  await page.getByRole("button", { name: "Español" }).click();
  await expect(page.getByText("Enviada tarde")).toBeVisible();
});

test("owner can create a reporting team and assign a workspace member", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-10T16:00:00Z"));
  await page.goto("/tests/team/harness.html?weekly");
  await page.getByRole("button", { name: "Open weekly reporting" }).click();
  await page.getByRole("button", { name: "New reporting team" }).click();
  await page.getByLabel("Team name").fill("Client delivery");
  await page.getByLabel("Direct supervisor").selectOption("claire");
  await page.getByRole("button", { name: "Save team" }).click();
  await expect(page.getByLabel("Reporting team")).toHaveValue("fixture-new");
  await page.getByLabel("Workspace member").selectOption("ana");
  await page.getByRole("button", { name: "Assign or move to this team" }).click();
  const table = page.getByRole("region", { name: "Team compliance by week" });
  await expect(table.getByRole("row", { name: /Ana Martínez/ })).toContainText("Not assigned");
});

test("reporting has its own destination; week and project survive navigation", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.clock.setFixedTime(new Date("2026-12-10T16:00:00Z"));
  await page.evaluate(() => sessionStorage.clear());
  await page.goto("/tests/team/harness.html?navigation");
  await page.getByRole("button", { name: "Next week" }).click();
  const week = page.locator('input[type="date"]').first();
  await expect(week).toHaveValue("2026-12-14");
  await page.getByRole("combobox", { name: "Project filter" }).selectOption("p");
  await page.getByRole("button", { name: "Team reporting", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Team reporting", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Missing submissions" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole("button", { name: "Team planning", exact: true }).click();
  await expect(week).toHaveValue("2026-12-14");
  await expect(page.getByRole("combobox", { name: "Project filter" })).toHaveValue("p");
});

test("supervisor sees missing weeks, exports a cross-month report, and previews a PDF", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-10T16:00:00Z"));
  await page.goto("/tests/team/harness.html?weekly&supervisor");
  await page.getByRole("button", { name: "Open weekly reporting" }).click();
  const table = page.getByRole("region", { name: "Team compliance by week" });
  await expect(table.getByRole("row", { name: /Ben Torres/ })).toContainText("Overdue");
  await expect(table.getByRole("row", { name: /Ben Torres/ })).toContainText("0%");
  await expect(page.getByRole("button", { name: "Edit team" })).toHaveCount(0);
  await page.getByLabel("From week").selectOption("2026-11-30");
  await page.getByLabel("Through week").selectOption("2026-12-07");
  const [download] = await Promise.all([
    page.waitForEvent("download"), page.getByRole("button", { name: "Download Excel" }).click(),
  ]);
  expect(download.suggestedFilename()).toBe("certo-timesheets-2026-11-30-2026-12-13.xlsx");
  const workbook = read(await readFile((await download.path())!), { type: "buffer" });
  expect(workbook.SheetNames).toEqual(["Hours summary", "Compliance", "Time entries"]);
  expect(workbook.Sheets["Compliance"].D2.v).toBe("Not assigned");
  expect(workbook.Sheets["Time entries"].C2.v).toBe("=Sample billable task");
  expect(workbook.Sheets["Time entries"].C2.f).toBeUndefined();
  expect(workbook.Sheets["Time entries"].G2.v).toBe(1.5);
  await page.getByRole("button", { name: "Prepare PDF" }).click();
  await expect(page.getByRole("button", { name: "Print / save PDF" })).toBeVisible();
  await expect(page.frameLocator('iframe[title="Weekly timesheet report preview"]').getByRole("heading", { name: "Weekly timesheets" })).toBeVisible();
});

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
  await page.route("**/*", route => route.request().url().startsWith("http://localhost:3121/") ? route.continue() : route.abort());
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
    .getByRole("combobox", { name: "Project filter", exact: true })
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
