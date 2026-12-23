import { expect, type Locator, type Page } from "@playwright/test";
import { chooseLook, choose, open, test, me, viewAs, viewer } from "./app";
import { newRow } from "../lib/model";
import { addTravelers } from "../lib/planning";
import { sampleTrip } from "../lib/sampleTrip";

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
  [1280, "Explorer"],
  // The widest window with tabs along the top instead of the rail.
  [1162, "Daybreak"],
  [1024, "Rosewood"],
] as const)
  test(`nothing moves when the panel, selection and filters open at ${width} in ${theme}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await open(page);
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

    await button(page, "Activities").click();
    const list = await places(page);
    for (const name of ["Filter", "Columns", "New activity"]) {
      await button(page, name).click();
      expect(await places(page)).toEqual(list);
      await page.keyboard.press("Escape");
    }
  });

test("a visit under the panel comes into view, then the calendar returns", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page);
  const grid = page.locator(".ag-scroll");
  const left = () => grid.evaluate((el) => el.scrollLeft);
  const start = await left();
  const covered = page.locator(".ag-event-title").filter({ hasText: "Philosopher" });
  const place = (await covered.boundingBox())!;
  await covered.click();
  const panel = page.locator(".activity-panel:not([hidden])");
  await expect(panel).toBeVisible();
  await expect
    .poll(async () => {
      const box = (await covered.boundingBox())!;
      return box.x + box.width <= (await panel.boundingBox())!.x;
    })
    .toBe(true);
  await button(page, "Close panel").click();
  await expect.poll(left).toBe(start);
  expect(await covered.boundingBox()).toEqual(place);

  // Saving leaves the calendar where it is.
  await covered.click();
  await expect.poll(left).toBeGreaterThan(start);
  await panel.getByLabel("Visit notes").fill("Bring water");
  await button(page, "Save changes").click();
  await expect(panel).toBeHidden();
  await expect.poll(left).toBe(start);
});

test("turning on filters keeps the filter button and its neighbors in place", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await open(page);
  const controls = page
    .locator(".view-menu-button, .view-menu-button svg, .search-input input")
    .filter({ visible: true });
  const boxes = () => controls.evaluateAll((all) => all.map((el) => el.getBoundingClientRect().toJSON()));
  for (const [tab, label] of [
    ["Itinerary", "Filter"],
    ["Activities", "Filter"],
  ] as const) {
    await button(page, tab).click();
    const filters = page.getByRole("button", { name: new RegExp("^" + label) }).filter({ visible: true });
    const menu = page.locator(".view-menu:popover-open");
    await filters.click();
    if (tab === "Activities") await menu.getByRole("button", { name: "Clear all" }).click();
    await page.keyboard.press("Escape");
    const before = await boxes();
    await filters.click();
    await menu.getByRole("tab").first().click();
    await menu.getByRole("checkbox").first().check();
    await page.keyboard.press("Escape");
    await expect(filters).toHaveAccessibleName(label + " · 1");
    expect(await boxes()).toEqual(before);
    // The number stays inside the button.
    const outer = (await filters.boundingBox())!,
      count = (await filters.locator(".view-menu-count").boundingBox())!;
    expect(count.y).toBeGreaterThanOrEqual(outer.y);
    expect(count.y + count.height).toBeLessThanOrEqual(outer.y + outer.height);
    expect(count.x + count.width).toBeLessThanOrEqual(outer.x + outer.width);
  }
});

test("choosing a group or order moves no control, and the checkboxes appear under Select", async ({
  page,
}) => {
  await open(page);
  for (const [tab, group, order] of [
    ["Activities", "Subregion", "Usual duration"],
    ["Stays", "None", "Subregion"],
  ] as const) {
    await button(page, tab).click();
    const controls = page.locator(
      ":is(.activity-toolbar, .hotel-tools) :is(.search-input, .view-menu-button, .tools, .toggle)",
    );
    const boxes = () => controls.evaluateAll((all) => all.map((el) => el.getBoundingClientRect().toJSON()));
    const before = await boxes();
    if (tab === "Activities") await choose(page, "Group", group);
    await choose(page, "Sort", order);
    await choose(page, "Sort", "Descending");
    await expect(button(page, "Sort: " + order)).toBeVisible();
    expect(await boxes()).toEqual(before);
    // The whole choice fits.
    for (const text of await page.locator(".view-menu-text").filter({ visible: true }).all())
      expect(await text.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  }

  await button(page, "Activities").click();
  for (const view of ["List view", "Card view"]) {
    await button(page, view).click();
    const names = page.locator(".activity-row .activity-title strong");
    const rows = () => names.evaluateAll((all) => all.map((el) => el.getBoundingClientRect().toJSON()));
    const before = await rows();
    const select = button(page, "Select");
    const place = (await select.boundingBox())!;
    await select.click();
    expect(await rows()).toEqual(before);
    expect(await select.boundingBox()).toEqual(place);
    const check = (await page.locator(".group-check").first().boundingBox())!;
    expect(check.y).toBeGreaterThan(place.y);
    expect(Math.abs(check.x + check.width / 2 - place.x - place.width / 2)).toBeLessThan(
      // A card’s own border and padding set its checkbox in a little.
      view === "List view" ? 3 : 8,
    );
    await select.click();
    await expect(page.locator(".group-check")).toHaveCount(0);
  }
});

test("the number at the end of the row follows search and filters without moving anything", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await open(page);
  for (const [tab, all, none] of [
    ["Activities", /^\d+ activities$/, /^0 of \d+$/],
    ["Stays", /^1 hotel$/, /^0 of 1$/],
  ] as const) {
    await button(page, tab).click();
    const count = page.locator(".list-count");
    await expect(count).toHaveText(all);
    const controls = page
      .locator(".view-menu-button, .search-input, .tool, .list-count")
      .filter({ visible: true });
    const boxes = () => controls.evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON()));
    const before = await boxes();
    await page.locator(".full .search-input input").fill("no such place");
    await expect(count).toHaveText(none);
    expect(await boxes()).toEqual(before);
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

test("search has the same place and size on Activities and Transport", async ({ page }) => {
  await open(page);
  const search = page.locator(".collection-view .search-input").filter({ visible: true });
  const boxes = [];
  for (const tab of ["Activities", "Transport", "Stays"]) {
    await button(page, tab).click();
    await expect(page.locator(".collection-view h2").first()).toHaveText(tab);
    boxes.push((await search.boundingBox())!);
  }
  const [activities, transport, stays] = boxes as [(typeof boxes)[0], (typeof boxes)[0], (typeof boxes)[0]];
  expect(transport).toEqual(activities);
  // Saved hotels start lower, under the nights.
  expect({ ...stays, y: activities.y }).toEqual(activities);
});

test("toolbar icons share one size and gap on every page", async ({ page }) => {
  await open(page);
  await expect(button(page, "Grid")).toBeVisible();
  // What changes the plan is on the left, and what changes the view is on the right.
  expect(
    await page
      .locator(".board-heading .tools > button, .board-heading .toggle button")
      .evaluateAll((all) => all.map((el) => el.getAttribute("aria-label"))),
  ).toEqual([
    "Collapse sidebar",
    "Select",
    "Add transport",
    "Plan separately",
    "Focus mode",
    "View settings",
    "Grid",
    "List",
  ]);
  for (const [tab, count] of [
    ["Itinerary", 6],
    ["Activities", 1],
  ] as const) {
    await button(page, tab).click();
    const groups = await page.locator(".tools:not(.tools .tools):visible").evaluateAll((all) =>
      all.map((group) =>
        Array.from(group.querySelectorAll(".tool"), (el) => {
          const { x, width, height } = el.getBoundingClientRect();
          return { x, width, height, icon: el.querySelector("svg")!.getBoundingClientRect().width };
        }),
      ),
    );
    expect(groups.flat()).toHaveLength(count);
    // The two views share one track, as tall as the icons beside it.
    const toggle = page.locator(".toggle:visible");
    expect((await toggle.boundingBox())!.height).toBe(32);
    await expect(toggle.getByRole("button")).toHaveCount(2);
    await expect(toggle.locator('[aria-pressed="true"]')).toHaveCount(1);
    for (const group of groups)
      group.forEach((tool, i) => {
        expect(tool).toMatchObject({ width: 32, height: 32, icon: 16 });
        if (i) expect(tool.x - group[i - 1]!.x).toBeCloseTo(36);
      });
  }
});

test("the header icons are evenly spaced at every width", async ({ page }) => {
  await open(page);
  await expect(button(page, "Grid")).toBeVisible();
  for (const width of [1440, 1280, 1024]) {
    await page.setViewportSize({ width, height: 800 });
    const lefts = await page
      .locator(".topbar :is(.trip-view-tools, .trip-actions) > :is(button, * > button):visible")
      .evaluateAll((all) => all.map((el) => el.getBoundingClientRect().x));
    expect(lefts.length).toBeGreaterThan(3);
    lefts.slice(1).forEach((x, i) => expect(x - lefts[i]!).toBeCloseTo(36));
  }
});

test("the traveler's name stays centered, and selecting takes its place without moving a control", async ({
  page,
}) => {
  const trip = structuredClone(sampleTrip);
  const people = [me, "Jo"].map((id) => ({ ...newRow(trip, id), name: id === me ? "Alex Morgan" : id }));
  await open(page, addTravelers(trip, people));
  const pill = page.locator(".board-heading .traveler-pill");
  const controls = () =>
    page
      .locator(".board-heading > .tools :is(button, .toggle)")
      .evaluateAll((all) => all.map((el) => el.getBoundingClientRect().x));
  const centered = async (locator: Locator) => {
    const [own, bar] = [
      (await locator.boundingBox())!,
      (await page.locator(".board-heading").boundingBox())!,
    ];
    expect(Math.abs(own.x + own.width / 2 - (bar.x + bar.width / 2))).toBeLessThan(1.5);
  };
  for (const width of [1440, 1024, 800]) {
    await page.setViewportSize({ width, height: 800 });
    await expect(pill).toHaveText(/\w/);
    await centered(pill);
    const before = await controls();
    await button(page, "Select").click();
    await expect(pill).toHaveCount(0);
    await centered(page.locator(".selection-bar"));
    expect(await controls()).toEqual(before);
    const actions = (await page.locator(".selection-bar").boundingBox())!;
    expect(actions.x + actions.width).toBeLessThanOrEqual(
      (await button(page, "Focus mode").boundingBox())!.x,
    );
    await button(page, "Select").click();
    await viewAs(page, "Jo");
    await expect(viewer(page)).toHaveText("Jo");
    await centered(pill);
    expect(await controls()).toEqual(before);
  }
});

test("the traveler's pill explains on hover whose plan is shown", async ({ page }) => {
  const trip = structuredClone(sampleTrip);
  await open(
    page,
    addTravelers(
      trip,
      [me, "Jo"].map((id) => ({ ...newRow(trip, id), name: id })),
    ),
  );
  const hint = page.locator(".hint");
  const explains = async (text: string) => {
    await page.mouse.move(700, 600);
    await expect(hint).toBeHidden();
    await viewer(page).hover();
    await expect(hint).toHaveText(text);
    await expect(hint).toBeVisible();
  };
  await explains("You’re seeing your own plan. Click to switch.");
  await viewAs(page, "Jo");
  await explains("You’re seeing Jo’s plan. Click to switch.");
  await viewAs(page, "Everyone");
  await explains("You’re seeing everyone’s plans. Click to switch.");
  await page.locator(".tabs").getByRole("button", { name: "Stays", exact: true }).click();
  await explains("You’re seeing Jo’s plan. Click to switch.");
});
