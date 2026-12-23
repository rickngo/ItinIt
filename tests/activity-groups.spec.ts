import { expect, type Page } from "@playwright/test";
import { choose, foldAll, menuButton, open, read, test } from "./app";
import {
  type ActivityGroup,
  activityGroups,
  activityRows,
  compareColumn,
  type Filters,
  hasMultipleRegions,
  matches,
} from "../components/library/activityRows";
import { agendaItems } from "../lib/model";
import { sampleTrip } from "../lib/sampleTrip";

test.use({ viewport: { width: 1280, height: 800 }, reducedMotion: "reduce" });
const button = (p: Page, name: string) => p.getByRole("button", { name, exact: true });
const group = (p: Page) => menuButton(p, "Group");
const headings = (p: Page) => p.locator(".activity-group button");

async function start(page: Page, trip = sampleTrip) {
  await open(page, trip);
  await button(page, "Activities").click();
}

test("regional folds, search, Gallery and group preference follow the visible records", async ({ page }) => {
  await start(page);
  await expect(group(page)).toHaveText("Group");
  await choose(page, "Group", "Region");
  await expect(headings(page).first()).toHaveText("Arashiyama 3");
  await expect(headings(page).last()).toHaveText(/Unassigned/);
  await expect(button(page, "Sort by Subregion")).toBeVisible();
  await foldAll(page, "Collapse all");
  await expect(page.locator(".activity-row")).toHaveCount(0);
  const search = page.getByLabel("Search activities", { exact: true });
  await search.fill("Higashiyama");
  await expect(headings(page)).toHaveCount(0);
  await group(page).click();
  await expect(button(page, "Expand all")).toBeDisabled();
  await page.keyboard.press("Escape");
  await expect(page.locator(".activity-row")).toHaveCount(3);
  await expect(button(page, "Sort by Location")).toBeVisible();
  await search.clear();
  await expect(page.locator(".activity-row")).toHaveCount(0);
  await foldAll(page, "Expand all");
  await button(page, "Card view").press("Enter");
  await expect(page.locator(".activity-row")).toHaveCount(17);
  await expect(page.locator(".activity-col-region").first()).toHaveText("—");
  await choose(page, "Group", "Category");
  await expect(page.locator(".activity-col-category").first()).toHaveText("Outdoors");
  await button(page, "Stays").click();
  await button(page, "Activities").click();
  await expect(group(page)).toHaveText("Group: Category");
  await page.reload();
  await button(page, "Activities").click();
  await expect(group(page)).toHaveText("Group: Category");
});

test("groups, sorts and searches activities, with missing values last", { tag: "@rules" }, () => {
  const names = (list: { name: string }[]) => list.map((r) => r.name);
  const trip = structuredClone(sampleTrip);
  const all = activityRows(trip, [], new Map());
  const shape = (rows: typeof all, field: ActivityGroup) =>
    activityGroups(rows, field).map((g) => [g.label, g.items.length]);
  expect(shape(all, "")).toEqual([["", 17]]);
  expect(shape(all, "subRegion")).toEqual([["", 17]]);
  expect(shape(activityRows(trip, agendaItems(trip), new Map()), "status").map(([label]) => label)).toEqual([
    "Planned",
    "Unplanned",
  ]);
  const regions = activityGroups(all, "region").map((g) => g.label);
  expect(regions[0]).toBe("Arashiyama");
  expect(regions.at(-1)).toBe("");
  expect(hasMultipleRegions(all)).toBe(true);

  // Capitals and spaces don't make another group, and numbers count as numbers.
  const [first, second, third] = all;
  const three = [
    { ...first, name: "Stop 10", subRegion: "Old town" },
    { ...second, name: "Stop 9", subRegion: "" },
    { ...third, name: "stop 2", subRegion: " old Town " },
  ];
  expect(shape(three, "subRegion")).toEqual([
    ["Old town", 2],
    ["", 1],
  ]);
  const sorted = (column: "name" | "subRegion", descending: boolean) =>
    names([...three].sort((a, b) => compareColumn(a[column], b[column], descending)));
  expect(sorted("name", false)).toEqual(["stop 2", "Stop 9", "Stop 10"]);
  expect(sorted("name", true)).toEqual(["Stop 10", "Stop 9", "stop 2"]);
  expect(sorted("subRegion", false).at(-1)).toBe("Stop 9");
  expect(sorted("subRegion", true).at(-1)).toBe("Stop 9");

  // A search looks at the region too. Choices of one filter add up, different filters narrow down.
  const found = (query: string, filters?: Filters) => all.filter((r) => matches(r, query, filters)).length;
  expect(found(" HIGASHIYAMA ")).toBe(3);
  expect(found("", { region: ["Higashiyama"] })).toBe(3);
  expect(found("", { region: ["Higashiyama", "Arashiyama"], status: [] })).toBe(6);
  expect(found("", { region: ["Higashiyama"], status: ["Booked"] })).toBe(0);
});

test("a single region leaves the saved grouping available for other collections", async ({ page }) => {
  const trip = structuredClone(sampleTrip);
  for (const a of trip.activities) if (["activity", "food"].includes(a.kind)) a.regionId = trip.regions[0].id;
  await page.addInitScript(() => localStorage.setItem("itinit.group.activities.device", "region"));
  await start(page, trip);
  await expect(group(page)).toHaveText("Group");
  await group(page).click();
  await expect(page.getByRole("radio", { name: "Region", exact: true })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(headings(page)).toHaveCount(0);
  await expect(button(page, "Sort by Location")).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("itinit.group.activities.device"))).toBe("region");
});

test("select all shown and bulk changes omit collapsed rows", async ({ page }) => {
  await start(page);
  await choose(page, "Group", "Region");
  await foldAll(page, "Collapse all");
  await headings(page).first().press("Enter");
  await page.locator(".activity-collection .select-plans").click();
  await button(page, "Select all shown").click();
  await expect(page.getByText("3 selected")).toBeVisible();
  await headings(page).first().click();
  await expect(button(page, "Edit activities")).toBeDisabled();
  await headings(page).nth(1).click();
  await button(page, "Select all shown").click();
  await button(page, "Edit activities").click();
  await page.getByRole("dialog").getByText("More", { exact: true }).click();
  await page.getByRole("dialog").getByLabel("Usual duration (min)").fill("47");
  await button(page, "Apply changes").click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const saved = await read(page);
  expect(saved.activities.filter((a) => a.suggestedDuration === 47).map((a) => a.regionId)).toEqual(
    Array(3).fill("region-Downtown Kyoto"),
  );
  expect(saved.visits).toEqual(sampleTrip.visits);
});

test("calendar-plus schedules the chosen duplicate in a grouped gallery", async ({ page }) => {
  const trip = structuredClone(sampleTrip);
  const first = trip.activities.find((a) => a.name === "Kyoto Railway Museum")!;
  const second = trip.activities.find((a) => a.name === "Evening on the Kamo River")!;
  first.name = second.name = "Print studio";
  await start(page, trip);
  await choose(page, "Group", "Region");
  await button(page, "Card view").click();
  const schedule = page
    .locator(`[data-activity="${second.id}"]`)
    .getByRole("button", { name: "Schedule Print studio" });
  await expect(schedule).toHaveAccessibleDescription(/Downtown Kyoto/);
  await schedule.press("Enter");
  await button(page, "Add visit").press("Enter");
  await expect(page.locator(".visit-panel:visible")).toHaveCount(0);
  const saved = await read(page);
  expect(
    saved.dayIdeas.filter((i) => [first.id, second.id].includes(i.activityId)).map((i) => i.activityId),
  ).toEqual([second.id]);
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
  await choose(page, "Group", "Region");
  await expect(headings(page).first()).toBeVisible();
  const alert = page.locator(".activity-collection").getByRole("alert");
  await expect(alert).toContainText("save grouping");
  await button(page, "Retry").click();
  await expect(alert).toHaveCount(0);
  await page.reload();
  await button(page, "Activities").click();
  await expect(group(page)).toHaveText("Group: Region");
  expect(await read(page)).toEqual(original);
});

async function filter(page: Page, facet: string, ...names: string[]) {
  const menu = page.getByRole("group", { name: "Filter", exact: true });
  await page.locator(".activity-toolbar .view-menu-button", { hasText: "Filter" }).click();
  await menu.getByRole("tab", { name: RegExp("^" + facet) }).click();
  for (const name of names) await menu.getByRole("checkbox", { name, exact: true }).check();
  await page.keyboard.press("Escape");
}

test("filters open over the list, name what is chosen and clear without losing grouping", async ({
  page,
}) => {
  await start(page);
  await choose(page, "Group", "Category");
  const head = page.locator(".activity-head");
  const place = await head.boundingBox();
  await button(page, "Filter").click();
  expect(await head.boundingBox()).toEqual(place);
  await page.keyboard.press("Escape");
  await filter(page, "Status", "Planned");
  await filter(page, "Category", "Food & drink");
  await expect(headings(page)).toHaveCount(1);
  await expect(headings(page)).toContainText("Food & drink");
  expect(await head.boundingBox()).toEqual(place);
  await button(page, "Filter · 2").click();
  const row = page.getByRole("tab", { name: /^Category/ });
  await expect(row).toHaveText("Category1");
  await row.click();
  await expect(page.getByRole("checkbox", { name: "Food & drink", exact: true })).toBeChecked();
  await page.getByRole("checkbox", { name: "Activity", exact: true }).check();
  await expect(row).toHaveText("Category2");
  await button(page, "Clear all").click();
  await page.keyboard.press("Escape");
  await expect(headings(page)).toHaveCount(2);
  await expect(group(page)).toHaveText("Group: Category");
});

test("a recent exception stays editable without joining a filtered bulk selection", async ({ page }) => {
  await start(page);
  await choose(page, "Group", "Category");
  await filter(page, "Status", "Booked");
  const matches = await page.locator(".activity-row").count();
  expect(matches).toBeGreaterThan(0);
  await button(page, "New activity").click();
  await page.locator(".quick-activity input").fill("Pottery studio visit");
  await page.locator(".quick-activity input").press("Enter");
  await button(page, "Close panel").click();
  const recent = page.locator(".activity-row").filter({ hasText: "Outside current filters" });
  await expect(recent.locator(".activity-col-category")).toHaveText("—");
  await button(page, "Columns").click();
  await expect(page.getByRole("checkbox", { name: "Subcategory", exact: true })).toBeVisible();
  await button(page, "Columns").click();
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
  await choose(page, "Group", "Region");
  await group(page).press("Enter");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("radio", { name: "Region", exact: true })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(button(page, "Expand all")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(group(page)).toBeFocused();
  const scroll = page.locator(".activity-scroll");
  await scroll.evaluate((el) => (el.scrollTop = 360));
  await page.getByLabel("Search activities", { exact: true }).fill("a");
  await expect.poll(() => scroll.evaluate((el) => el.scrollTop)).toBe(0);
  const repeat = button(page, "Add another visit to Bamboo grove walk");
  await repeat.focus();
  await expect(page.locator(".hint")).toHaveText("Add another visit");
  await repeat.press("Enter");
  await expect(button(page, "Add visit")).toBeVisible();
  await expect(page.getByLabel("Visit notes")).toHaveValue("");
});
