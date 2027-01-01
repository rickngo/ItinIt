import { expect, type Locator, type Page } from "@playwright/test";
import { newId, newRow, ticketEndpoint, type Trip } from "../lib/model";
import { addTravelers, saveTransport } from "../lib/planning";
import { sampleTrip } from "../lib/sampleTrip";
import { change, clickDay, open, test, tick, viewAs, viewer, visitNotes } from "./app";
import { flight, nightFlightHome, vancouver } from "./dayTwice";
import { apart, manyRegions, plan, exploreGion } from "./trips";
import { traveler } from "./ids";

test.use({ reducedMotion: "reduce" });
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const day = (page: Page, date = "2027-04-05") => page.locator(`[data-ag-day="${date}"]`);
const grid = (page: Page) => page.getByLabel("Scroll through trip days and hours");
async function openSettings(page: Page) {
  if (!(await page.locator("#view-settings").isVisible())) await button(page, "View settings").click();
}

test("a parent activity and its visit keep to their time lines through edits, zoom and a canceled drag", async ({
  page,
}) => {
  await open(page);
  const parent = page.locator(`[data-ag-item="${exploreGion.id}"]`);
  const walk = parent.locator(".ag-region-visit");
  const heading = parent.locator(".ag-parent-heading");
  const reveal = parent.getByRole("button", { name: "Details for Explore Gion" });
  const tick = page.locator(".ag-tick").filter({ hasText: /^3 PM$/ });
  async function schedule(start: string, end: string) {
    await walk.locator(".ag-event-title").click();
    await change(page, "Day and time", { "Start time": start, "End time": end });
    await button(page, "Close panel").click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  }
  async function checkTime(offset: number) {
    const line = (await tick.boundingBox())!;
    const card = (await walk.boundingBox())!;
    expect(Math.abs(card.y - line.y - offset * line.height)).toBeLessThan(1);
    expect(Math.abs(card.height - line.height / 4)).toBeLessThan(1);
  }

  await schedule("15:00", "15:15");
  await checkTime(0);
  await expect(heading).toBeHidden();
  await parent.locator(".ag-parent-edge").hover();
  await expect(heading).toBeVisible();
  const lifted = (await heading.boundingBox())!;
  expect(Math.abs(lifted.y + lifted.height - (await walk.boundingBox())!.y)).toBeLessThan(1);
  await parent.getByRole("button", { name: "Show suggestions for Explore Gion" }).click();
  await page.keyboard.press("Escape");
  await expect(heading).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(heading).toBeHidden();
  await expect(reveal).toBeFocused();
  await page.mouse.move(5, 5);

  await page.getByRole("button", { name: "View settings", exact: true }).click();
  await page.getByLabel("Grid zoom").selectOption("Fit day");
  await page.keyboard.press("Escape");
  await expect(walk.locator(".ag-card-copy")).toBeHidden();
  await walk.hover();
  await expect(walk.locator(".ag-visit-focus")).toBeVisible();
  await checkTime(0);
  await page.getByRole("button", { name: "View settings", exact: true }).click();
  await page.getByLabel("Grid zoom").selectOption("Comfortable");
  await page.keyboard.press("Escape");
  await schedule("15:15", "15:30");
  await checkTime(0.25);
  await schedule("16:00", "16:15");
  await checkTime(1);
  await expect(heading).toBeVisible();

  await walk.scrollIntoViewIfNeeded();
  const card = (await walk.boundingBox())!;
  const target = (await tick.boundingBox())!;
  const x = card.x + 12;
  await page.mouse.move(x, card.y + 3);
  await page.mouse.down();
  await page.mouse.move(x + 8, card.y + 3, { steps: 3 });
  await page.mouse.move(x, target.y + 5, { steps: 6 });
  await page.mouse.move(x + 1, target.y + 5);
  await expect(heading).toBeHidden();
  await page.keyboard.press("Escape");
  await page.mouse.up();
  await expect(heading).toBeVisible();
  await checkTime(1);
});

test("a parent activity's title settles when its card is just wide enough", async ({ page }) => {
  const trip = structuredClone(sampleTrip);
  const region = trip.visits.find((visit) => visit.id === exploreGion.id)!;
  trip.activities.find((activity) => activity.name === "Explore Gion")!.name = "Explore Gion Gardens";
  const visit = trip.visits.find((entry) => entry.parentId === region.id)!;
  visit.time.start.instant = "2027-04-05T06:45:00Z";
  await open(page, trip);
  await page.evaluate(() => document.fonts.ready);
  const parent = page.locator(`[data-ag-item="${exploreGion.id}"]`);
  const heading = parent.locator(".ag-parent-heading");
  await parent.evaluate((node) => (node.style.width = "180px"));
  await expect(heading).toBeHidden();
  await parent.evaluate((node) => (node.style.width = "210px"));
  await expect(heading).toBeVisible();
  const states = await heading.evaluate(async (node) => {
    const results = [];
    for (let frame = 0; frame < 8; frame++) {
      await new Promise(requestAnimationFrame);
      results.push(node.getAttribute("data-collapsed"));
    }
    return results;
  });
  expect(states).toEqual(Array(8).fill("false"));
});

test("a parent activity card grows upward to show its name while everything else stays put", async ({
  page,
}) => {
  await open(page);
  const parent = page.locator(`[data-ag-item="${exploreGion.id}"]`);
  const heading = parent.locator(".ag-parent-heading");
  const frame = parent.locator(".ag-parent-frame");
  await parent.scrollIntoViewIfNeeded();
  const others = () =>
    page
      .locator(".ag-event, .ag-region")
      .evaluateAll((cards) =>
        cards.map((card) => [card.getBoundingClientRect().top, card.getBoundingClientRect().height]),
      );
  const before = await others();
  await expect(heading).toBeHidden();
  const box = (await parent.boundingBox())!;
  const y = Math.min(box.y + box.height, 890) - 8;
  await page.mouse.move(box.x + 60, y);
  await page.mouse.move(box.x + 62, y);
  await expect(heading).toBeVisible();
  await expect(heading).toContainText("Explore Gion");
  await expect(heading).toHaveCSS("opacity", "1");
  expect(await others()).toEqual(before);
  await expect
    .poll(async () => (await frame.boundingBox())!.y)
    .toBeCloseTo((await heading.boundingBox())!.y, 0);
  const grown = (await frame.boundingBox())!;
  expect(grown.y + grown.height).toBeCloseTo(box.y + box.height, 0);
  await page.mouse.move(box.x + box.width + 100, 20);
  await expect(heading).toBeHidden();
  expect(await others()).toEqual(before);
});

test("one press anywhere on a parent activity opens it", async ({ page }) => {
  await open(page);
  const parent = page.locator(`[data-ag-item="${exploreGion.id}"]`);
  const reveal = parent.getByRole("button", { name: "Details for Explore Gion" });
  const name = page.getByRole("dialog").getByRole("heading", { name: "Explore Gion" });
  await parent.scrollIntoViewIfNeeded();
  const box = (await parent.boundingBox())!;
  const free = { x: box.width / 2, y: Math.min(box.height, 890 - box.y) - 12 };
  const presses = [
    () => reveal.click(),
    () => reveal.press("Enter"),
    () => parent.locator(".ag-parent-edge").click({ position: { x: 10, y: 60 } }),
    () => parent.click({ position: free }),
  ];
  for (const press of presses) {
    await press();
    await expect(name).toBeVisible();
    await button(page, "Close panel").click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  }
  await parent.click({ position: free, modifiers: ["ControlOrMeta"] });
  await expect(parent.getByRole("button", { name: /^Explore Gion,/, includeHidden: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("visits inside a parent activity use its width, and share it when they overlap", async ({ page }) => {
  await page.setViewportSize({ width: 1001, height: 978 });
  const inside = { parentId: exploreGion.id, endTime: "17:30" };
  const trip = structuredClone(sampleTrip);
  trip.visits = trip.visits.filter((v) => v.parentId !== exploreGion.id);
  const one = plan(trip, "Cooking class", "2027-04-05", "16:30", inside);
  await open(page, plan(one, "Market walk", "2027-04-05", "17:15", { ...inside, endTime: "17:55" }));
  const parent = page.locator(`[data-ag-item="${exploreGion.id}"]`);
  const box = async (name: string) =>
    (await parent.locator(".ag-region-visit").filter({ hasText: name }).boundingBox())!;
  const [outer, first, second] = [
    (await parent.boundingBox())!,
    await box("Cooking class"),
    await box("Market walk"),
  ];
  expect(first.x + first.width).toBeLessThanOrEqual(second.x);
  expect(second.x + second.width).toBeLessThanOrEqual(outer.x + outer.width);
  expect(second.x + second.width - first.x).toBeGreaterThanOrEqual(outer.width - 30);
});

test("a click on free time plans at that time, also in the smallest gap", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await open(page);
  const four = page.locator(".ag-tick").getByText("4 PM", { exact: true });
  await four.scrollIntoViewIfNeeded();
  const [line, column] = [(await four.boundingBox())!, (await day(page, "2027-04-07").boundingBox())!];
  await page.mouse.click(column.x + 14, line.y + 4);
  await expect(page.getByRole("group", { name: /^Choose activity for .* at 4:00 PM$/ })).toBeVisible();
  await page.keyboard.press("Escape");
  await openSettings(page);
  await page.getByLabel("Visible days").selectOption("7");
  await page.keyboard.press("Escape");
  await openSettings(page);
  await page.getByLabel("Grid zoom").selectOption("Fit day");
  await page.keyboard.press("Escape");
  const opening = button(page, "Choose activity on 2027-04-06 at 9:30 AM · 30m gap");
  const box = (await opening.boundingBox())!;
  expect(box.height).toBeLessThan(24);
  await opening.hover();
  expect((await opening.boundingBox())!.height).toBe(box.height);
  const train = page.locator(".ag-event").filter({ hasText: "Kansai Airport" }).locator(".ag-leg-times");
  expect(
    await train.evaluate(
      (e) =>
        e.scrollWidth <= e.clientWidth &&
        e.getBoundingClientRect().bottom <= e.closest("article")!.getBoundingClientRect().bottom,
    ),
  ).toBe(true);
  await opening.click({ position: { x: 32, y: box.height - 1 } });
  await expect(page.getByRole("group", { name: /^Choose activity for .* at 9:30 AM$/ })).toBeVisible();
  await page.keyboard.press("Escape");
});

test("dates, stays and hours stay in sight, and each view returns to its place", async ({ page }) => {
  await open(page);
  const days = page.getByLabel("Visible days");
  const zoom = page.getByLabel("Grid zoom");
  await expect(days).toHaveValue("Auto");
  await openSettings(page);
  await expect(zoom).toHaveValue("Comfortable");
  const first = day(page);
  const initial = (await first.boundingBox())!;
  await days.selectOption("3");
  expect((await first.boundingBox())!.width).toBeGreaterThan(initial.width);
  expect((await first.boundingBox())!.height).toEqual(initial.height);
  await button(page, "Next day").click();
  await expect(page.locator('[data-ag-header="2027-04-06"]')).toHaveAttribute("data-working", "true");
  const date = page.locator('[data-ag-header="2027-04-06"]');
  const stay = page.locator('[data-ag-overnight="2027-04-06"]');
  const [a, b] = await Promise.all([date.boundingBox(), stay.boundingBox()]);
  await openSettings(page);
  await zoom.selectOption("Detailed");
  await grid(page).evaluate((el) => (el.scrollTop = 992));
  await expect(tick(page, "2 PM")).toBeInViewport();
  expect((await date.boundingBox())!.y).toEqual(a!.y);
  expect((await stay.boundingBox())!.y).toEqual(b!.y);
  expect((await day(page, "2027-04-06").boundingBox())!.width).toBeCloseTo(a!.width, 0);
  await button(page, "List").press("Enter");
  await openSettings(page);
  await expect(zoom).toHaveCount(0);
  await expect(date).toBeInViewport();
  await button(page, "Grid").press("Enter");
  await expect.poll(() => grid(page).evaluate((el) => el.scrollTop)).toBe(992);
  await openSettings(page);
  await zoom.selectOption("Fit day");
  for (const hour of ["7 AM", "11 PM"]) await expect(tick(page, hour)).toBeInViewport({ ratio: 0.9 });
  await button(page, "Anytime").click();
  await expect(button(page, "Anytime")).toHaveAttribute("aria-expanded", "false");
  await button(page, "Focus mode").click();
  await expect(page.locator("#planning-sidebar")).toBeHidden();
  await expect(page.locator(".ag-resize,.ag-add,.ag-add-gap")).toHaveCount(0);
  await expect(page.locator(".ag-event[draggable=true]")).toHaveCount(0);
  await expect(stay).toContainText("Hana House");
  await button(page, "Exit focus mode").click();
  await expect(page.locator("#planning-sidebar")).toBeVisible();
  await page.reload();
  await expect(days).toHaveValue("3");
  await openSettings(page);
  await expect(zoom).toHaveValue("Fit day");
  await expect(button(page, "Anytime")).toHaveAttribute("aria-expanded", "false");
  await expect(date).toBeInViewport();
});

test("a visit under its panel comes into view, then the calendar returns", async ({ page }) => {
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

  await covered.click();
  await expect.poll(left).toBeGreaterThan(start);
  await change(page, "Notes", { [visitNotes]: "Bring water" });
  await button(page, "Close panel").click();
  await expect(panel).toBeHidden();
  await expect.poll(left).toBe(start);
});

test("the day and hour in view stay for another traveler, section or visit", async ({ page, context }) => {
  const people = ["local-traveler", "Maya"].map((name) => traveler(sampleTrip, name));
  await open(page, addTravelers(sampleTrip, people));
  const tuesday = page.locator('[data-ag-header="2027-04-06"]');
  await button(page, "View settings").click();
  await page.getByLabel("Visible days").selectOption("3");
  await page.keyboard.press("Escape");
  await button(page, "Next day").click();
  await expect(tuesday).toHaveAttribute("data-working", "true");
  const { top, left } = await grid(page).evaluate((el) => {
    el.scrollTop = 200;
    return { top: el.scrollTop, left: el.scrollLeft };
  });
  await viewAs(page, "Maya");
  await expect(tuesday).toHaveAttribute("data-working", "true");
  await button(page, "Activities").click();
  await button(page, "Itinerary").click();
  await expect.poll(() => grid(page).evaluate((el) => [el.scrollTop, el.scrollLeft])).toEqual([top, left]);
  await page.reload();
  await expect(viewer(page)).toHaveText("Maya");
  await expect(tuesday).toHaveAttribute("data-working", "true");
  const other = await context.newPage();
  await open(other);
  await expect(viewer(other)).toHaveText("Alex");
});

test("quick clicks on Next day all count", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 800 });
  await open(page);
  await expect(button(page, "Next day")).toBeEnabled();
  const left = () => page.locator(".ag-scroll").evaluate((el) => el.scrollLeft);
  const days = await page
    .locator("[data-ag-header]")
    .evaluateAll((els) => els.map((e) => (e as HTMLElement).offsetLeft));
  const next = (await button(page, "Next day").boundingBox())!;
  for (let i = 0; i < 2; i++) await page.mouse.click(next.x + 8, next.y + 8);
  await expect.poll(left).toBe(days[2] - days[0]);
  await page.waitForTimeout(400);
  expect(await left()).toBe(days[2] - days[0]);
});

test("reopening the sidebar returns to the same first day", async ({ page }) => {
  await open(page);
  const start = page.locator('[data-ag-header="2027-04-06"]');
  await button(page, "Next day").click();
  await expect(start).toHaveAttribute("data-working", "true");
  const place = await start.boundingBox();
  await button(page, "Collapse sidebar").click();
  await expect(button(page, "Next day")).toBeDisabled();
  await button(page, "Show sidebar").click();
  await expect.poll(() => start.boundingBox()).toEqual(place);
});

const dayLabel = (page: Page, day: string) => page.locator(`[data-ag-header="${day}"] button.ag-place`);
const dayWindow = (page: Page) => page.locator(".day-places:popover-open");
const dayAgenda = (page: Page) => page.locator('.day-places[data-view="agenda"]:popover-open');

async function drift(page: Page, day: string) {
  const at = async (target: Locator) => {
    const box = (await target.boundingBox())!;
    return [box.x, box.y + box.height / 2];
  };
  const [label, open] = [dayLabel(page, day), dayWindow(page)];
  const name = label.locator("span").first();
  const pairs = [[await at(name), await at(open.locator("li > span").first())]];
  if (await name.evaluate((el) => el.scrollWidth <= el.clientWidth))
    pairs.push([await at(label.locator("svg")), await at(open.locator(".day-areas svg"))]);
  return Math.max(...pairs.flatMap(([from, to]) => from!.map((n, i) => Math.abs(n - to![i]!))));
}

test("a day's areas show on hover and grow into its plans without moving", async ({ page }) => {
  const day = "2027-04-05";
  await open(page, manyRegions(sampleTrip));
  const list = dayWindow(page);
  await dayLabel(page, day).hover();
  await expect(list.locator("li > span")).toHaveText(["Higashiyama", "Downtown", "Gion"]);
  expect(await drift(page, day)).toBeLessThan(1);
  await list.locator("li").last().click();
  await expect(dayAgenda(page)).toHaveCount(1);
  await expect(list).toHaveCount(1);
  await expect(list.getByRole("button", { name: /Kiyomizu-dera/ })).toBeVisible();
  await expect.poll(async () => (await list.boundingBox())!.width).toBe(340);
  expect(await drift(page, day)).toBeLessThan(1);
  await dayLabel(page, "2027-04-08").hover();
  await expect(list).toHaveCount(1);
  await expect(dayAgenda(page)).toHaveCount(1);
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

test("a new plan opens beside what was pressed, and a second press closes it", async ({ page }) => {
  await open(page);
  const tool = page.locator(".tool[aria-label='Add transport']");
  const window = page.locator(".add-window");
  await tool.click();
  const [pressed, opened] = [(await tool.boundingBox())!, (await window.boundingBox())!];
  expect(Math.abs(opened.x - pressed.x)).toBeLessThan(2);
  expect(opened.y - pressed.y - pressed.height).toBeLessThan(10);
  await tool.click();
  await expect(window).toHaveCount(0);
});

test("a day's window follows its day and stays inside the screen", async ({ page }) => {
  await open(page);
  const list = dayWindow(page);
  const label = dayLabel(page, "2027-04-06");
  await clickDay(page, "2027-04-06");
  const before = (await label.boundingBox())!.x;
  await page.locator(".ag-scroll").evaluate((box) => (box.scrollLeft += 120));
  await expect.poll(async () => (await label.boundingBox())!.x).toBeLessThan(before - 50);
  await expect.poll(() => drift(page, "2027-04-06")).toBeLessThan(1);
  await page.keyboard.press("Escape");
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

test("initials never cover a long name or its time, and pointing at the card shows the whole name", async ({
  page,
}) => {
  const name = "Museum of digital art on the island in the bay";
  const trip = plan(apart, name, "2027-04-06", "10:00", { endTime: "11:30" });
  const [separatePlans] = trip.separatePlans;
  const visit = trip.visits.at(-1)!;
  visit.pathId = separatePlans!.paths[1]!.id;
  separatePlans!.time.end.instant = visit.time.end.instant = "2027-04-06T03:00:00Z";
  await open(page, trip);
  await viewAs(page, "Everyone");
  const card = page.locator(".ag-event").filter({ hasText: name });
  const initials = (await card.locator(".avatar").boundingBox())!;
  const time = (await card.locator(".ag-event-time").boundingBox())!;
  expect(time.y + time.height).toBeLessThanOrEqual(initials.y);
  const whole = page.locator(".expanding-names");
  await card.hover();
  await expect(whole).toHaveText(name);
  await page.locator(".ag-event").filter({ hasText: "Morning coffee" }).hover();
  await expect(whole).toBeHidden();
});

test("the calendar opens at the planning hours, with a row for earlier plans", async ({ page }) => {
  const early = plan(sampleTrip, "Night market", "2027-04-06", "00:20", { endTime: "02:00" });
  await open(page, plan(early, "Sunrise walk", "2027-04-06", "05:15", { endTime: "06:00" }));
  const card = page.locator(".ag-event").filter({ hasText: "Night market" });
  const row = page.locator(".ag-earlier");
  const names = row.locator("[data-name]");
  const firstHour = (hour: string) =>
    expect
      .poll(async () => {
        const { y, height } = (await row.boundingBox())!;
        return Math.abs((await tick(page, hour).boundingBox())!.y - y - height);
      })
      .toBeLessThanOrEqual(1);
  await expect(card).not.toBeInViewport();
  await firstHour("7 AM");
  await expect(names).toHaveText(["Night market"]);
  await button(page, "Show 1 more on Apr 6").click();
  await expect(names).toHaveText(["Night market", "Sunrise walk"]);
  await firstHour("7 AM");
  await button(page, "Earlier").click();
  await expect(names).toHaveText(["Night market"]);
  await button(page, "Anytime").click();
  await firstHour("7 AM");
  for (const zoom of ["Compact", "Detailed", "Fit day"]) {
    await openSettings(page);
    await page.getByLabel("Grid zoom").selectOption(zoom);
    await firstHour("7 AM");
  }
  await openSettings(page);
  await page.getByLabel("Start", { exact: true }).selectOption({ label: "9:00 AM" });
  await firstHour("9 AM");
  await page.keyboard.press("Escape");
  await button(page, "Activities").click();
  await page.reload();
  await button(page, "Itinerary").click();
  await firstHour("9 AM");
  await grid(page).evaluate((el) => (el.scrollTop = 0));
  await firstHour("12 AM");
  await expect(card).toBeInViewport();
  await button(page, "12:20 AM Night market").click();
  await expect(page.locator(".activity-panel:not([hidden])")).toContainText("Night market");
});

test("flights show their times in full, also one that lands before it leaves", async ({ page }) => {
  const [shanghai, vancouver] = ["Asia/Shanghai", "America/Vancouver"];
  type Stop = [day: string, time: string, zone: string];
  const flight = (from: string, to: string, leaves: Stop, lands: Stop) => ({
    id: newId(),
    type: "Flight" as const,
    route: { from, to },
    time: { start: ticketEndpoint(...leaves), end: ticketEndpoint(...lands) },
  });
  const legs = [
    flight("HAN", "CAN", ["2027-04-10", "19:45", "Asia/Bangkok"], ["2027-04-10", "22:35", shanghai]),
    flight("CAN", "YVR", ["2027-04-11", "00:30", shanghai], ["2027-04-10", "21:25", vancouver]),
  ];
  const trip: Trip = { ...sampleTrip, transport: [{ ...newRow(sampleTrip), legs }] };
  await open(page, trip);
  const cards = page.locator('[data-ag-day^="2027-04-10"] .ag-leg');
  await expect(cards).toHaveCount(3);
  for (const zoom of ["Compact", "Comfortable", "Detailed"]) {
    await openSettings(page);
    await page.getByLabel("Grid zoom").selectOption(zoom);
    await page.keyboard.press("Escape");
    for (const card of await cards.all()) {
      const cut = await card.evaluate((el) => {
        const card = el.getBoundingClientRect();
        const words = document.createRange();
        words.selectNodeContents(el.querySelector(".ag-event-time")!);
        const lines = [...el.querySelector(".ag-event-title")!.children];
        const lowest = Math.max(...lines.map((line) => line.getBoundingClientRect().bottom));
        return words.getBoundingClientRect().right > card.right || lowest > card.bottom;
      });
      expect(cut, zoom).toBe(false);
    }
    const landing = cards.filter({ hasText: "Lands at YVR" }).locator(".ag-event-time");
    await expect(landing).toHaveText("12:30 AM → 9:25 PM", { useInnerText: true });
  }
});

test("planning hours ending at 2 AM run each day 2 AM to 2 AM, keep Earlier rows, and align List view", async ({
  page,
}) => {
  const { timeZone } = sampleTrip;
  const leg = (from: string, to: string, d1: string, t1: string, d2: string, t2: string) => ({
    id: newId(),
    type: "Flight" as const,
    route: { from, to },
    time: { start: ticketEndpoint(d1, t1, timeZone), end: ticketEndpoint(d2, t2, timeZone) },
  });
  let trip: Trip = {
    ...sampleTrip,
    transport: [
      { ...newRow(sampleTrip), legs: [leg("SFO", "LAX", "2027-04-06", "00:20", "2027-04-06", "01:45")] },
      { ...newRow(sampleTrip), legs: [leg("LAX", "SFO", "2027-04-07", "22:00", "2027-04-08", "06:30")] },
    ],
  };
  trip = plan(trip, "Midnight ramen", "2027-04-06", "00:30", { endTime: "01:15" });
  await open(page, trip);
  await openSettings(page);
  await page.getByLabel("End", { exact: true }).selectOption({ label: "2:00 AM" });
  await page.keyboard.press("Escape");

  const ticks = page.locator(".ag-tick");
  await expect(ticks.first()).toHaveText("2 AM");
  await expect(ticks.nth(-2)).toContainText("12 AM");
  await expect(ticks.last()).toHaveText("1 AM");
  const earlierRow = page.locator(".ag-earlier");
  await expect(earlierRow).toContainText("12:20 AM");
  await expect(earlierRow).toContainText("SFO → LAX");

  const alignedAt7 = () =>
    expect
      .poll(async () => {
        const box = (await earlierRow.boundingBox())!;
        return Math.abs((await tick(page, "7 AM").boundingBox())!.y - (box.y + box.height));
      })
      .toBeLessThanOrEqual(2);
  await alignedAt7();
  await openSettings(page);
  await page.getByLabel("Grid zoom").selectOption("Fit day");
  await alignedAt7();
  await page.getByLabel("Grid zoom").selectOption("Comfortable");
  await page.keyboard.press("Escape");

  const mon = day(page, "2027-04-05");
  const tue = day(page, "2027-04-06");
  const sfo = mon.locator(".ag-event", { hasText: "SFO → LAX" });
  const ramen = mon.locator(".ag-event", { hasText: "Midnight ramen" });
  await sfo.scrollIntoViewIfNeeded();
  await expect(sfo).toBeVisible();
  await expect(ramen).toBeVisible();
  const wed = day(page, "2027-04-07");
  const thu = day(page, "2027-04-08");
  const wedLeg = (await wed.locator(".ag-leg", { hasText: "LAX → SFO" }).boundingBox())!;
  const wedBox = (await wed.boundingBox())!;
  expect(wedBox.y + wedBox.height - (wedLeg.y + wedLeg.height)).toBeLessThan(6);
  const thuLeg = (await thu.locator(".ag-leg", { hasText: "LAX → SFO" }).boundingBox())!;
  const thuBox = (await thu.boundingBox())!;
  expect(thuLeg.y - thuBox.y).toBeLessThan(6);

  await grid(page).evaluate((el) => (el.scrollTop = 0));
  const twoAm = (await tick(page, "2 AM").boundingBox())!;
  const earlierBox = (await earlierRow.boundingBox())!;
  expect(Math.abs(twoAm.y - (earlierBox.y + earlierBox.height))).toBeLessThanOrEqual(2);

  await page.getByRole("button", { name: "Resize Midnight ramen", exact: true }).press("ArrowDown");
  await button(page, "Keep overlap").click();
  await expect(ramen.locator(".ag-event-title")).toHaveAccessibleName(/12:30 AM \+1–1:30 AM \+1/);

  await ticks.nth(-2).scrollIntoViewIfNeeded();
  const tickBox = (await ticks.nth(-2).boundingBox())!;
  const halfPast = tickBox.y + tickBox.height * 0.6;
  const tueX = (await tue.boundingBox())!.x + 80;
  await page.mouse.click(tueX, halfPast);
  await expect(page.getByRole("group", { name: /at 12:30 AM \+1$/ })).toBeVisible();
  await page.keyboard.press("Escape");

  await button(page, "List").click();
  await expect(mon.locator(".ag-event", { hasText: "SFO → LAX" })).toBeVisible();
  await expect(tue.locator(".ag-event", { hasText: "SFO → LAX" })).toHaveCount(0);
});

test("a Day 1 plan before 2 AM stays on Day 1 and scrolls up to 12 AM", async ({ page }) => {
  const { timeZone, startDate } = sampleTrip;
  const trip: Trip = {
    ...sampleTrip,
    transport: [
      {
        ...newRow(sampleTrip),
        legs: [
          {
            id: newId(),
            type: "Flight",
            route: { from: "YVR", to: "HND" },
            time: {
              start: ticketEndpoint(startDate, "00:20", timeZone),
              end: ticketEndpoint(startDate, "01:45", timeZone),
            },
          },
        ],
      },
    ],
  };
  await open(page, trip);
  await openSettings(page);
  await page.getByLabel("End", { exact: true }).selectOption({ label: "2:00 AM" });
  await page.keyboard.press("Escape");
  await expect(page.locator("[data-ag-day]").first()).toHaveAttribute("data-ag-day", startDate);
  await expect(page.locator(".ag-tick").first()).toHaveText("12 AM");
  await expect(day(page, startDate).locator(".ag-event", { hasText: "YVR → HND" })).toBeAttached();
});

test("at default planning hours, a date-line flight past midnight keeps every day and List view consistent", async ({
  page,
}) => {
  const trip = saveTransport(nightFlightHome(), undefined, [
    flight("YVR", "CAN", ["2027-03-04", "00:20", vancouver], ["2027-03-05", "05:35", "Asia/Shanghai"]),
  ]);
  await open(page, trip);

  const ticks = page.locator(".ag-tick");
  await expect(ticks.first()).toHaveText("2 AM");
  await expect(ticks.nth(-2)).toContainText("12 AM");
  await expect(ticks.last()).toHaveText("1 AM");
  const mar3 = day(page, "2027-03-03");
  const mar4 = day(page, "2027-03-04");
  await expect(mar3.locator(".ag-event", { hasText: "Departs YVR" })).toBeAttached();
  const transit = mar4.locator(".ag-leg", { hasText: "In transit" });
  await transit.scrollIntoViewIfNeeded();
  const colBox = (await mar4.boundingBox())!;
  const cardBox = (await transit.boundingBox())!;
  expect(colBox.y + colBox.height - (cardBox.y + cardBox.height)).toBeLessThan(6);
  const earlierRow = page.locator(".ag-earlier");
  await expect(earlierRow).toContainText("12:20 AM");
  await expect(earlierRow).toContainText("5:35 AM");

  await button(page, "List").click();
  await expect(mar3.locator(".ag-event", { hasText: "Departs YVR" })).toBeVisible();
  await expect(mar4.locator(".ag-event", { hasText: "Departs YVR" })).toHaveCount(0);
});
