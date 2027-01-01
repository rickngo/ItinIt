import { expect, type Locator, type Page } from "@playwright/test";
import { newId, newRow, ticketEndpoint, type Trip } from "../lib/model";
import { saveTransport } from "../lib/planning";
import { finger, type Point } from "./finger";
import { menuButton, change, copyTrip, line, open, read, test, viewAs } from "./app";
import { flight, nightFlightHome, vancouver } from "./dayTwice";
import { allApart, apart, exploreGion, plan } from "./trips";
import { sampleTrip } from "../lib/sampleTrip";
import { idFor, me } from "./ids";

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name, exact: true });
const day = (page: Page, date: string) => page.locator(`[data-ag-day="${date}"]`);
const visit = (page: Page, name: string) =>
  page.locator(".ag-scroll").getByRole("button", { name: new RegExp("^" + name + ",") });
const card = (page: Page, name: string) =>
  page
    .locator(".ag-scroll [data-ag-item]")
    .filter({ has: page.getByRole("button", { name: new RegExp("^" + name + ",") }) })
    .last();
const strip = (page: Page) => page.getByRole("navigation", { name: "Days" });
const sheet = (page: Page) => page.getByRole("dialog");

async function choose(page: Page, view: "Whole trip" | "One day" | "Three days") {
  await page.getByRole("button", { name: /^View:/ }).tap();
  await button(page, view).tap();
  await expect(button(page, "View: " + view)).toBeVisible();
}

async function middle(target: Locator): Promise<Point> {
  const box = (await target.boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

async function carry(page: Page, name: string, to: (from: Point) => Point | Promise<Point>) {
  await card(page, name).scrollIntoViewIfNeeded();
  const from = await middle(card(page, name));
  const touch = await finger(page);
  await touch.press(from);
  await expect(page.locator(".ag-ghost-card > *")).toBeVisible();
  await touch.slide(await to(from));
  return touch;
}

const hour = async (page: Page) => {
  const tops = await page
    .locator(".ag-tick")
    .evaluateAll((ticks) => ticks.slice(1, 3).map((tick) => tick.getBoundingClientRect().top));
  return tops[1]! - tops[0]!;
};

test("the whole trip opens first, and each view keeps the day", async ({ page }) => {
  await open(page);
  await expect(button(page, "View: Whole trip")).toBeVisible();
  await expect(visit(page, "Morning coffee")).toBeInViewport();
  await strip(page)
    .getByRole("button", { name: /Apr(il)? 8/ })
    .tap();
  await expect(visit(page, "Philosopher’s Path")).toBeInViewport();
  await choose(page, "One day");
  await expect(visit(page, "Philosopher’s Path")).toBeInViewport();
  await expect(visit(page, "Uji tea houses")).not.toBeInViewport();
  await choose(page, "Three days");
  await expect(visit(page, "Philosopher’s Path")).toBeInViewport();
  await expect(visit(page, "Uji tea houses")).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  await page.reload();
  await expect(button(page, "View: Three days")).toBeVisible();
  await page.locator('[data-ag-header="2027-04-06"]').getByRole("button").first().tap();
  await expect(button(page, "View: One day")).toBeVisible();
  await expect(visit(page, "Bamboo grove walk")).toBeInViewport();
});

test("visits and stays change in a sheet with their lines", async ({ page }) => {
  await open(page);
  await visit(page, "Morning coffee").tap();
  const time = { Day: "2027-04-08", "Start time": "07:00", "End time": "07:30" };
  await change(page, "Day and time", time);
  await button(page, "Close panel").tap();
  await expect(
    day(page, "2027-04-08").getByRole("button", { name: /Morning coffee.*7:00–7:30 AM/ }),
  ).toBeInViewport();
  const nights = page.getByRole("button", { name: /^(Check in )?Hana House$/ });
  await expect(nights).toHaveCount(5);
  await nights.first().tap();
  await change(page, "Dates", { Checkout: "2027-04-09" });
  await page.getByRole("button", { name: /^(Confirm|Keep)/ }).tap();
  await expect(nights).toHaveCount(4);
});

test("a window that opens with its sheet sits below its line", async ({ page }) => {
  await open(page);
  const window = page.locator(".detail-window");
  const line = page.locator(".detail-line").filter({ has: window }).locator(".detail-box");
  const below = async () => {
    await expect
      .poll(async () => (await window.boundingBox())!.y - (await line.boundingBox())!.y)
      .toBeGreaterThan(40);
  };
  await button(page, "Transport").tap();
  await button(page, "Add transport").tap();
  await button(page, "Other").tap();
  await below();
  await button(page, "Cancel").tap();
  await button(page, "Activities").tap();
  await button(page, "Schedule Kyoto Railway Museum").tap();
  await below();
});

test("a tap on a question mark shows its hint and leaves the field alone", async ({ page }) => {
  await open(page);
  await button(page, "Activities").tap();
  await page.locator(".activity-title", { hasText: "Matcha parfait" }).tap();
  await page.locator('.detail-box[aria-label^="Address"]').tap();
  await page.locator(".detail-window .help-mark").tap();
  await expect(page.locator(".hint")).toContainText("Often a city");
  await expect(page.getByRole("combobox", { name: "Region", exact: true })).not.toBeFocused();
  await page.getByRole("combobox", { name: "Region", exact: true }).tap();
  await expect(page.locator(".hint")).toBeHidden();
});

test("a tap beside a new stay closes it and presses nothing behind it", async ({ page }) => {
  await open(page);
  await button(page, "Stays").tap();
  await button(page, "Add stay").first().tap();
  const window = page.locator(".add-window");
  await expect(window).toBeVisible();
  await page.touchscreen.tap(100, 30);
  await expect(window).toHaveCount(0);
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("a tap beside an open menu closes it and presses nothing behind it", async ({ page }) => {
  await open(page);
  const menu = page.locator(".view-menu:popover-open");
  await button(page, "More").tap();
  await expect(menu).toBeVisible();
  const card = (await visit(page, "Morning coffee").boundingBox())!;
  await page.touchscreen.tap(card.x + 30, card.y + card.height / 2);
  await expect(menu).toHaveCount(0);
  await expect(page.locator(".activity-panel:visible")).toHaveCount(0);
  await visit(page, "Morning coffee").tap();
  await expect(page.locator(".activity-panel:visible")).toBeVisible();
  await button(page, "Close panel").tap();
  await button(page, "Activities").tap();
  await page.getByRole("button", { name: /^Sort/ }).tap();
  await expect(menu).toBeVisible();
  const row = page.getByRole("button", { name: "Schedule Kyoto Railway Museum", exact: true });
  const box = (await row.boundingBox())!;
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  await expect(menu).toHaveCount(0);
  await expect(page.locator(".activity-panel:visible")).toHaveCount(0);
});

test("every stay is one row, with the nights that still need one", async ({ page }) => {
  await open(page);
  await button(page, "Stays").tap();
  const rows = page.getByRole("list", { name: "Nights" }).getByRole("button");
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText(/Hana House.*Apr 5 – Apr 10 · 5 nights/);
  await rows.tap();
  await change(page, "Dates", { Checkout: "2027-04-08" });
  await page.getByRole("button", { name: /^(Confirm|Keep)/ }).tap();
  await button(page, "Close panel").tap();
  await expect(rows).toHaveCount(2);
  await expect(rows.last()).toContainText(/Add stay.*Apr 8 – Apr 10 · 2 nights/);
});

test("a swipe scrolls the plan and moves nothing", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "Playwright can swipe only in Chrome.");
  await open(page);
  await choose(page, "One day");
  const from = await middle(card(page, "Lunch at Nishiki Market"));
  const before = from.y;
  const touch = await finger(page);
  await touch.press(from);
  await touch.slide({ x: from.x, y: from.y - 200 });
  await touch.lift();
  await expect
    .poll(async () => (await middle(card(page, "Lunch at Nishiki Market"))).y)
    .toBeLessThan(before - 100);
  expect((await read(page)).visits).toEqual(
    sampleTrip.visits.map((v) => expect.objectContaining({ time: v.time })),
  );
});

test("holding a plan lifts it to another time, and Undo puts it back", async ({ page }) => {
  await open(page);
  await choose(page, "One day");
  const height = await hour(page);
  const touch = await carry(page, "Morning coffee", ({ x, y }) => ({ x, y: y + height }));
  await touch.lift();
  await expect(visit(page, "Morning coffee")).toHaveAccessibleName(/9:00–10:00 AM/);
  await button(page, "Undo").tap();
  await expect(visit(page, "Morning coffee")).toHaveAccessibleName(/8:00–9:00 AM/);
});

test("a lifted plan reaches the next day at the side of the screen", async ({ page }) => {
  await open(page);
  await choose(page, "One day");
  const touch = await carry(page, "Morning coffee", ({ y }) => ({ x: 385, y }));
  await expect(page.locator('[data-ag-header="2027-04-06"]')).toBeInViewport({ ratio: 0.9 });
  await touch.slide({ x: 220, y: 300 });
  await touch.lift();
  await expect(day(page, "2027-04-06").getByRole("button", { name: /^Morning coffee,/ })).toBeVisible();
});

test("three days show side by side, and a plan moves between them", async ({ page }) => {
  await open(page);
  await choose(page, "Three days");
  const touch = await carry(page, "Kiyomizu-dera", async ({ x }) => ({
    x: x + 228,
    y: (await middle(page.locator(".ag-tick", { hasText: "5 PM" }))).y,
  }));
  await touch.lift();
  await expect(day(page, "2027-04-07").getByRole("button", { name: /^Kiyomizu-dera,/ })).toBeVisible();
});

test("the edges of a held plan change when it starts and ends", async ({ page }) => {
  await open(page);
  await choose(page, "One day");
  const coffee = visit(page, "Kiyomizu-dera");
  const edge = (name: string) => button(page, name + " Kiyomizu-dera");
  await expect(edge("Resize")).toBeHidden();
  const touch = await carry(page, "Kiyomizu-dera", (from) => from);
  await touch.lift();
  const height = await hour(page);
  for (const [name, by] of [
    ["Resize", 0.5],
    ["Change start of", -1],
  ] as const) {
    const from = await middle(edge(name));
    await touch.press(from);
    await touch.slide({ x: from.x, y: from.y + height * by });
    await touch.lift();
    await expect(coffee).toHaveAccessibleName(by > 0 ? /10:00 AM–12:00 PM/ : /9:00 AM–12:00 PM/);
  }
  await page.touchscreen.tap(300, 700);
  await expect(edge("Resize")).toBeHidden();
  await expect(sheet(page)).toBeHidden();
});

test("holding separate plans lifts them with what is inside, and their edges change the times", async ({
  page,
}) => {
  await open(page, apart);
  await choose(page, "One day");
  await strip(page)
    .getByRole("button", { name: /Apr(il)? 6/ })
    .tap();
  const edge = page.getByRole("button", { name: /^Separate plans for/ });
  await edge.scrollIntoViewIfNeeded();
  const height = await hour(page);
  const from = await middle(edge);
  const touch = await finger(page);
  await touch.press(from);
  await expect(page.locator(".ag-ghost-card")).toContainText("Bamboo grove walk");
  await touch.lift();
  await visit(page, "Bamboo grove walk").tap({ trial: true });
  const grip = await middle(button(page, "Change start of separate plans"));
  await touch.press(grip);
  await touch.slide({ x: grip.x, y: grip.y - height / 2 });
  await expect(edge).toHaveAccessibleName(/9:30–11:30 AM/);
  await touch.lift();
  await expect(page.getByRole("button", { name: /^Separate plans for.*9:30–11:30 AM/ })).toBeVisible();
  await touch.press(from);
  await expect(page.locator(".ag-ghost-card > *")).toBeVisible();
  await touch.slide({ x: from.x, y: from.y + height / 2 });
  await touch.lift();
  await sheet(page).getByRole("button", { name: "Move", exact: true }).tap();
  await expect(visit(page, "Bamboo grove walk")).toHaveAccessibleName(/10:30 AM–12:00 PM/);
});

test("in the whole trip, what is inside separate plans stays in place when they are lifted", async ({
  page,
}) => {
  await open(page, apart);
  const card = page.locator(".ag-column .ag-separate-plans-list");
  await card.scrollIntoViewIfNeeded();
  const inside = card.getByText("Bamboo grove walk");
  const before = (await inside.boundingBox())!;
  const touch = await finger(page);
  await touch.press(await middle(card.locator(".ag-separate-plans-edge")));
  const lifted = page.locator(".ag-ghost-card").getByText("Bamboo grove walk");
  await expect(lifted).toBeVisible();
  const after = (await lifted.boundingBox())!;
  expect(Math.abs(after.y - before.y)).toBeLessThan(2);
  await touch.lift();
});

test("in the whole trip, a plan moves into free time or onto a day", async ({ page }) => {
  await open(page);
  let touch = await carry(page, "Morning coffee", ({ x, y }) => ({ x, y: y + 200 }));
  const gap = page.locator('[data-ag-day="2027-04-05"] .ag-gap').nth(2);
  await touch.slide(await middle(gap));
  await touch.lift();
  await expect(visit(page, "Morning coffee")).toHaveAccessibleName(/11:30 AM–12:30 PM/);
  await strip(page)
    .getByRole("button", { name: /Apr(il)? 6/ })
    .tap();
  touch = await carry(page, "Bamboo grove walk", (from) => from);
  await touch.slide(await middle(page.locator('[data-ag-header="2027-04-06"]')));
  await touch.lift();
  await expect.poll(async () => (await read(page)).dayIdeas.length).toBe(sampleTrip.dayIdeas.length + 1);
});

test("what comes next shows only during the trip, with the way there", async ({ page }) => {
  await open(page);
  await expect(visit(page, "Morning coffee")).toBeVisible();
  await expect(page.getByRole("button", { name: /^Next/ })).toHaveCount(0);
  // 11:50 in the morning in Kyoto, on the first day.
  await page.clock.setFixedTime(new Date("2027-04-05T02:50:00Z"));
  await page.reload();
  await page.getByRole("button", { name: /^Next.*Lunch at Nishiki Market/ }).tap();
  await expect(sheet(page).getByRole("link", { name: "Directions" }).first()).toHaveAttribute(
    "href",
    /google\.com\/maps.*Nishiki/,
  );
  await expect(sheet(page)).toContainText(/Later today.*Walk through Gion.*Tonight.*Hana House/s);
  await sheet(page).getByRole("button", { name: "Details" }).tap();
  await expect(line(page, "Day and time")).toContainText("12:30");
  await expect(sheet(page).getByRole("link", { name: "Directions" })).toBeVisible();
});

test("during the trip it opens on today", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2027-04-08T00:30:00Z"));
  await open(page);
  await expect(visit(page, "Philosopher’s Path")).toBeInViewport();
  await expect(visit(page, "Morning coffee")).not.toBeInViewport();
});

test("selecting plans moves nothing", async ({ page }) => {
  await open(page);
  const before = await middle(visit(page, "Kiyomizu-dera"));
  await button(page, "More").tap();
  await button(page, "Select").tap();
  await visit(page, "Kiyomizu-dera").tap();
  const actions = page.getByRole("group", { name: "Selection actions" });
  await expect(actions).toContainText("1 selected");
  expect(await middle(visit(page, "Kiyomizu-dera"))).toEqual(before);
  await actions.getByRole("button", { name: "Cancel" }).tap();
  await expect(actions).toBeHidden();
});

test("a trip with several travelers fits in the header", async ({ page }) => {
  const trip = copyTrip(sampleTrip);
  trip.title = "Kyoto in Spring with everyone from home";
  await open(page, trip);
  const header = page.getByRole("banner");
  await expect(header.getByRole("heading", { level: 1 })).toBeInViewport();
  await expect(button(page, "More")).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});

test("a tap opens a parent activity whose name is covered", async ({ page }) => {
  await open(page);
  await choose(page, "Three days");
  const parent = page.locator(`[data-ag-item="${exploreGion.id}"]`);
  await parent.getByRole("button", { name: "Details for Explore Gion" }).tap();
  await expect(sheet(page).getByRole("heading", { name: "Explore Gion" })).toBeVisible();
  await expect(sheet(page).getByText("Possible stop")).toBeVisible();
  await expect(parent.locator(".ag-parent-heading")).toBeHidden();
});

test("turning the phone keeps its layout, the view and the day", async ({ page }) => {
  await open(page);
  await choose(page, "Three days");
  await page.setViewportSize({ width: 750, height: 342 });
  await expect(button(page, "View: Three days")).toBeVisible();
  await expect(visit(page, "Morning coffee")).toBeInViewport();
  const tabs = (await page.getByRole("navigation", { name: "Trip sections" }).boundingBox())!;
  expect(tabs.width).toBeLessThan(80);
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(342);
  const touch = await carry(page, "Morning coffee", ({ x, y }) => ({ x: x + 213, y: y - 60 }));
  await touch.lift();
  await expect(day(page, "2027-04-06").getByRole("button", { name: /^Morning coffee,/ })).toBeVisible();
  await page.touchscreen.tap(500, 20);
  await visit(page, "Morning coffee").tap();
  await expect.poll(async () => await sheet(page).boundingBox()).toMatchObject({ x: 370, y: 0, height: 342 });
});

test("a tablet has the desktop layout", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 700 });
  await open(page);
  await expect(visit(page, "Morning coffee")).toBeVisible();
  await expect(button(page, "More")).toHaveCount(0);
});

test.describe("with a mouse", () => {
  test.use({ hasTouch: false, isMobile: false, viewport: { width: 1000, height: 420 } });
  test("a short window has the desktop layout", async ({ page }) => {
    await open(page);
    await expect(visit(page, "Morning coffee")).toBeVisible();
    await expect(button(page, "More")).toHaveCount(0);
  });
});

test("separate plans switch between the groups in every view", async ({ page }) => {
  await open(page, apart);
  await expect(visit(page, "Bamboo grove walk")).toBeAttached();
  const plans = page.getByRole("group", { name: "View plan on 2027-04-06" });
  await plans.getByRole("button", { name: "Maya" }).tap();
  await expect(visit(page, "Bamboo grove walk")).toHaveCount(0);
  await plans.getByRole("button", { name: "You" }).tap();
  await expect(visit(page, "Bamboo grove walk")).toBeVisible();
  for (const view of ["One day", "Three days"] as const) {
    await choose(page, view);
    await page.getByRole("button", { name: /^Separate plans for You/ }).tap();
    await visit(page, "Bamboo grove walk").tap({ trial: true });
    const menu = page.getByRole("button", { name: /^View plan on/ });
    if (view === "Three days") {
      const card = (await page.locator(".ag-separate-plans-frame").boundingBox())!;
      const { x, width } = (await menu.boundingBox())!;
      expect(x).toBeGreaterThanOrEqual(card.x);
      expect(x + width).toBeLessThanOrEqual(card.x + card.width);
      await menu.tap();
    }
    await plans.getByRole("button", { name: "Maya" }).tap();
    await expect(visit(page, "Bamboo grove walk")).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
    if (view === "Three days") await menu.tap();
    await button(page, "Close separate plans").tap();
    await expect(visit(page, "Bamboo grove walk")).toBeVisible();
  }
});

test("more separate plans than fit become a menu that stays on the screen", async ({ page }) => {
  await open(page, allApart("Maya", "Samantha", "Priyanka", "Leonardo", "Nora", "Katherine", "Ivy"));
  const menu = page.getByRole("button", { name: /^View plan on 2027-04-10/ });
  await menu.scrollIntoViewIfNeeded();
  await menu.tap();
  const choice = page
    .getByRole("group", { name: "View plan on 2027-04-10" })
    .getByRole("button", { name: "Ivy" });
  await expect(choice).toBeInViewport({ ratio: 1 });
  await choice.tap();
  await expect(menu).toHaveText("Ivy");
});

test("list buttons hold their icons at every width, also with a filter on", async ({ page }) => {
  await open(page);
  const tools = page.locator(".view-menu-button:visible, .view-tools:visible");
  const places = () =>
    tools.evaluateAll((all) => all.map((tool) => JSON.stringify(tool.getBoundingClientRect())));
  const sticksOut = () =>
    tools.evaluateAll((all) =>
      all
        .filter((tool) => {
          const box = tool.getBoundingClientRect();
          return [...tool.children].some((child) => {
            const inside = child.getBoundingClientRect();
            return inside.width > 0 && (inside.left < box.left || inside.right > box.right);
          });
        })
        .map((tool) => tool.getAttribute("aria-label")),
    );
  for (const list of ["Stays", "Activities"]) {
    await button(page, list).click();
    for (const width of [360, 375, 390]) {
      await page.setViewportSize({ width, height: 700 });
      expect(await sticksOut()).toEqual([]);
    }
    const before = await places();
    await menuButton(page, "Filter").click();
    await page.locator(".view-menu:popover-open").getByRole("checkbox").first().check();
    await page.keyboard.press("Escape");
    await expect(menuButton(page, "Filter")).toHaveAccessibleName("Filter · 1");
    expect(await sticksOut()).toEqual([]);
    expect(await places()).toEqual(before);
  }
});

test("with Everyone chosen, initials show whose plan it is without covering its name", async ({ page }) => {
  let trip = apart;
  for (const name of ["Pottery class", "Tofu tasting", "Silk workshop"]) {
    trip = plan(trip, name, "2027-04-06", "10:00", { endTime: "11:30" });
    trip.visits.at(-1)!.pathId = trip.separatePlans[0].paths[1]!.id;
  }
  await open(page, trip);
  await viewAs(page, "Everyone");
  for (const view of ["Whole trip", "One day"] as const) {
    if (view === "One day") await choose(page, view);
    for (const [name, initials] of [
      ["Bamboo grove walk", "A"],
      ["Pottery class", "M"],
    ] as const) {
      const shown = page.locator(".ag-event").filter({ hasText: name });
      const people = shown.locator(".avatar");
      await expect(people).toHaveText(initials);
      const title = (await shown.locator("[data-name]").boundingBox())!;
      const box = (await people.boundingBox())!;
      expect(box.y >= title.y + title.height || box.x >= title.x + title.width).toBe(true);
    }
  }
});

test("the grid for separate plans fits four of them, and changing it moves nothing", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page, allApart("Maya", "Samantha", "Leonardo"));
  await choose(page, "One day");
  await page.getByRole("navigation", { name: "Days" }).getByRole("button", { name: /10/ }).tap();
  await page.getByRole("button", { name: /^Separate plans for/ }).tap();
  await button(page, "Edit separate plans").tap();
  for (const name of ["Plan A", "Plan B", "Plan C", "Plan D"]) {
    const heading = sheet(page).locator(".view-menu-text", { hasText: name });
    await expect(heading).toBeInViewport({ ratio: 1 });
    expect(await heading.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  }
  const before = await sheet(page).boundingBox();
  await sheet(page).getByRole("radio", { name: "Maya, Plan A" }).tap();
  await expect(page.getByText(/^Plan B will go away/)).toBeVisible();
  expect(await sheet(page).boundingBox()).toEqual(before);
  await button(page, "Save changes").tap();
  await expect(sheet(page)).toHaveCount(0);
  expect((await read(page)).separatePlans[0].paths.map((p) => p.travelerIds)).toEqual([
    [me, idFor("Maya")],
    [idFor("Samantha")],
    [idFor("Leonardo")],
  ]);
});

test("on a phone, Whole trip stays midnight to midnight while day views use the 2 AM cutoff", async ({
  page,
}) => {
  const { timeZone } = sampleTrip;
  const flight = {
    id: newId(),
    type: "Flight" as const,
    route: { from: "SFO", to: "LAX" },
    time: {
      start: ticketEndpoint("2027-04-06", "00:20", timeZone),
      end: ticketEndpoint("2027-04-06", "01:45", timeZone),
    },
  };
  const trip: Trip = { ...sampleTrip, transport: [{ ...newRow(sampleTrip), legs: [flight] }] };
  await open(page, trip);
  await button(page, "More").tap();
  await button(page, "View settings").tap();
  await page.getByLabel("End", { exact: true }).selectOption({ label: "2:00 AM" });
  await page.keyboard.press("Escape");

  await expect(day(page, "2027-04-06").locator(".ag-event", { hasText: "SFO → LAX" })).toBeAttached();
  await expect(day(page, "2027-04-05").locator(".ag-event", { hasText: "SFO → LAX" })).toHaveCount(0);

  for (const view of ["Three days", "One day"] as const) {
    await choose(page, view);
    await expect(page.locator(".ag-tick").first()).toHaveText("2 AM");
    await expect(page.locator(".ag-earlier")).toContainText("12:20 AM");
    await expect(day(page, "2027-04-05").locator(".ag-event", { hasText: "SFO → LAX" })).toBeAttached();
  }
});

test("on a phone at default planning hours, a date-line flight past midnight keeps every day consistent", async ({
  page,
}) => {
  const trip = saveTransport(nightFlightHome(), undefined, [
    flight("YVR", "CAN", ["2027-03-04", "00:20", vancouver], ["2027-03-05", "05:35", "Asia/Shanghai"]),
  ]);
  await open(page, trip);

  await expect(day(page, "2027-03-04").locator(".ag-event", { hasText: "YVR → CAN" })).toBeAttached();
  await expect(day(page, "2027-03-03").locator(".ag-event", { hasText: "YVR → CAN" })).toHaveCount(0);

  await choose(page, "Three days");
  const ticks = page.locator(".ag-tick");
  await expect(ticks.first()).toHaveText("2 AM");
  await expect(ticks.nth(-2)).toContainText("12 AM");
  await expect(ticks.last()).toHaveText("1 AM");
  await expect(day(page, "2027-03-03").locator(".ag-event", { hasText: "Departs YVR" })).toBeAttached();
  const mar4 = day(page, "2027-03-04");
  const transit = mar4.locator(".ag-leg", { hasText: "In transit" });
  await transit.scrollIntoViewIfNeeded();
  const colBox = (await mar4.boundingBox())!;
  const cardBox = (await transit.boundingBox())!;
  expect(colBox.y + colBox.height - (cardBox.y + cardBox.height)).toBeLessThan(6);
  const earlierRow = page.locator(".ag-earlier");
  await expect(earlierRow).toContainText("12:20 AM");
  await expect(earlierRow).toContainText("5:35 AM");
});
