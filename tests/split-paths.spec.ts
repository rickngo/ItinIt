import { expect, type Locator, type Page } from "@playwright/test";
import { failNextSave, open, test } from "./app";

const firstDay = "2027-05-05";

async function createTrip(page: Page) {
  await page.getByRole("banner").getByRole("button", { name: "My trips" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Create trip" }).click();
  await dialog.getByLabel("Trip name").fill("Lisbon with friends");
  await dialog.getByLabel("Destination", { exact: true }).fill("Lisbon, Portugal");
  await dialog.getByLabel("Start date").fill(firstDay);
  await dialog.getByLabel("End date").fill("2027-05-06");
  await dialog.getByLabel("Destination time zone").fill("Europe/Lisbon");
  await dialog.getByRole("button", { name: "Create trip" }).click();
  await expect(page.getByRole("heading", { name: "Lisbon with friends" })).toBeVisible();
}

async function addVisit(page: Page, name: string, start: string, end: string, overlaps = false) {
  await page.getByRole("button", { name: `Add an activity on ${firstDay}` }).click();
  await page.getByRole("button", { name: "More options" }).click();
  const editor = page.getByRole("dialog", { name: "Add to itinerary" });
  await editor.getByLabel("Name", { exact: true }).fill(name);
  await editor.getByRole("button", { name: "Timed", exact: true }).click();
  await editor.getByLabel("Start time").fill(start);
  await editor.getByLabel("End time").fill(end);
  await editor.getByRole("button", { name: "Add to itinerary" }).click();
  if (overlaps) await page.getByRole("button", { name: "Keep overlap" }).click();
  await expect(editor).toHaveCount(0);
}

const dialog = (page: Page, name: string) => page.getByRole("dialog", { name, exact: true });
const button = (scope: Page | Locator, name: string) => scope.getByRole("button", { name, exact: true });
const visit = (page: Page, name: string) => page.getByRole("button", { name: new RegExp("^" + name + ",") });
const profile = (page: Page) => page.getByLabel("Viewing itinerary");
const header = (page: Page) => page.getByRole("button", { name: /^Separate plans for/ }).first();
async function guest(scope: Locator, name: string) {
  await scope.getByLabel("Traveler name").fill(name);
  await button(scope, "Add traveler").click();
}

async function start(page: Page, names = ["Maya", "Jonah"]) {
  await button(page, "Plan separately").click();
  const editor = dialog(page, "Plan separately");
  for (const name of names) await guest(editor, name);
  return editor;
}

// The sample trip has booked stays, so new travelers are checked against them.
async function create(page: Page, editor: Locator) {
  await button(editor, "Plan separately").click();
  await button(page, "Confirm attendance").click();
  await expect(editor).toHaveCount(0);
}

async function plans(page: Page) {
  await header(page).click();
  return dialog(page, "Separate plans");
}

async function openSettings(page: Page) {
  if (!(await page.locator("#view-settings").isVisible())) await button(page, "View settings").click();
}

test("splits from a visit, schedules parallel visits, previews and changes membership, then reunites", async ({
  page,
}) => {
  await open(page);
  await createTrip(page);
  await addVisit(page, "Tile museum", "10:00", "11:00");
  await addVisit(page, "Riverside walk", "10:00", "11:00", true);
  await addVisit(page, "Lunch together", "11:30", "12:30");
  const museum = visit(page, "Tile museum");
  const walk = visit(page, "Riverside walk");
  await expect(museum).toHaveAccessibleName(/Time conflict/);
  await expect(profile(page)).toHaveCount(0);
  await museum.click();
  await button(dialog(page, "Edit visit"), "Plan separately").click();
  const editor = dialog(page, "Plan separately");
  await expect(editor.getByLabel("Start time")).toHaveValue("10:00");
  await expect(editor.getByLabel("End time")).toHaveValue("11:00");
  for (const name of ["Maya", "Jonah"]) await guest(editor, name);
  await button(editor, "Maya").click();
  await button(editor, "Plan separately").click();
  await expect(editor).toHaveCount(0);
  await expect(profile(page).locator("option")).toHaveText([
    "Alex (you)",
    "Maya",
    "Jonah",
    "Everyone · Overview",
    "Manage travelers…",
  ]);
  await profile(page).selectOption({ label: "Everyone · Overview" });
  const overview = page.getByRole("region", { name: /daily agenda/ });
  for (const name of ["Tile museum", "Riverside walk", "Lunch together"]) {
    await expect(overview.getByRole("group", { name: new RegExp("^" + name + ",") })).toHaveCount(1);
  }
  await expect(overview.locator(".ag-add, .ag-resize, [draggable=true]")).toHaveCount(0);
  await button(page, "List").click();
  await expect(overview.getByRole("group", { name: /^Riverside walk,/ })).toBeVisible();
  await button(page, "Grid").click();
  await page.keyboard.press("Escape");
  await expect(profile(page).locator("option:checked")).toHaveText("Alex (you)");
  await expect(walk).toHaveCount(0);
  await expect(museum).not.toHaveAccessibleName(/Time conflict/);
  await expect(visit(page, "Lunch together")).toBeVisible();
  const preview = await plans(page);
  await expect(preview).toContainText("Riverside walk");
  await expect(button(preview, "Edit visit")).toHaveCount(0);
  await button(preview, "View Jonah’s itinerary").click();
  await expect(museum).toHaveCount(0);
  await expect(walk).not.toHaveAccessibleName(/Time conflict/);
  await expect(visit(page, "Lunch together")).toBeVisible();
  await button(await plans(page), "Edit plans").click();
  const edit = dialog(page, "Edit separate plans");
  await button(edit, "Maya").click();
  await button(edit, "Save changes").click();
  await profile(page).selectOption({ label: "Maya" });
  await expect(walk).toBeVisible();
  await expect(museum).toHaveCount(0);
  const resize = button(page, "Resize separate plans");
  await resize.press("ArrowDown");
  await expect(header(page)).toContainText("11:15 AM");
  await resize.press("ArrowUp");
  await expect(header(page)).toHaveAccessibleName(/11:00 AM/);
  await button(await plans(page), "Edit plans").click();
  await button(edit, "End separate plans").click();
  const remove = dialog(page, "End separate plans?");
  await expect(remove.getByRole("combobox")).toHaveValue("keep");
  await button(remove, "End separate plans").click();
  await button(page, "Keep overlap").click();
  await expect(remove).toHaveCount(0);
  await page.reload();
  await expect(header(page)).toHaveCount(0);
  await expect(museum).toHaveAccessibleName(/Time conflict/);
  await expect(walk).toHaveAccessibleName(/Time conflict/);
  await expect(visit(page, "Lunch together")).toBeVisible();
});

test("keeps a linked booking once per traveler, previews separation and protects a late guest", async ({
  page,
}) => {
  await open(page);
  const editor = await start(page);
  await editor.getByLabel("Start date").fill("2027-04-07");
  await editor.getByLabel("Start time").fill("13:00");
  await editor.getByLabel("End time").fill("16:00");
  await expect(editor.getByLabel(/Keep and link/)).toBeChecked();
  await editor.getByLabel("Existing activities").selectOption("shared");
  await expect(editor.getByLabel(/Keep and link/)).toHaveCount(0);
  await editor.getByLabel("Existing activities").selectOption("fresh");
  await create(page, editor);
  const pottery = visit(page, "Pottery studio visit");
  await expect(pottery).toHaveCount(1);
  await expect(pottery).toHaveAccessibleName(/Booked.*3 attending/);
  await pottery.click();
  const edit = dialog(page, "Edit visit");
  await edit.getByLabel("Visit notes").fill("Bring a bag");
  await button(edit, "Save changes").click();
  await expect(page.getByText(/Updated for You, Maya, Jonah/)).toBeVisible();
  await profile(page).selectOption({ label: "Maya" });
  await pottery.click();
  await expect(edit.getByLabel("Visit notes")).toHaveValue("Bring a bag");
  await button(edit, "Customize").click();
  const customize = dialog(page, "Customize attendance");
  await button(customize, "Jonah").click();
  await expect(button(customize, "Make independent")).toBeDisabled();
  await button(customize, "Jonah").click();
  await button(customize, "Make independent").click();
  const copy = dialog(page, "Make independent");
  await expect(copy).toContainText("Maya, Jonah");
  await expect(copy).toContainText("You will keep the original");
  await button(copy, "Create independent visit").click();
  const warning = dialog(page, "Review confirmed bookings");
  await expect(warning).toContainText("Pottery studio visit");
  await button(warning, "Cancel").click();
  await expect(copy).toBeVisible();
  await button(copy, "Create independent visit").click();
  await button(warning, "Confirm attendance").click();
  await expect(pottery).toHaveCount(1);
  await expect(pottery).not.toHaveAccessibleName(/Booked|conflict/);
  await pottery.click();
  await expect(edit.getByLabel("Visit notes")).toHaveValue("Bring a bag");
  await button(edit, "Cancel").click();
  await profile(page).selectOption({ label: "Alex (you)" });
  await expect(pottery).toHaveAccessibleName(/Booked/);
  // The same button sits in the same place on every tab.
  const places = new Set<string>();
  for (const tab of ["Activities", "Stays", "Transport", "Itinerary"]) {
    await button(page, tab).click();
    places.add(JSON.stringify(await button(page, "Manage travelers").boundingBox()));
  }
  expect(places.size).toBe(1);
  await button(page, "Manage travelers").click();
  const roster = dialog(page, "Manage travelers");
  await guest(roster, "Priya");
  await button(roster, "Save travelers").click();
  await expect(warning).toContainText("Hana House");
  await button(warning, "Confirm attendance").click();
  await profile(page).selectOption({ label: "Priya" });
  await expect(header(page)).toHaveAccessibleName(/Maya, Jonah, Priya/);
  await expect(pottery).not.toHaveAccessibleName(/Booked/);
});

test("retains working day and zoom across profiles, tabs and reloads but resets in a new session", async ({
  page,
  context,
}) => {
  await open(page);
  await button(page, "Manage travelers").click();
  const roster = dialog(page, "Manage travelers");
  await guest(roster, "Maya");
  await button(roster, "Save travelers").click();
  await button(page, "Confirm attendance").click();
  await openSettings(page);
  await page.getByLabel("Visible days").selectOption("3");
  await page.keyboard.press("Escape");
  await openSettings(page);
  await page.getByLabel("Grid zoom").selectOption("Detailed");
  await page.keyboard.press("Escape");
  await button(page, "Next day").click();
  await expect(page.locator('[data-ag-header="2027-04-06"]')).toHaveAttribute("data-working", "true");
  await profile(page).selectOption({ label: "Maya" });
  await expect(page.locator('[data-ag-header="2027-04-06"]')).toHaveAttribute("data-working", "true");
  await openSettings(page);
  await expect(page.getByLabel("Grid zoom")).toHaveValue("Detailed");
  await button(page, "Activities").click();
  await button(page, "Itinerary").click();
  await page.reload();
  await expect(profile(page).locator("option:checked")).toHaveText("Maya");
  await button(page, "Plan separately").click();
  const editor = dialog(page, "Plan separately");
  await expect(editor.getByLabel("Start date")).toHaveValue("2027-04-06");
  await expect(button(editor, "Create Maya’s plan")).toBeEnabled();
  const fresh = await context.newPage();
  await open(fresh);
  await expect(profile(fresh).locator("option:checked")).toHaveText("Alex (you)");
});

test("makes a second plan over multiple days without disturbing another group", async ({ page }) => {
  await open(page);
  const editor = await start(page, ["Maya", "Jonah", "Alice"]);
  await editor.getByLabel("End date").fill("2027-04-07");
  await editor.getByLabel("End time").fill("12:00");
  await button(editor, "Maya").click();
  await create(page, editor);
  await expect(page.locator(".ag-plan-tint")).toHaveCount(3);
  await expect(visit(page, "Bamboo grove walk")).toHaveCount(0);
  await expect(visit(page, "Train to Arashiyama")).toBeVisible();
  await profile(page).selectOption({ label: "Jonah" });
  await button(await plans(page), "Plan separately").click();
  await expect(editor.getByLabel("End date")).toHaveValue("2027-04-07");
  await expect(button(editor, "Maya")).toHaveCount(0);
  await button(editor, "Create Jonah’s plan").click();
  await expect(visit(page, "Bamboo grove walk")).toHaveCount(0);
  await profile(page).selectOption({ label: "Alice" });
  await expect(visit(page, "Bamboo grove walk")).toBeVisible();
  await expect(visit(page, "Pottery studio visit")).toBeVisible();
  await profile(page).selectOption({ label: "Maya" });
  await expect(visit(page, "Bamboo grove walk")).toHaveCount(0);
  await expect(visit(page, "Pottery studio visit")).toBeVisible();
});

test("drags a saved idea into the selected plan and keeps a linked exception through a group change", async ({
  page,
}) => {
  await open(page);
  const editor = await start(page, ["Maya", "Jonah", "Alice"]);
  await editor.getByLabel("End time").fill("14:00");
  await button(editor, "Maya").click();
  await create(page, editor);
  const card = page.locator("aside .idea-card").filter({ hasText: "Kyoto Railway Museum" });
  await card.dragTo(page.locator('[data-ag-day="2027-04-05"]'), { targetPosition: { x: 75, y: 220 } });
  const museum = visit(page, "Kyoto Railway Museum");
  await expect(museum).toBeVisible();
  const id = await museum.locator("xpath=ancestor::*[@data-ag-entry][1]").getAttribute("data-ag-entry");
  await profile(page).selectOption({ label: "Jonah" });
  await expect(museum).toHaveCount(0);
  await profile(page).selectOption({ label: "Alex (you)" });
  await museum.click();
  await button(dialog(page, "Edit visit"), "Customize").click();
  const attendance = dialog(page, "Customize attendance");
  await button(attendance, "Jonah").click();
  await button(attendance, "Save attendance").click();
  await button(page, "Keep overlap").click();
  await button(await plans(page), "Edit plans").click();
  const edit = dialog(page, "Edit separate plans");
  await button(edit, "Maya").click();
  await button(edit, "Save changes").click();
  await profile(page).selectOption({ label: "Maya" });
  await expect(museum).toHaveCount(0);
  await profile(page).selectOption({ label: "Jonah" });
  await page.reload();
  await expect(museum).toHaveCount(1);
  await expect(museum.locator("xpath=ancestor::*[@data-ag-entry][1]")).toHaveAttribute("data-ag-entry", id!);
});

test("moves a booked split with its original reservation and visit offset", async ({ page }) => {
  await open(page);
  const editor = await start(page, ["Maya"]);
  await editor.getByLabel("Start date").fill("2027-04-07");
  await editor.getByLabel("Start time").fill("13:00");
  await editor.getByLabel("End time").fill("16:00");
  await create(page, editor);
  await button(await plans(page), "Move split").press("Enter");
  const move = dialog(page, "Move split");
  await expect(move).toContainText("1 visit moves");
  await move.getByLabel("Start date").fill("2027-04-09");
  await move.getByLabel("Start time").fill("14:00");
  await button(move, "Move split").click();
  const warning = dialog(page, "Move a booked visit?");
  await expect(warning).toContainText("Apr 7");
  await expect(warning).toContainText("Apr 9");
  await button(warning, "Confirm move").click();
  await page.reload();
  await expect(visit(page, "Pottery studio visit")).toHaveAccessibleName(/3:00–4:30 PM.*Booked/);
});

test("retains exceptions and a failed draft, and prevents incomplete guest and membership saves", async ({
  page,
}) => {
  await open(page);
  const editor = await start(page, ["Amy"]);
  await editor.getByLabel("Traveler name").fill("Lee");
  await expect(button(editor, "Plan separately")).toBeDisabled();
  await editor.getByLabel("Traveler name").press("Enter");
  await editor.getByLabel("Start date").fill("2027-04-07");
  await editor.getByLabel("Start time").fill("13:00");
  await editor.getByLabel("End time").fill("16:00");
  await editor.locator("summary").click();
  await editor.getByLabel(/Pottery studio/).selectOption("fresh");
  await editor.locator("summary").click();
  await editor.getByLabel("Existing activities").selectOption("shared");
  await expect(editor.getByText(/Booked · Start fresh/)).toBeVisible();
  await expect(editor.getByLabel(/Keep and link/)).toHaveCount(0);
  await failNextSave(page, "Storage full");
  await button(editor, "Plan separately").click();
  await button(page, "Confirm attendance").click();
  await expect(editor.getByRole("alert")).toContainText("Storage full");
  await expect(editor.getByText(/Booked · Start fresh/)).toBeVisible();
  await button(editor, "Plan separately").click();
  await button(page, "Confirm attendance").click();
  await expect(visit(page, "Pottery studio visit")).toHaveCount(0);
  await button(await plans(page), "Edit plans").click();
  const edit = dialog(page, "Edit separate plans");
  await expect(edit.getByRole("button", { name: "Close dialog" })).toBeFocused();
  await button(edit, "Amy").click();
  await button(edit, "Lee").click();
  await expect(button(edit, "Save changes")).toBeDisabled();
  await button(edit, "Amy").click();
  await expect(edit.getByRole("alert")).toHaveCount(0);
  await expect(button(edit, "Save changes")).toBeEnabled();
});

test("keyboard users can start at the beginning of an empty separate plan in List", async ({ page }) => {
  await open(page);
  await createTrip(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  const name = "Marianna Alexandra Fernandes";
  const editor = await start(page, [name]);
  await button(editor, "Plan separately").press("Enter");
  await button(page, "List").click();
  const gap = button(page, "Add activity on " + firstDay + " at 10:00 AM · 1h gap");
  await expect(gap).toHaveText("1h gap");
  await gap.press("Enter");
  await expect(page.getByLabel("Start time")).toHaveValue("10:00");
  await button(page, "Cancel").click();
  await profile(page).selectOption({ label: name });
  await expect(header(page)).toHaveAccessibleName(new RegExp(name));
  const names = await header(page).locator("span").first().boundingBox();
  const times = await header(page).locator("span").last().boundingBox();
  expect(times!.y).toBeGreaterThanOrEqual(names!.y + names!.height - 1);
  await expect(gap).toBeVisible();
});
