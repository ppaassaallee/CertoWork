import { test, expect } from "@playwright/test";
const storageStub = `
const template={id:"trash",workspaceId:"fixture",surface:"projects-list",name:"Deleted projects",scope:"personal",ownerId:"me",layout:"list",columns:[{id:"title"},{id:"status"}],quickActions:[],filters:[{columnId:"status",op:"eq",value:"deleted"}],sort:[],groupBy:null,density:"comfortable",createdAt:"2026-11-24",updatedAt:"2026-11-24"};
export async function listViews(){return JSON.parse(localStorage.getItem("fixture-views")||"null")||[template]}
export async function createView(value){if(localStorage.getItem("reject-view-write"))throw Error("Fixture write rejected");const result={...value,id:crypto.randomUUID(),isDefault:false};const all=await listViews();localStorage.setItem("fixture-views",JSON.stringify([...all,result]));return result}
export async function updateView(id,patch){const all=await listViews();const next=all.map(row=>row.id===id?{...row,...patch}:row);localStorage.setItem("fixture-views",JSON.stringify(next));return next.find(row=>row.id===id)}
export async function deleteView(){}
export function nextPersonalViewName(){return "My view"}
export async function persistDefaultCopy(value,userId,name){return createView({...value,name,scope:"personal",ownerId:userId})}
export function getLastUsedViewId(){return localStorage.getItem("fixture-last-view")}
export async function setLastUsedView(user,surface,id){localStorage.setItem("fixture-last-view",id)}
`;
test.beforeEach(async ({ page }) => {
  await page.route(/https:\/\/.*(googleapis|firebaseio)\.com/, (route) => route.abort());
  await page.route(/\/src\/lib\/views\/storage\.ts(?:\?|$)/, (route) =>
    route.fulfill({ contentType: "application/javascript", body: storageStub }),
  );
  await page.goto("/tests/project-delete/harness.html");
});

test("Projects Default groups by project type while an ungrouped personal view is preserved", async ({ page }) => {
  await page.evaluate(() => localStorage.setItem("fixture-projects", JSON.stringify([
    { id: "client", title: "Client project", status: "active", workCategory: "Client Delivery", workspaceId: "fixture", userId: "me" },
    { id: "uncategorized", title: "Uncategorized project", status: "active", workspaceId: "fixture", userId: "me" },
  ])));
  await page.reload();
  const list = page.getByTestId("projects-asana-list");
  const groupControl = page.getByTestId("views-group");
  await expect(groupControl).toContainText("Project type");
  await expect(list.getByRole("heading", { name: "Client Delivery 1 project" })).toBeVisible();
  await expect(list.getByRole("heading", { name: "Unclassified 1 project" })).toBeVisible();
  await groupControl.click();
  const editor = page.getByTestId("views-customizer");
  await expect(editor.getByRole("combobox")).toHaveValue("project_type");
  await editor.getByRole("combobox").selectOption("");
  await editor.getByRole("button", { name: "Apply", exact: true }).click();
  await expect(page.getByRole("button", { name: "My view", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(list.getByTestId("view-group-block")).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("button", { name: "My view", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(list.getByTestId("view-group-block")).toHaveCount(0);
  await page.getByRole("button", { name: "Default", exact: true }).click();
  await expect(list.getByRole("heading", { name: "Client Delivery 1 project" })).toBeVisible();
});
test("default and Clear all hide deleted; acknowledged soft deletion stays removed on refresh; restore works", async ({
  page,
}) => {
  const list = page.getByTestId("projects-asana-list");
  await expect(list).toContainText("Live project");
  await expect(list).not.toContainText("Deleted project");
  await expect(list).not.toContainText("Tombstone project");
  await expect(list).not.toContainText("Archived project");
  await page.getByRole("button", { name: "Clear portfolio filters", exact: true }).click();
  await expect(list).toContainText("Completed project");
  await expect(list).not.toContainText("Archived project");
  await expect(list).not.toContainText("Deleted project");
  await expect(list).not.toContainText("Tombstone project");
  await page.getByRole("button", { name: "Move fixture to Deleted", exact: true }).click();
  await expect(list).not.toContainText("Live project");
  await page.reload();
  await expect(list).not.toContainText("Live project");
  await page.getByRole("button", { name: "Restore fixture project" }).click();
  await expect(list).toContainText("Live project");
});
test("explicit Archived filters work and Default hides the archive again", async ({ page }) => {
  const list = page.getByTestId("projects-asana-list");
  await page.getByTestId("views-filter").click();
  const editor = page.getByTestId("views-customizer");
  await editor.getByRole("combobox", { name: "Field" }).selectOption("status");
  await editor.getByRole("combobox", { name: "Value" }).selectOption("archived");
  await editor.getByRole("button", { name: "Apply", exact: true }).click();
  await expect(list.getByRole("button", { name: "Open Archived project" })).toBeVisible();
  await expect(list).not.toContainText("Live project");
  await page.getByRole("button", { name: "Default", exact: true }).click();
  await expect(list).not.toContainText("Archived project");
  await expect(list).toContainText("Live project");
  await page.getByTestId("projects-more-filters").click();
  await page.getByTestId("projects-advanced-filters").getByRole("button", { name: "Archived", exact: true }).click();
  await expect(list.getByRole("button", { name: "Open Archived project" })).toBeVisible();
});

test("lifecycle review requires a choice and move destination; Escape doesn't apply changes", async ({ page }) => {
  const open = page.getByRole("button", { name: "Review lifecycle fixture" });
  await open.click();
  const dialog = page.getByTestId("project-lifecycle-dialog");
  await expect(dialog.getByText("2 open / 3 linked items", { exact: false })).toBeVisible();
  const save = dialog.getByRole("button", { name: "Move to Deleted" });
  await expect(save).toBeDisabled();
  await dialog.getByRole("radio", { name: /Move open work/ }).check();
  await expect(save).toBeDisabled();
  await dialog.getByRole("combobox", { name: "Destination project" }).selectOption("target");
  await expect(save).toBeEnabled();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId("fixture-lifecycle-choice")).toBeEmpty();
  await open.click();
  await dialog.getByRole("radio", { name: /Move open work/ }).check();
  await dialog.getByRole("combobox", { name: "Destination project" }).selectOption("target");
  await save.click();
  await expect(page.getByTestId("fixture-lifecycle-choice")).toHaveText("move_items:target");
});
test("saved Deleted view is explicit and Default exits trash", async ({ page }) => {
  const list = page.getByTestId("projects-asana-list");
  const deletedView = page.getByRole("button", { name: "Deleted projects", exact: true });
  const defaultView = page.getByRole("button", { name: "Default", exact: true });
  await deletedView.click();
  await expect(deletedView).toHaveAttribute("aria-pressed", "true");
  await expect(defaultView).toHaveAttribute("aria-pressed", "false");
  await expect(list).toContainText("Deleted project");
  await expect(list).toContainText("Tombstone project");
  await expect(list.getByTestId("projects-asana-row").filter({ hasText: "Tombstone project" })).toContainText("Deleted");
  await expect(list).not.toContainText("Live project");
  await defaultView.click();
  await expect(defaultView).toHaveAttribute("aria-pressed", "true");
  await expect(deletedView).toHaveAttribute("aria-pressed", "false");
  await expect(list).toContainText("Live project");
  await expect(list).not.toContainText("Deleted project");
});
test("a rejected write never claims to have deleted a project", async ({ page }) => {
  const list = page.getByTestId("projects-asana-list");
  await page.getByLabel("Reject fixture writes").check();
  await list.getByTestId("projects-row-select").first().click();
  const status = page.getByLabel("Bulk project status");
  await status.selectOption("archived");
  await status.locator("..").getByRole("button", { name: "Apply", exact: true }).click();
  await expect(page.getByTestId("project-bulk-feedback")).toContainText("failed");
  await expect(list).toContainText("Live project");
});

test("an empty saved view keeps its filters and offers a way to review them", async ({ page }) => {
  await page.evaluate(() => localStorage.setItem("fixture-projects", "[]"));
  await page.reload();
  const deleted = page.getByRole("button", { name: "Deleted projects", exact: true });
  await deleted.click();
  await expect(deleted).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("No projects are visible in this view.")).toBeVisible();
  await page.getByRole("button", { name: "Review filters" }).click();
  await expect(page.getByTestId("views-customizer")).toBeVisible();
  await expect(deleted).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("No projects are visible in this view.")).toBeVisible();
});

test("portfolio status filters change the mobile project list", async ({ page }) => {
  await page.setViewportSize({ width:390, height:740 });
  const list = page.getByTestId("projects-asana-list");
  await expect(list).toContainText("Live project");
  await page.getByTestId("projects-more-filters").click();
  await page.getByTestId("projects-advanced-filters").getByRole("button", { name:"Completed", exact:true }).click();
  await expect(list).toContainText("Completed project");
  await expect(list).not.toContainText("Live project");
  await page.getByRole("button", { name:"Clear portfolio filters", exact:true }).click();
  await expect(list).toContainText("Live project");
});

test("keyboard focus enters saved-view filters and returns on Escape", async ({ page }) => {
  const filter = page.getByTestId("views-filter");
  await filter.focus();
  await filter.press("Enter");
  await expect(page.getByTestId("views-customizer").getByRole("combobox", { name:"Field" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(filter).toBeFocused();
});

test("bulk classification survives reload and can be combined in a saved view", async ({ page }) => {
  await page.evaluate(() => localStorage.setItem("fixture-projects", JSON.stringify([
    { id: "live", title: "Live project", status: "active", workspaceId: "fixture", userId: "me" },
    { id: "second", title: "Second project", status: "active", workspaceId: "fixture", userId: "me" },
    { id: "other", title: "Other project", status: "active", workspaceId: "fixture", userId: "me" },
  ])));
  await page.reload();
  const list = page.getByTestId("projects-asana-list");
  const live = list.getByTestId("projects-asana-row").filter({ hasText: "Live project" });
  await live.getByTestId("projects-row-select").click();
  await list.getByTestId("projects-asana-row").filter({ hasText: "Second project" }).getByTestId("projects-row-select").click();
  const bulk = page.getByTestId("project-bulk-actions");
  await bulk.getByLabel("Project type", { exact: true }).selectOption({ label: "Client Delivery" });
  await bulk.getByLabel("Project type", { exact: true }).locator("..").getByRole("button", { name: "Apply", exact: true }).click();
  await expect(bulk.getByTestId("project-bulk-feedback")).toContainText("Project type: 2 projects updated");
  await bulk.getByLabel("Classification field").selectOption("product_service");
  await bulk.getByLabel("Product / service", { exact: true }).selectOption("__custom__");
  await bulk.getByLabel("New classification value").fill("Speech Analytics");
  await bulk.getByLabel("Product / service", { exact: true }).locator("..").getByRole("button", { name: "Apply", exact: true }).click();
  await expect(bulk.getByTestId("project-bulk-feedback")).toContainText("Product / service: 2 projects updated");
  await page.getByTestId("views-group").click();
  const editor = page.getByTestId("views-customizer");
  await editor.getByRole("combobox").selectOption("project_type");
  await editor.getByRole("button", { name: "Apply", exact: true }).click();
  await expect(list.getByRole("heading", { name: /Client Delivery/ })).toBeVisible();
  await page.getByTestId("views-filter").click();
  await editor.getByRole("combobox", { name: "Field" }).selectOption("product_service");
  await editor.getByRole("combobox", { name: "Value" }).selectOption({ label: "Speech Analytics" });
  await editor.getByRole("button", { name: "Apply", exact: true }).click();
  await expect(list.getByRole("heading", { name: /Unclassified/ })).toHaveCount(0);
  await page.reload();
  await expect(list.getByRole("heading", { name: /Client Delivery/ })).toBeVisible();
  await expect(list.getByTestId("projects-asana-row")).toHaveCount(2);
  await expect(list.getByRole("heading", { name: /Unclassified/ })).toHaveCount(0);
});

test("tag blocks have summaries, keyboard collapse, and select only expanded rows", async ({ page }) => {
  await page.getByTestId("projects-more-filters").click();
  await page.getByRole("button", { name: "Clear portfolio filters", exact: true }).click();
  await page.getByTestId("views-group").click();
  const editor = page.getByTestId("views-customizer");
  await editor.getByRole("combobox").selectOption("tags");
  await editor.getByRole("button", { name: "Apply", exact: true }).click();
  const list = page.getByTestId("projects-asana-list");
  const delivery = list.getByTestId("view-group-block").filter({ has: page.getByRole("heading", { name: "Delivery 1 project" }) });
  const none = list.getByTestId("view-group-block").filter({ has: page.getByRole("heading", { name: "No tag 1 project" }) });
  await expect(delivery).toContainText("Live project");
  await expect(none).toContainText("Completed project");
  await expect(list.getByRole("heading", { name: /Internal/ })).toHaveCount(0);
  await delivery.getByTestId("projects-row-select").click();
  const toggle = delivery.getByRole("button", { name: "Delivery 1 project" });
  await toggle.press("Enter");
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(delivery).not.toContainText("Live project");
  await expect(none).toContainText("Completed project");
  await expect(page.getByTestId("project-bulk-actions")).toHaveCount(0);
  await list.getByTestId("projects-select-all-header").click();
  await expect(none.getByTestId("projects-row-select")).toHaveAttribute("aria-label", "Deselect project");
  await toggle.press("Space");
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(delivery.getByTestId("projects-row-select")).toHaveAttribute("aria-label", "Select project");
});

for (const rejectWrite of [false, true]) {
  test(`Apply filters the projects immediately and ${rejectWrite ? "reports a failed save" : "persists after reload"}`, async ({ page }) => {
    if (rejectWrite) await page.evaluate(() => localStorage.setItem("reject-view-write", "1"));
    await page.getByTestId("views-filter").click();
    const editor = page.getByTestId("views-customizer");
    await editor.getByRole("combobox", { name:"Field" }).selectOption("title");
    await editor.getByRole("combobox", { name:"Condition" }).selectOption("contains");
    await editor.getByRole("textbox", { name:"Value" }).fill("Missing project");
    await editor.getByRole("button", { name:"Apply", exact:true }).click();
    const list = page.getByTestId("projects-asana-list");
    await expect(list).not.toContainText("Live project");
    if (rejectWrite) {
      await expect(page.getByRole("alert")).toContainText("the saved view could not be updated");
    } else {
      await expect(page.getByRole("button", { name:"My view", exact:true })).toHaveAttribute("aria-pressed", "true");
      await page.reload();
      await expect(page.getByRole("button", { name:"My view", exact:true })).toHaveAttribute("aria-pressed", "true");
      await expect(list).not.toContainText("Live project");
    }
  });
}
