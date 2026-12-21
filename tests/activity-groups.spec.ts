import { expect, test, type Page } from "@playwright/test";
import { decodeTrip, TRIPS_STORAGE_KEY } from "../lib/model";
import { sampleTrip } from "../lib/seed";

test.use({ viewport: { width: 1280, height: 800 }, reducedMotion: "reduce" });
const button = (p: Page, name: string) => p.getByRole("button", { name, exact: true });
const group = (p: Page) => p.getByLabel("Group by", { exact: true });
const headings = (p: Page) => p.locator(".activity-group button");
const read = async (p: Page) => decodeTrip(await p.evaluate(
  key => JSON.parse(localStorage.getItem(key)!)[0], TRIPS_STORAGE_KEY,
));

async function start(page: Page, trip = sampleTrip) {
  await page.addInitScript(({ key, trip }) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify([trip]));
  }, { key: TRIPS_STORAGE_KEY, trip });
  await page.goto("/");
  await button(page, "Activities").click();
}

test("regional folds, search, Gallery and group preference follow the visible records", async ({ page }) => {
  await start(page);
  await expect(group(page)).toHaveValue("");
  await group(page).selectOption("region");
  await expect(headings(page).first()).toHaveText("Arashiyama 3");
  await expect(headings(page).last()).toHaveText(/Unassigned/);
  await expect(button(page, "Sort by Subregion")).toBeVisible();
  await button(page, "Collapse all").press("Enter");
  await expect(page.locator(".activity-row")).toHaveCount(0);
  const search = page.getByLabel("Search activities", { exact: true });
  await search.fill("Higashiyama");
  await expect(headings(page)).toHaveCount(0);
  await expect(button(page, "Expand all")).toHaveCount(0);
  await expect(page.locator(".activity-row")).toHaveCount(3);
  await expect(button(page, "Sort by Location")).toBeVisible();
  await search.clear();
  await expect(page.locator(".activity-row")).toHaveCount(0);
  await button(page, "Expand all").press("Enter");
  await button(page, "Gallery view").press("Enter");
  await expect(page.locator(".activity-row")).toHaveCount(17);
  await expect(page.locator(".activity-col-region").first()).toHaveText("—");
  await group(page).selectOption("category");
  await expect(page.locator(".activity-col-category").first()).toHaveText("Outdoors");
  await button(page, "Accommodation").click();
  await button(page, "Activities").click();
  await expect(group(page)).toHaveValue("category");
  await page.reload();
  await button(page, "Activities").click();
  await expect(group(page)).toHaveValue("category");
  await group(page).selectOption("subRegion");
  await expect(headings(page)).toHaveText(["Unassigned 17"]);
  await group(page).selectOption("status");
  await expect(headings(page)).toHaveCount(2);
});

test("a single region leaves the saved grouping available for other collections", async ({ page }) => {
  const trip = structuredClone(sampleTrip);
  for (const a of trip.activities) if (["activity", "food"].includes(a.kind)) a.regionId = trip.regions[0].id;
  await page.addInitScript(() => localStorage.setItem("itinit.group.activities.device", "region"));
  await start(page, trip);
  await expect(group(page)).toHaveValue("");
  await expect(group(page).locator('option[value="region"]')).toHaveCount(0);
  await expect(headings(page)).toHaveCount(0);
  await expect(button(page, "Sort by Location")).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("itinit.group.activities.device"))).toBe("region");
});

test("select all shown and bulk changes omit collapsed rows", async ({ page }) => {
  await start(page);
  await group(page).selectOption("region");
  await button(page, "Collapse all").click();
  await headings(page).first().press("Enter");
  await page.locator(".activity-collection .select-plans").click();
  await button(page, "Select all shown").click();
  await expect(page.getByText("3 selected")).toBeVisible();
  await headings(page).first().click();
  await expect(button(page, "Edit activities")).toBeDisabled();
  await headings(page).nth(1).click();
  await button(page, "Select all shown").click();
  await button(page, "Edit activities").click();
  await page.getByRole("dialog").getByLabel(/Suggested duration/).fill("47");
  await button(page, "Apply changes").click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const saved = await read(page);
  expect(saved.activities.filter(a => a.suggestedDuration === 47).map(a => a.regionId))
    .toEqual(Array(3).fill("region-Downtown Kyoto"));
  expect(saved.visits).toEqual(sampleTrip.visits);
});

test("calendar-plus schedules the chosen duplicate in a grouped gallery", async ({ page }) => {
  const trip = structuredClone(sampleTrip);
  const first = trip.activities.find(a => a.name === "Kyoto Railway Museum")!;
  const second = trip.activities.find(a => a.name === "Evening on the Kamo River")!;
  first.name = second.name = "Print studio";
  await start(page, trip);
  await group(page).selectOption("region");
  await button(page, "Gallery view").click();
  const schedule = page.locator(`[data-activity="${second.id}"]`).getByRole("button", { name: "Schedule Print studio" });
  await expect(schedule).toHaveAccessibleDescription(/Downtown Kyoto/);
  await schedule.press("Enter");
  await button(page, "Add visit").press("Enter");
  await expect(page.locator(".visit-panel:visible")).toHaveCount(0);
  const saved = await read(page);
  expect(saved.dayIdeas.filter(i => [first.id, second.id].includes(i.activityId)).map(i => i.activityId))
    .toEqual([second.id]);
});

test("restores a failed device preference without changing trip records", async ({ page }) => {
  await start(page);
  const original = await read(page);
  await page.evaluate(() => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key.startsWith("itinit.group.activities.")) {
        Storage.prototype.setItem = write;
        throw Error("Device full");
      }
      write.call(this, key, value);
    };
  });
  await group(page).selectOption("region");
  await expect(headings(page).first()).toBeVisible();
  const alert = page.locator(".activity-collection").getByRole("alert");
  await expect(alert).toContainText("save grouping");
  await button(page, "Retry").click();
  await expect(alert).toHaveCount(0);
  await page.reload();
  await button(page, "Activities").click();
  await expect(group(page)).toHaveValue("region");
  expect(await read(page)).toEqual(original);
});

test("quick filters share the existing facets and clear without losing grouping", async ({ page }) => {
  await start(page);
  await group(page).selectOption("category");
  await page.getByLabel("Filter by category", { exact: true }).selectOption("Food & drink");
  await page.getByLabel("Filter by planning status").selectOption("Planned");
  await expect(headings(page)).toHaveCount(1);
  await expect(headings(page)).toContainText("Food & drink");
  await button(page, "Filters · 2").click();
  await expect(page.getByRole("checkbox", { name: "Food & drink", exact: true })).toBeChecked();
  await page.getByRole("checkbox", { name: "Activity", exact: true }).check();
  await expect(page.getByLabel("Filter by category", { exact: true }).locator("option:checked")).toHaveText("2 selected");
  await button(page, "Clear all").click();
  await expect(headings(page)).toHaveCount(2);
  await expect(group(page)).toHaveValue("category");
});

test("a recent exception stays editable without joining a filtered bulk selection", async ({ page }) => {
  await start(page);
  await group(page).selectOption("category");
  await page.getByLabel("Filter by planning status").selectOption("Booked");
  const matches = await page.locator(".activity-row").count();
  expect(matches).toBeGreaterThan(0);
  await button(page, "New activity").click();
  await page.locator(".quick-activity input").fill("Pottery studio visit");
  await page.locator(".quick-activity input").press("Enter");
  await button(page, "Close panel").click();
  const recent = page.locator(".activity-row").filter({ hasText: "Outside current filters" });
  await expect(recent.locator(".activity-col-category")).toHaveText("—");
  await button(page, "Choose columns").click();
  await expect(page.getByRole("checkbox", { name: "Subcategory", exact: true })).toBeVisible();
  await button(page, "Choose columns").click();
  await page.locator(".activity-collection .select-plans").click();
  await button(page, "Select all shown").click();
  await expect(page.locator(".selection-bar strong")).toHaveText(matches + " selected");
  await expect(recent).toHaveAttribute("data-selected", "false");
  await recent.locator(".activity-title").press("Enter");
  await expect(recent).toHaveAttribute("data-selected", "true");
  await page.getByLabel("Search activities", { exact: true }).fill("studio");
  await expect(recent).toHaveAttribute("data-selected", "false");
});

test("search starts at the top and keyboard hints distinguish group and repeat actions", async ({ page }) => {
  await start(page);
  await group(page).selectOption("region");
  await group(page).press("Tab");
  await expect(button(page, "Expand all")).toBeFocused();
  const scroll = page.locator(".activity-scroll");
  await scroll.evaluate(el => el.scrollTop = 360);
  await page.getByLabel("Search activities", { exact: true }).fill("a");
  await expect.poll(() => scroll.evaluate(el => el.scrollTop)).toBe(0);
  const repeat = button(page, "Add another visit to Bamboo grove walk");
  await repeat.focus();
  await expect.poll(() => repeat.evaluate(el => getComputedStyle(el, "::after").content)).toContain("Add another visit");
  await repeat.press("Enter");
  await expect(button(page, "Add visit")).toBeVisible();
  await expect(page.getByLabel("Visit notes")).toHaveValue("");
});
