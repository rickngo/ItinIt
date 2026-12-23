import { expect, type Locator, type Page } from "@playwright/test";
import { chooseLook, failNextSave, menuButton, open, read, test, clickDay } from "./app";
import { addDays } from "../lib/model";
import { sampleTrip } from "../lib/sampleTrip";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

test.use({ reducedMotion: "reduce" });

test("shares each collection's search and filters without losing the working day or scroll", async ({
  page,
}) => {
  await open(page);
  const sidebar = page.getByRole("complementary", { name: "Planning sidebar" });
  const grid = page.getByLabel("Scroll through trip days and hours");
  const day = page.locator('[data-ag-header="2027-04-06"]');
  await expect(button(page, "Next day")).toBeEnabled();
  await button(page, "Next day").press("Enter");
  await expect(page.locator('[data-ag-header="2027-04-06"]')).toHaveAttribute("data-working", "true");
  await grid.evaluate((el) => el.scrollTo({ top: 200, behavior: "instant" }));
  const top = await grid.evaluate((el) => el.scrollTop);
  expect(top).toBe(200);
  const x = (await day.boundingBox())!.x;
  for (const [section, tab, query] of [
    ["Activities", "Activities", "Kamo"],
    ["Stays", "Stays", "Hana"],
    ["Transport", "Transport", "Train"],
  ]) {
    await page.getByLabel("Library type").selectOption({ label: section });
    await expect(button(page, "Itinerary")).toHaveAttribute("aria-current", "page");
    await sidebar.getByRole("textbox").fill(query);
    await button(page, tab).press("Enter");
    await expect(button(page, tab)).toBeFocused();
    await expect(button(page, tab)).toHaveAttribute("aria-current", "page");
    await expect(page.locator(".ideas.full").getByRole("textbox")).toHaveValue(query);
    if (section === "Activities") {
      await button(page, "Filter").click();
      const menu = page.locator(".view-menu:popover-open");
      await menu.getByRole("tab", { name: "Region" }).click();
      await menu.getByLabel("Downtown Kyoto", { exact: true }).check();
      await menu.getByRole("tab", { name: "Subcategory" }).click();
      await menu.getByRole("checkbox", { name: "Outdoors", exact: true }).check();
      await page.keyboard.press("Escape");
    }
    await button(page, "Itinerary").press("Enter");
    await expect(sidebar.getByRole("textbox")).toHaveValue(query);
    await expect(page.getByLabel("Library type").locator("option:checked")).toHaveText(section);
    await expect(page.locator('[data-ag-header="2027-04-06"]')).toHaveAttribute("data-working", "true");
    expect((await day.boundingBox())!.x).toBeCloseTo(x, 0);
    expect(await grid.evaluate((el) => el.scrollTop)).toBe(top);
  }
  await page.getByLabel("Library type").selectOption("activity");
  await expect(button(page, "Filter · 2")).toBeVisible();
  await expect(sidebar.getByText("Evening on the Kamo River")).toBeVisible();
});

test("offers General by keyboard and creates a new routine on every drop", async ({ page }) => {
  await open(page);
  const general = page.locator("#planning-sidebar summary").filter({ hasText: /^Reusable/ });
  await general.press("Enter");
  const routines = page.getByRole("group", { name: "Reusable activities" });
  await expect(routines.getByRole("button")).toHaveText([
    /Break\s*30 min/,
    /Freshen Up\s*30 min/,
    /Check In\s*15 min/,
    /Check Out\s*15 min/,
    /Manage/,
  ]);
  await general.press("Enter");
  await expect(routines).toBeHidden();
  await general.press("Enter");
  await routines.getByRole("button", { name: /Check In/ }).press("Enter");
  await expect(page.getByLabel("End time")).toHaveValue("09:15");
  await button(page, "Cancel").click();
  for (const date of ["2027-04-05", "2027-04-06"]) {
    const column = page.locator('[data-ag-day="' + date + '"]');
    await routines.getByRole("button", { name: /Break/ }).dragTo(column, {
      sourcePosition: { x: 8, y: 8 },
      targetPosition: { x: 40, y: 9 },
    });
    await expect(column.getByRole("button", { name: /^Break,.*7:00–7:30 AM/ })).toBeVisible();
  }
  await page.reload();
  await expect(page.getByRole("button", { name: /^Break,.*7:00–7:30 AM/ })).toHaveCount(2);
});

test("restores device preferences and offers the sidebar on a narrow screen", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await open(page);
  await button(page, "Next day").click();
  await expect(page.locator('[data-ag-header="2027-04-06"]')).toHaveAttribute("data-working", "true");
  await page.getByLabel("Library type").selectOption("hotel");
  await button(page, "Collapse sidebar").click();
  await chooseLook(page, { mode: "Dark" });
  await page.reload();
  await button(page, "Profile").click();
  await expect(button(page, "Dark")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.keyboard.press("Escape");
  await expect(button(page, "Show sidebar")).toHaveAttribute("aria-expanded", "false");
  await expect(page.locator('[data-ag-header="2027-04-06"]')).toHaveAttribute("data-working", "true");
  await button(page, "Show sidebar").click();
  await expect(page.getByLabel("Library type")).toHaveValue("hotel");
  await page.setViewportSize({ width: 390, height: 844 });
  await button(page, "Show sidebar").click();
  await button(page, "Stays in sidebar").press("Escape");
  await expect(button(page, "Show sidebar")).toBeFocused();
  await expect(page.locator('[data-ag-header="2027-04-06"]')).toBeInViewport({ ratio: 0.95 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});

test("a failed save keeps the draft and never reports it saved", async ({ page }) => {
  await open(page);
  await button(page, "New activity").click();
  const name = page.getByLabel("Activity name", { exact: true });
  await name.fill("Kyoto gardens");
  await failNextSave(page, "The server is full");
  await button(page, "Add").click();
  await expect(page.getByText("The server is full")).toBeVisible();
  await expect(page.locator(".save-state")).toHaveText("Not saved");
  await expect(name).toHaveValue("Kyoto gardens");
  await button(page, "Retry").click();
  await expect(page.locator(".save-state")).toHaveText("Saved");
  await expect(page.getByText("Kyoto gardens", { exact: true })).toHaveCount(1);
});

test("keeps a failed interest update visible across tabs and reloads it without writing", async ({
  page,
}) => {
  await open(page);
  const heart = button(page, "Interested in Kyoto Railway Museum");
  await expect(heart).toBeEnabled();
  await page.route(
    "**/rpc/itinit_set_activity_interest",
    (route) => route.fulfill({ status: 500, json: { message: "The server is full" } }),
    { times: 1 },
  );
  const alert = page.getByRole("main").getByRole("alert");
  await heart.click();
  await expect(alert).toContainText("Something went wrong. Please try again.");
  await button(page, "Transport").click();
  await expect(page.locator(".save-state")).toHaveText("Check activity interest");
  await button(page, "Reload interest").click();
  await expect(alert).toHaveCount(0);
  await button(page, "Itinerary").click();
  await expect(heart).toHaveAttribute("aria-pressed", "false");
  await heart.click();
  await expect(heart).toHaveAttribute("aria-pressed", "true");
});

test("puts the same plus right after the title on the three desktop tabs", async ({ page }) => {
  await open(page);
  await expect(button(page, "Edit trip")).toBeEnabled();
  const view = page.locator(".collection-view");
  for (const [width, theme] of [
    [1280, "Daybreak"],
    [800, "Rosewood"],
  ] as const) {
    await page.setViewportSize({ width, height: 800 });
    await chooseLook(page, { theme });
    const positions = [];
    for (const [tab, name] of [
      ["Activities", "New activity"],
      ["Stays", "Add stay"],
      ["Transport", "Add transport"],
    ]) {
      await button(page, tab).click();
      const action = view.getByRole("button", { name, exact: true });
      await expect(action).toBeInViewport();
      await page.evaluate(() => document.fonts.ready);
      const box = (await action.boundingBox())!;
      const title = (await view.locator(".collection-title").first().boundingBox())!;
      positions.push({
        after: box.x - title.x - title.width,
        y: box.y,
        width: box.width,
        height: box.height,
      });
      if (tab === "Activities") {
        const search = await view.locator(".search-input").boundingBox();
        await action.press("Enter");
        const input = view.getByLabel("Activity name", { exact: true });
        await expect(input).toBeFocused();
        expect(await view.locator(".quick-activity .search-input").boundingBox()).toEqual(search);
        await input.press("Escape");
        await expect(action).toBeFocused();
      }
      if (tab === "Stays") {
        const hotel = view.getByRole("button", { name: "New hotel" });
        const sort = menuButton(page, "Sort");
        const saved = (await hotel.boundingBox())!;
        expect(saved.x).toBeLessThan(width / 2);
        expect(saved.x + saved.width).toBeLessThan((await sort.boundingBox())!.x);
      }
    }
    for (const box of positions.slice(1)) {
      expect(Math.abs(box.after - positions[0].after)).toBeLessThan(1);
      expect(Math.abs(box.y - positions[0].y)).toBeLessThan(1);
      expect(box.width).toBe(positions[0].width);
      expect(box.height).toBe(positions[0].height);
    }
  }
});

test("follows the sidebar heading, search and view options in visual and keyboard order", async ({
  page,
}) => {
  await open(page);
  const sidebar = page.getByRole("complementary", { name: "Planning sidebar" });
  for (const [section, name] of [
    ["Activities", "New activity"],
    ["Stays", "Add stay"],
    ["Transport", "Add transport"],
  ]) {
    await page.getByLabel("Library type").selectOption({ label: section });
    const action = sidebar.getByRole("button", { name, exact: true });
    await expect(action).toBeEnabled();
    const box = (await action.boundingBox())!;
    const search = (await sidebar.locator(".search-input").boundingBox())!;
    expect(box.x).toBeGreaterThan(search.x);
    expect(box.y + box.height).toBeLessThan(search.y);
    await action.focus();
    if (section === "Activities") {
      await action.press("Enter");
      await sidebar.getByLabel("Activity name", { exact: true }).press("Escape");
      await expect(action).toBeFocused();
    }
    await page.keyboard.press("Tab");
    await expect(sidebar.getByRole("textbox")).toBeFocused();
    const options = button(page, "Filter");
    if (section === "Transport") {
      await expect(options).toHaveCount(0);
      continue;
    }
    await page.keyboard.press("Tab");
    await expect(options).toBeFocused();
    await options.press("Enter");
    const menu = page.getByRole("group", { name: "Filter" });
    await expect(menu).toBeInViewport({ ratio: 1 });
    await expect(menu.getByRole("button", { name: "Card view" })).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();
    await expect(options).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(button(page, "Sort")).toBeFocused();
    await page.keyboard.press("Enter");
    const order = page.getByRole("group", { name: "Sort", exact: true });
    await expect(order).toBeInViewport({ ratio: 1 });
    await order.getByRole("radio", { name: "Descending" }).check();
    await expect(button(page, "Sort: Name")).toBeVisible();
    await order.getByRole("radio", { name: "Ascending" }).check();
    await page.keyboard.press("Escape");
    await expect(button(page, "Sort")).toBeFocused();
  }
});

test("keeps readable days and stable navigation with the sidebar open and closed", async ({ page }) => {
  await open(page);
  const nav = page.getByRole("navigation", { name: "Trip sections" });
  const grid = page.locator(".ag-scroll");
  const count = () =>
    grid.evaluate((el) => {
      const { right } = el.getBoundingClientRect();
      return Array.from(el.querySelectorAll("[data-ag-header]")).filter(
        (header) => header.getBoundingClientRect().right <= right + 0.5,
      ).length;
    });
  for (const [width, layout, open, closed] of [
    [2560, "rail", 6, 6],
    [1440, "rail", 5, 6],
    [1280, "rail", 5, 6],
    [1100, "tabs", 4, 5],
    [800, "tabs", 2, 4],
    [640, "tabs", 2, 3],
  ] as const) {
    await page.setViewportSize({ width, height: 640 });
    await expect(page.locator(".planner")).toHaveAttribute("data-navigation", layout);
    await expect.poll(count).toBe(open);
    await expect(page.locator("[data-ag-header]").first().locator("button.ag-place")).toBeVisible();
    const position = await nav.boundingBox();
    await button(page, "Collapse sidebar").click();
    await expect.poll(count).toBe(closed);
    expect(await nav.boundingBox()).toEqual(position);
    await button(page, "Show sidebar").click();
    await expect.poll(count).toBe(open);
  }
});

test("labels rail actions on focus and keeps the header accessible with long trip names", async ({
  page,
}) => {
  await open(page);
  const name = "Singapore, Japan and a long weekend in Hong Kong with the whole family";
  await button(page, "Edit trip").click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Trip name").fill(name);
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("heading", { name })).toBeVisible();
  await page.getByRole("link", { name: "ItinIt home" }).focus();
  for (const label of ["Itinerary", "Activities", "Stays", "Transport"]) {
    await page.keyboard.press("Tab");
    const action = button(page, label);
    await expect(action).toBeFocused();
    await expect(action.locator("span")).toBeInViewport();
  }
  for (const width of [1440, 1280, 1024, 800, 390]) {
    await page.setViewportSize({ width, height: 640 });
    const switcher = width <= 600 ? "My trips" : name + " · My trips";
    for (const label of [switcher, "Edit trip", "Share trip", "Legend", "Profile"]) {
      await expect(button(page, label)).toBeInViewport({ ratio: 0.99 });
    }
    await expect(page.locator(".save-state")).toHaveText("Saved");
    expect(await page.locator(".planner").evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
  }
  await button(page, "My trips").click();
  await expect(dialog.getByRole("button", { name: /Singapore.*Kyoto, Japan/ })).toBeVisible();
});

test("opens a saved website from the activity and its visits", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: /^Morning coffee,/ }).press("Enter");
  const link = page.getByRole("link", { name: "Open website" });
  await expect(link).toHaveCount(0);
  await button(page, "Activity details").click();
  const website = page.getByLabel("Website", { exact: true });
  await website.fill("javascript:alert(1)");
  await expect(link).toHaveCount(0);
  await website.fill("https://example.com/coffee");
  await expect(link).toHaveAttribute("href", "https://example.com/coffee");
  await expect(link).toHaveAttribute("target", "_blank");
  await website.blur();
  await expect.poll(async () => JSON.stringify(await read(page)).includes("example.com/coffee")).toBe(true);
  await page.getByRole("button", { name: /^Morning coffee,/ }).press("Enter");
  await expect(page.getByRole("heading", { name: "Edit visit" })).toBeVisible();
  await expect(link).toHaveAttribute("href", "https://example.com/coffee");
});

test("Auto changes the number of days and keeps their width nearly the same", async ({ page }) => {
  const trip = structuredClone(sampleTrip);
  trip.endDate = addDays(trip.startDate, 20);
  await open(page, trip);
  const first = page.locator("[data-ag-header]").first();
  const shown = page.locator(".ag-scroll");
  for (const [width, days] of [
    [720, 2],
    [960, 3],
    [1440, 5],
    [1920, 8],
    [2560, 12],
  ] as const) {
    await page.setViewportSize({ width, height: 800 });
    await expect
      .poll(() => shown.evaluate((el) => el.style.getPropertyValue("--auto-days")))
      .toBe(String(days));
    const day = (await first.boundingBox())!.width;
    expect(day).toBeGreaterThan(179);
    expect(day).toBeLessThan(250);
  }
});

test("reopening the sidebar returns to the same first day", async ({ page }) => {
  await open(page);
  const start = page.locator('[data-ag-header="2027-04-06"]');
  await button(page, "Next day").click();
  await expect(start).toHaveAttribute("data-working", "true");
  const place = await start.boundingBox();
  // Without the sidebar the whole trip fits, so the calendar can't scroll.
  await button(page, "Collapse sidebar").click();
  await expect(button(page, "Next day")).toBeDisabled();
  await button(page, "Show sidebar").click();
  await expect.poll(() => start.boundingBox()).toEqual(place);
});

test("half a laptop screen keeps the calendar in place behind a panel and fits every control", async ({
  page,
}) => {
  await page.setViewportSize({ width: 720, height: 800 });
  await open(page);
  const card = page.getByRole("button", { name: /^Morning coffee,/ });
  const calendar = page.locator(".ag-scroll");
  const place = await calendar.boundingBox();
  await card.click();
  const panel = page.locator(".activity-panel:visible");
  await expect(panel).toBeVisible();
  expect(await calendar.boundingBox()).toEqual(place);
  expect((await panel.boundingBox())!.width).toBe(336);
  await button(page, "Close panel").click();
  for (const width of [640, 720, 768]) {
    await page.setViewportSize({ width, height: 800 });
    const before = await button(page, "Select").boundingBox();
    await button(page, "Select").click();
    const bar = (await page.locator(".selection-bar").boundingBox())!;
    const left = (await button(page, "Plan separately").boundingBox())!;
    expect(bar.x).toBeGreaterThanOrEqual(left.x + left.width);
    expect(bar.x + bar.width).toBeLessThanOrEqual(width);
    await expect(button(page, "Focus mode")).toBeHidden();
    expect(await button(page, "Select").boundingBox()).toEqual(before);
    await button(page, "Select").click();
    await expect(button(page, "Focus mode")).toBeVisible();
  }
  await button(page, "Stays").click();
  await page.setViewportSize({ width: 720, height: 800 });
  const night = page.locator(".night-cells > div").first();
  await expect.poll(async () => (await night.boundingBox())!.width).toBeGreaterThan(100);
  await button(page, "Activities").click();
  await page.setViewportSize({ width: 640, height: 800 });
  await button(page, "Filter").click();
  await expect(page.locator(".filter-window:popover-open")).toBeInViewport({ ratio: 1 });
});

test("keeps area names visible in narrow day columns", async ({ page }) => {
  await open(page);
  await button(page, "View settings").click();
  await page.getByLabel("Visible days").selectOption("7");
  await page.keyboard.press("Escape");
  for (const width of [1280, 1024]) {
    await page.setViewportSize({ width, height: 800 });
    const header = page.locator('[data-ag-header="2027-04-05"]');
    await expect(header.locator("button.ag-place")).toBeVisible();
    const name = (await header.locator(".ag-place > span").boundingBox())!;
    const add = (await header.locator(".ag-add").boundingBox())!;
    expect(name.width).toBeGreaterThan(50);
    expect(add.y + add.height).toBeLessThanOrEqual(name.y + 1);
  }
});

const dayLabel = (page: Page, day: string) => page.locator(`[data-ag-header="${day}"] button.ag-place`);
const dayWindow = (page: Page) => page.locator(".day-places:popover-open");
const dayAgenda = (page: Page) => page.locator('.day-places[data-view="agenda"]:popover-open');

/** How far the window's first name and arrow are from the label's own. */
async function drift(page: Page, day: string) {
  const at = async (target: Locator) => {
    const box = (await target.boundingBox())!;
    return [box.x, box.y + box.height / 2];
  };
  const [label, open] = [dayLabel(page, day), dayWindow(page)];
  const name = label.locator("span").first();
  const pairs = [[await at(name), await at(open.locator("li > span").first())]];
  // A name cut short on the label shows in full in the window, which moves its arrow along.
  if (await name.evaluate((el) => el.scrollWidth <= el.clientWidth))
    pairs.push([await at(label.locator("svg")), await at(open.locator(".day-areas svg"))]);
  return Math.max(...pairs.flatMap(([from, to]) => from!.map((n, i) => Math.abs(n - to![i]!))));
}

test("one window shows a day's areas on hover and grows into its agenda", async ({ page }) => {
  const day = "2027-04-05";
  await open(page);
  const list = dayWindow(page);
  await dayLabel(page, day).hover();
  await expect(list.locator("li > span")).toHaveText(["Higashiyama", "Downtown Kyoto", "Gion"]);
  expect(await drift(page, day)).toBeLessThan(1);
  await list.locator("li").last().click();
  await expect(dayAgenda(page)).toHaveCount(1);
  await expect(list).toHaveCount(1);
  await expect(list.getByRole("button", { name: /Kiyomizu-dera/ })).toBeVisible();
  await expect.poll(async () => (await list.boundingBox())!.width).toBe(340);
  expect(await drift(page, day)).toBeLessThan(1);
  // Another day's areas wait until this agenda closes.
  await dayLabel(page, "2027-04-08").hover();
  await expect(list).toHaveCount(1);
  await expect(dayAgenda(page)).toHaveCount(1);
  // A second click on the names goes back to them.
  await list.locator("li > span").first().click();
  await expect(dayAgenda(page)).toHaveCount(0);
  await expect(list).toHaveCount(1);
  await page.mouse.move(700, 600);
  await expect(list).toHaveCount(0);
  await clickDay(page, day);
  await expect(dayAgenda(page)).toHaveCount(1);
  await page.mouse.click(700, 90);
  await expect(list).toHaveCount(0);
  await clickDay(page, day);
  await list.getByRole("button", { name: /Kiyomizu-dera/ }).click();
  await expect(list).toHaveCount(0);
  await expect(page.locator(".activity-panel:not([hidden])")).toContainText("Kiyomizu-dera");
});

test("the day window works from the keyboard", async ({ page }) => {
  await open(page);
  const label = dayLabel(page, "2027-04-05");
  const list = dayWindow(page);
  await label.focus();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  await expect(list).toBeVisible();
  await expect(label).toHaveAttribute("aria-expanded", "false");
  await page.keyboard.press("Escape");
  await expect(list).toHaveCount(0);
  await expect(label).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(label).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("Tab");
  await expect(list.getByRole("button").first()).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(list).toHaveCount(0);
  await expect(label).toBeFocused();
  // Leaving the window closes it.
  await page.keyboard.press("Enter");
  await expect(dayAgenda(page)).toHaveCount(1);
  await page.keyboard.press("Shift+Tab");
  await expect(list).toHaveCount(0);
});

test("a day with one short area name opens straight into its agenda", async ({ page }) => {
  const day = "2027-04-06";
  await open(page);
  await dayLabel(page, day).hover();
  await page.waitForTimeout(200);
  await expect(dayWindow(page)).toHaveCount(0);
  await clickDay(page, day);
  await expect(dayAgenda(page)).toHaveCount(1);
  expect(await drift(page, day)).toBeLessThan(1);
});

test("the day window follows its day and stays inside the screen", async ({ page }) => {
  await open(page);
  const list = dayWindow(page);
  const label = dayLabel(page, "2027-04-06");
  await clickDay(page, "2027-04-06");
  const before = (await label.boundingBox())!.x;
  await page.locator(".ag-scroll").evaluate((box) => (box.scrollLeft += 120));
  await expect.poll(async () => (await label.boundingBox())!.x).toBeLessThan(before - 50);
  await expect.poll(() => drift(page, "2027-04-06")).toBeLessThan(1);
  await page.keyboard.press("Escape");
  // The last day at the right edge, on a screen too short for the whole list.
  await page.setViewportSize({ width: 1200, height: 340 });
  await page.locator(".ag-scroll").evaluate((box) => (box.scrollLeft = box.scrollWidth));
  for (const day of ["2027-04-10", "2027-04-09", "2027-04-08"]) {
    await clickDay(page, day);
    await expect.poll(async () => (await list.boundingBox())!.width).toBe(340);
    expect(await drift(page, day)).toBeLessThan(1);
    const box = (await list.boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(1200);
    expect(box.y + box.height).toBeLessThanOrEqual(340);
    const last = list.getByRole("button").last();
    await last.scrollIntoViewIfNeeded();
    await expect(last).toBeInViewport({ ratio: 1 });
    await page.keyboard.press("Escape");
  }
});

test("a day only lists its areas while its plans can't be opened", async ({ page }) => {
  await open(page);
  await button(page, "Select").click();
  const label = page.locator('[data-ag-header="2027-04-05"] .ag-place');
  await label.hover();
  const list = dayWindow(page);
  await expect(list.locator("li")).toHaveCount(3);
  await expect(list.locator("svg")).toHaveCount(0);
  await list.locator("li").last().click();
  await expect(dayAgenda(page)).toHaveCount(0);
  await page.mouse.move(700, 600);
  await expect(list).toHaveCount(0);
});

test("gives every side panel the same width", async ({ page }) => {
  await open(page);
  const panel = page.locator(".activity-panel:not([hidden])");
  const width = async () => (await panel.boundingBox())!.width;
  await page.getByRole("button", { name: /^Morning coffee,/ }).press("Enter");
  await expect(panel.getByRole("heading", { name: "Edit visit" })).toBeVisible();
  const visit = await width();
  await panel.getByLabel("Use dates and times from booking").check();
  expect(await width()).toBe(visit);
  await panel.getByLabel("Use dates and times from booking").uncheck();
  await button(page, "Activity details").click();
  await expect(panel.getByRole("heading", { name: "Activity details" })).toBeVisible();
  expect(await width()).toBe(visit);
  await page.locator('[data-ag-overnight="2027-04-06"] .ag-chip-title').click();
  await expect(panel.getByRole("heading", { name: "Edit stay" })).toBeVisible();
  expect(await width()).toBe(visit);
  await page
    .getByRole("button", { name: /^Train to Arashiyama/ })
    .first()
    .press("Enter");
  await expect(panel.getByRole("heading", { name: "Edit transport" })).toBeVisible();
  expect(await width()).toBe(visit);
});
