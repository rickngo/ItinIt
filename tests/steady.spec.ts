import { expect, type Locator, type Page } from "@playwright/test";
import { newRow } from "../lib/model";
import { addTravelers } from "../lib/planning";
import { sampleTrip } from "../lib/sampleTrip";
import { choose, chooseLook, me, newActivity, open, test, viewAs } from "./app";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

/** Where every visible control, day and card is, leaving out whatever just opened on top. */
const places = (page: Page) =>
  page.evaluate(() =>
    Object.fromEntries(
      Array.from(
        document.querySelectorAll(
          ".topbar button, .tabs button, .board-heading :is(button, select), #planning-sidebar, .ag-scroll, [data-ag-header], .ag-event, .ag-chip, .activity-row, .collection-view :is(h2, .primary)",
        ),
      )
        .filter((el) => !el.closest(".selection-bar, .quick-activity") && el.getBoundingClientRect().width)
        .map((el, i) => {
          const { x, y } = el.getBoundingClientRect();
          return [
            i + " " + (el.getAttribute("aria-label") ?? el.textContent),
            [Math.round(x), Math.round(y)],
          ];
        }),
    ),
  );

for (const [width, theme] of [
  [1440, "Daybreak"],
  // The widest window with tabs along the top instead of the rail.
  [1162, "Rosewood"],
] as const)
  test(`nothing moves when the panel, selection and filters open at ${width} in ${theme}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    const people = [me, "Jo"].map((id) => ({ ...newRow(sampleTrip, id), name: id === me ? "Alex" : id }));
    await open(page, addTravelers(sampleTrip, people));
    await chooseLook(page, { theme });
    await page.evaluate(() => document.fonts.ready);

    const agenda = await places(page);
    await page.locator(".ag-event-title").filter({ hasText: "Morning coffee" }).click();
    await expect(button(page, "Close panel")).toBeVisible();
    expect(await places(page)).toEqual(agenda);
    await button(page, "Close panel").click();
    expect(await places(page)).toEqual(agenda);

    await button(page, "Select").click();
    await page.locator(".ag-event-title").filter({ hasText: "Morning coffee" }).click();
    await expect(page.getByText("1 selected")).toBeVisible();
    const selecting = Object.values(await places(page));
    await page
      .getByRole("group", { name: "Selection actions" })
      .getByRole("button", { name: "Clear" })
      .click();
    expect(Object.values(await places(page))).toEqual(selecting);
    await button(page, "Select").click();
    expect(await places(page)).toEqual(agenda);

    const toolbar = () =>
      page
        .locator(".view-tools:visible")
        .evaluate((el) =>
          Array.from(el.querySelectorAll("button, select"), (b) => Math.round(b.getBoundingClientRect().x)),
        );
    const tools = await toolbar();
    await button(page, "Collapse sidebar").click();
    await expect(button(page, "Show sidebar")).toBeVisible();
    expect(await toolbar()).toEqual(tools);

    await viewAs(page, "Jo");
    expect(await toolbar()).toEqual(tools);
    const manage = await button(page, "Manage travelers").boundingBox();
    for (const tab of ["Stays", "Transport", "Activities"]) {
      await button(page, tab).click();
      expect(await button(page, "Manage travelers").boundingBox()).toEqual(manage);
    }
    const list = await places(page);
    for (const name of ["Filter", "Columns", "New activity"]) {
      await button(page, name).click();
      expect(await places(page)).toEqual(list);
      await page.keyboard.press("Escape");
    }
  });

test("search, filters, groups and order move no control, and results start at the top", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await open(page);
  const controls = page
    .locator(".search-input, .view-menu-button, .tool, .toggle, .list-count")
    .filter({ visible: true });
  const boxes = () => controls.evaluateAll((all) => all.map((el) => el.getBoundingClientRect().toJSON()));
  const filter = page.getByRole("button", { name: /^Filter/ }).filter({ visible: true });
  const menu = page.locator(".view-menu:popover-open");
  for (const [tab, group, order] of [
    ["Activities", "Subregion", "Usual duration"],
    ["Stays", "None", "Subregion"],
  ] as const) {
    await button(page, tab).click();
    const before = await boxes();
    if (tab === "Activities") await choose(page, "Group", group);
    await choose(page, "Sort", order);
    await choose(page, "Sort", "Descending");
    await expect(button(page, "Sort: " + order)).toBeVisible();
    expect(await boxes()).toEqual(before);
    // The whole choice fits.
    for (const text of await page.locator(".view-menu-text").filter({ visible: true }).all())
      expect(await text.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    await filter.click();
    await menu.getByRole("tab").first().click();
    await menu.getByRole("checkbox").first().check();
    await page.keyboard.press("Escape");
    await expect(filter).toHaveAccessibleName("Filter · 1");
    expect(await boxes()).toEqual(before);
    const [outer, count] = [
      (await filter.boundingBox())!,
      (await filter.locator(".view-menu-count").boundingBox())!,
    ];
    expect(count.y).toBeGreaterThanOrEqual(outer.y);
    expect(count.x + count.width).toBeLessThanOrEqual(outer.x + outer.width);
    await page.locator(".full .search-input input").fill("no such place");
    await expect(page.locator(".list-count")).toHaveText(/^0 of \d+$/);
    expect(await boxes()).toEqual(before);
    await page.locator(".full .search-input input").clear();
    await filter.click();
    await menu.getByRole("button", { name: "Clear all" }).click();
    await page.keyboard.press("Escape");
  }

  await button(page, "Activities").click();
  const scroll = page.locator(".activity-scroll");
  await scroll.evaluate((el) => (el.scrollTop = 360));
  await page.getByLabel("Search activities", { exact: true }).fill("a");
  await expect.poll(() => scroll.evaluate((el) => el.scrollTop)).toBe(0);
  // Under Select, each name keeps its place beside a checkbox.
  for (const view of ["List view", "Card view"]) {
    await button(page, view).click();
    const rows = () =>
      page
        .locator(".activity-row .activity-title strong")
        .evaluateAll((all) => all.map((el) => el.getBoundingClientRect().toJSON()));
    const before = await rows();
    await button(page, "Select").click();
    await expect(page.locator(".group-check").first()).toBeVisible();
    expect(await rows()).toEqual(before);
    await button(page, "Select").click();
  }
});

test("the filter window keeps its size and place in every field, by mouse and keyboard", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await open(page);
  for (const [tab, label] of [
    ["Itinerary", "Filter"],
    ["Activities", "Filter"],
    ["Stays", "Filter"],
  ] as const) {
    await button(page, tab).click();
    await button(page, label).click();
    const menu = page.locator(".view-menu:popover-open");
    await expect(menu).toBeInViewport({ ratio: 1 });
    const places = () =>
      menu.evaluate((el) =>
        [el, ...el.querySelectorAll("[role=tab], .filter-footer")].map((e) =>
          e.getBoundingClientRect().toJSON(),
        ),
      );
    const before = await places();
    const fields = menu.getByRole("tab");
    for (const field of await fields.all()) {
      await field.click();
      await expect(field).toHaveAttribute("aria-selected", "true");
      const choice = menu.getByRole("checkbox").first();
      if (await choice.count()) await choice.check();
      expect(await places()).toEqual(before);
    }
    await fields.last().press("ArrowDown");
    await expect(fields.first()).toBeFocused();
    await expect(fields.first()).toHaveAttribute("aria-selected", "true");
    await menu.getByRole("button", { name: "Clear all" }).click();
    expect(await places()).toEqual(before);
    await page.keyboard.press("Escape");
  }
});

test("unsaved work, a message or closing a panel never moves the calendar", async ({ page }) => {
  await open(page);
  await expect(page.locator(".save-state")).toHaveText("Saved");
  const panel = page.locator(".activity-panel:visible");
  const top = async () => (await page.locator(".ag-scroll").boundingBox())!.y;
  const undo = async () => (await button(page, "Undo").boundingBox())!.x;
  const before = [await top(), await undo()];
  const stay = page.locator(".ag-stay-group button").first();
  await stay.click();
  await expect(panel).toBeVisible();
  await button(page, "Close panel").click();
  await expect(panel).toHaveCount(0);
  await expect(button(page, "Resume")).toHaveCount(0);
  await newActivity(page, "2027-04-05");
  await panel.getByLabel("Name").fill("Lantern shop");
  await stay.click();
  await expect(panel.locator(".paused-drafts")).toContainText("Lantern shop");
  await button(page, "Close panel").click();
  await expect(button(page, "Resume")).toBeVisible();
  expect([await top(), await undo()]).toEqual(before);
});

test("the calendar and heart of every Library row are a pair in the middle of it, and stay there", async ({
  page,
}) => {
  await open(page);
  const rows = page.locator("aside .interest-row");
  const middle = async (part: Locator) => {
    const box = (await part.boundingBox())!;
    return [box.x + box.width / 2, box.y + box.height / 2];
  };
  const museum = rows.filter({ hasText: "Kyoto Railway Museum" });
  const heart = museum.locator(".interest-button");
  await expect(rows.locator(".interest-button")).toHaveCount(0);
  await museum.locator(".idea-card").click();
  await page.locator(".activity-panel").getByRole("button", { name: "Interested" }).click();
  await expect(heart).toHaveAttribute("aria-pressed", "true");

  // The heart sits right above the calendar, and together they are in the middle of the row.
  const columns: number[] = [];
  for (const row of await rows.filter({ visible: true }).all()) {
    const [, center] = await middle(row);
    const parts = [];
    for (const part of await row.locator(".interest-button svg:first-child, .library-schedule svg").all())
      parts.push(await middle(part));
    for (const [x] of parts) columns.push(x!);
    if (parts.length > 1) expect(parts[1]![1]! - parts[0]![1]!).toBeCloseTo(26, 0);
    const pair = parts.reduce((sum, [, y]) => sum + y!, 0) / parts.length;
    expect(Math.abs(pair - center!)).toBeLessThanOrEqual(1);
  }
  expect(columns.length).toBeGreaterThan(await rows.filter({ visible: true }).count());
  expect(Math.max(...columns) - Math.min(...columns)).toBeLessThan(0.1);

  // Taking the heart away leaves everything in place until the pointer has gone.
  const calendar = museum.locator(".library-schedule svg");
  const before = [await museum.boundingBox(), await middle(calendar)];
  await heart.click();
  await expect(heart).toHaveAttribute("aria-pressed", "false");
  expect([await museum.boundingBox(), await middle(calendar)]).toEqual(before);
  await page.mouse.move(700, 5);
  await expect(heart).toHaveCount(0);
});
