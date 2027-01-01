import { expect, type Page } from "@playwright/test";
import { coverage } from "../lib/stays";
import { addDays, clockFields, emptyTrip, makeRange, newRow, timedLegs } from "../lib/model";
import { planSeparately, saveTransport } from "../lib/planning";
import { sampleTrip } from "../lib/sampleTrip";
import { hourTop, line, open, read, test, tick } from "./app";
import { apart, exploreGion } from "./trips";
import { idFor } from "./ids";

test.use({ reducedMotion: "reduce" });
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const day = (page: Page, date = "2027-04-05") => page.locator(`[data-ag-day="${date}"]`);
const visit = (page: Page, name: string) => page.locator(".ag-event").filter({ hasText: name });
const grid = (page: Page) => page.getByLabel("Scroll through trip days and hours");
const idea = (page: Page, name: string) => page.locator("aside .idea-card").filter({ hasText: name });
const saved = (page: Page) => expect(page.locator(".save-state")).toHaveText("Saved");

test("a drop leaves the calendar where it is, also while it is being saved", async ({ page }) => {
  await open(page);
  const board = grid(page);
  await expect(button(page, "Next day")).toBeEnabled();
  await board.evaluate((el) => {
    el.scrollLeft = 45;
  });
  const position = await board.evaluate((el) => el.scrollLeft);
  expect(position).toBe(45);
  const frame = () =>
    board.evaluate((el) => {
      const { x, y, width, height } = el.getBoundingClientRect();
      return { x, y, width, height };
    });
  const initialFrame = await frame();

  const name = "Kyoto Railway Museum";
  const source = page.locator("aside .idea-card").filter({ hasText: name });
  await source.dragTo(day(page, "2027-04-06"), {
    sourcePosition: { x: 10, y: 6 },
    targetPosition: { x: 95, y: 22 },
  });
  const scheduled = day(page, "2027-04-06").locator(".ag-event").filter({ hasText: name });
  await expect(scheduled).toBeVisible();
  expect(await board.evaluate((el) => el.scrollLeft)).toBe(position);
  expect(await frame()).toEqual(initialFrame);
  const feedback = page.locator(".saved-feedback");
  await expect(feedback).toContainText(/Kyoto Railway Museum.*Apr 6/);

  const addButton = page.locator('[data-ag-header="2027-04-08"] .ag-add');
  const banner = () => page.locator(".trip-art").boundingBox();
  const initialBanner = await banner();
  await addButton.evaluate((el) => el.setAttribute("data-test-original", ""));
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(
    "**/api/trips",
    async (route) => {
      await held;
      await route.continue();
    },
    { times: 1 },
  );
  try {
    await scheduled.dragTo(day(page, "2027-04-08"), {
      sourcePosition: { x: 12, y: 8 },
      targetPosition: { x: 95, y: 22 },
    });
    await expect(page.locator(".save-state")).toContainText("Saving…");
    await expect(day(page, "2027-04-08").locator(".ag-event").filter({ hasText: name })).toBeVisible();
    await expect(scheduled).toHaveCount(0);
    await expect(addButton).toHaveAttribute("data-test-original", "");
    expect(await frame()).toEqual(initialFrame);
    expect(await banner()).toEqual(initialBanner);
  } finally {
    release();
  }
  await expect(day(page, "2027-04-08").locator(".ag-event").filter({ hasText: name })).toBeVisible();
  await expect(scheduled).toHaveCount(0);
  await expect(feedback).toContainText(/Kyoto Railway Museum.*Apr 8/);
  expect(await board.evaluate((el) => el.scrollLeft)).toBe(position);
  expect(await frame()).toEqual(initialFrame);
  await page.reload();
  await expect(day(page, "2027-04-08").locator(".ag-event").filter({ hasText: name })).toBeVisible();
});

test("holding a drag near an edge scrolls, faster closer to it, and stops elsewhere", async ({ page }) => {
  await open(page, { ...sampleTrip, endDate: "2027-04-14" });
  const board = grid(page);
  await expect(button(page, "Next day")).toBeEnabled();
  const scrollLeft = () => board.evaluate((el) => el.scrollLeft);
  const { left, right } = await board.evaluate((el) => ({
    left: el.getBoundingClientRect().left + el.querySelector(".ag-pager")!.clientWidth,
    right: el.getBoundingClientRect().left + el.clientWidth,
  }));
  const source = (await page
    .locator("aside .idea-card")
    .filter({ hasText: "Kyoto Railway Museum" })
    .boundingBox())!;
  const y = (await tick(page, "7 AM").boundingBox())!.y + 25;
  const aim = async (x: number) => {
    await page.mouse.move(x, y, { steps: 4 });
    await page.mouse.move(x + 1, y);
  };
  const travel = async (x: number) => {
    await aim(x);
    const before = await scrollLeft();
    await page.waitForTimeout(240);
    return (await scrollLeft()) - before;
  };

  await page.mouse.move(source.x + 10, source.y + 6);
  await page.mouse.down();
  await page.mouse.move(source.x + 25, source.y + 6, { steps: 3 });
  const slower = await travel(right - 59);
  const faster = await travel(right - 20);
  expect(slower).toBeGreaterThan(5);
  expect(faster).toBeGreaterThan(slower * 2);
  expect(await travel(left + 30)).toBeLessThan(-15);
  expect(await travel((left + right) / 2)).toBe(0);

  await aim(right - 20);
  await expect(button(page, "Next day")).toBeDisabled({ timeout: 8000 });
  await aim(right - 21);
  const beforeDrop = await scrollLeft();
  await page.mouse.up();
  await expect(
    day(page, "2027-04-14").locator(".ag-event").filter({ hasText: "Kyoto Railway Museum" }),
  ).toBeVisible();
  expect(Math.abs((await scrollLeft()) - beforeDrop)).toBeLessThanOrEqual(4);
});

test("a drag near an edge scrolls just as fast when the page draws slowly", async ({ page }) => {
  await open(page, { ...sampleTrip, endDate: "2027-04-14" });
  const board = grid(page);
  const right = await board.evaluate((el) => el.getBoundingClientRect().left + el.clientWidth);
  const y = (await tick(page, "7 AM").boundingBox())!.y + 25;
  await page.evaluate(() => {
    const drawSlowly = () => {
      const start = performance.now();
      while (performance.now() - start < 70);
      requestAnimationFrame(drawSlowly);
    };
    requestAnimationFrame(drawSlowly);
  });
  await page.locator("aside .idea-card").filter({ hasText: "Kyoto Railway Museum" }).hover();
  await page.mouse.down();
  await page.mouse.move(right - 40, y, { steps: 4 });
  await expect.poll(() => board.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0);
  const speed = await board.evaluate(async (el) => {
    const frame = () => new Promise<number>((next) => requestAnimationFrame(next));
    const [began, from] = [await frame(), el.scrollLeft];
    let now = began;
    while (now - began < 500) now = await frame();
    return ((el.scrollLeft - from) / (now - began)) * 1000;
  });
  await page.mouse.up();
  expect(speed).toBeGreaterThan(300);
  expect(speed).toBeLessThan(400);
});

test("a plan goes into closed Anytime, back out to a time and into a parent activity", async ({ page }) => {
  await open(page);
  const cells = page.locator(".ag-anytime .ag-strip-cell");
  const coffee = visit(page, "Morning coffee");
  const id = (await coffee.getAttribute("data-ag-item"))!;
  await button(page, "Anytime").click();
  await coffee.hover();
  await page.mouse.down();
  await cells.nth(1).hover();
  await cells.nth(1).hover();
  await expect(cells.nth(1)).toHaveAttribute("data-drop", "true");
  await expect(page.locator('.ag-strip-cell[data-drop="true"], .ag-column.ag-over')).toHaveCount(1);
  await page.mouse.up();
  await expect(page.locator('.ag-strip-cell[data-drop="true"]')).toHaveCount(0);
  await expect(button(page, "Anytime")).toHaveAttribute("aria-expanded", "true");
  const chip = cells.nth(1).locator(`[data-ag-item="${id}"]`);
  await expect(chip).toHaveText("Morning coffee");
  await expect(coffee).toHaveCount(0);

  await saved(page);
  await chip.dragTo(day(page, "2027-04-08"), {
    targetPosition: { x: 60, y: (await hourTop(page, "7 AM")) + 20 },
  });
  await expect(coffee.locator(".ag-event-title")).toHaveAccessibleName(/7:00–8:00 AM/);
  await expect(coffee).toHaveAttribute("data-ag-item", id);

  await saved(page);
  const parent = page.locator(`[data-ag-item="${exploreGion.id}"]`);
  await parent.scrollIntoViewIfNeeded();
  const box = (await parent.boundingBox())!;
  const museum = idea(page, "Kyoto Railway Museum");
  const from = (await museum.boundingBox())!;
  await page.mouse.move(from.x + 10, from.y + 6);
  await page.mouse.down();
  await page.mouse.move(from.x + 25, from.y + 6, { steps: 3 });
  await page.mouse.move(box.x + box.width / 2, box.y + box.height - 20, { steps: 8 });
  await page.mouse.move(box.x + box.width / 2 + 1, box.y + box.height - 20);
  await page.mouse.up();
  await expect
    .poll(async () => {
      const trip = await read(page);
      const museum = trip.activities.find((a) => a.name === "Kyoto Railway Museum")!.id;
      const inside = trip.visits.filter((v) => v.parentId === exploreGion.id);
      return inside.some((v) => v.plan.kind === "activity" && v.plan.activityId === museum);
    })
    .toBe(true);
});

test("a parent activity never goes inside another, and none lights up for it", async ({ page }) => {
  const trip = structuredClone(sampleTrip);
  const temple = trip.activities.find((activity) => activity.name === "Kiyomizu-dera")!.id;
  const second = trip.visits.find(({ plan }) => plan.kind === "activity" && plan.activityId === temple)!;
  second.holds = true;
  await open(page, trip);
  const parent = page.locator(`[data-ag-item="${exploreGion.id}"]`);
  const other = page.locator(`[data-ag-item="${second.id}"]`);
  await parent.scrollIntoViewIfNeeded();
  const from = (await other.boundingBox())!;
  const to = (await parent.boundingBox())!;
  await page.mouse.move(from.x + 60, from.y + 12);
  await page.mouse.down();
  await page.mouse.move(from.x + 75, from.y + 14, { steps: 3 });
  await page.mouse.move(to.x + 60, to.y + to.height - 15, { steps: 8 });
  await page.mouse.move(to.x + 61, to.y + to.height - 15);
  await expect(day(page, "2027-04-05")).toHaveClass(/ag-over/);
  await expect(parent).not.toHaveClass(/ag-over/);
  await page.mouse.up();
  await button(page, "Keep overlap").click();
  await saved(page);
  const moved = (await read(page)).visits.find((visit) => visit.id === second.id)!;
  expect(moved.time.start.instant).not.toBe(second.time.start.instant);
  expect(moved.parentId).toBeUndefined();
});

test("a place to stay is dropped on its first night, and both of its ends can be dragged", async ({
  page,
}) => {
  await open(page, { ...sampleTrip, stays: [] });
  await button(page, "Stays").click();
  const edit = page.locator(".add-window");
  const night = (n: number) => page.locator(`[data-night="${addDays(sampleTrip.startDate, n)}"]`);
  await idea(page, "Hana House")
    .or(page.locator(".full .idea-card").filter({ hasText: "Hana House" }))
    .filter({ visible: true })
    .dragTo(night(0));
  await edit.getByLabel("Checkout").fill("2027-04-07");
  await edit.getByRole("button", { name: "Add stay" }).click();
  await saved(page);
  await night(0).getByRole("button").dragTo(night(2));
  const planned = async () => (await read(page)).stays.map((stay) => [stay.checkIn, stay.checkOut]);
  await expect.poll(planned).toEqual([["2027-04-07", "2027-04-09"]]);
  await night(2).locator(".start").dragTo(night(1));
  await expect.poll(planned).toEqual([["2027-04-06", "2027-04-09"]]);
  await night(3).locator(".end").dragTo(night(2));
  await expect.poll(planned).toEqual([["2027-04-06", "2027-04-08"]]);
});

test("a booked stay dragged on the calendar asks first, and keeps its reservation", async ({ page }) => {
  await open(page);
  const first = page.locator('[data-ag-overnight="2027-04-05"]');
  const next = page.locator('[data-ag-overnight="2027-04-06"]');
  const checkIn = first.getByRole("button", { name: "Check in Hana House" });
  const review = page.getByRole("dialog", { name: "Change a booked stay?" });
  await checkIn.dragTo(next);
  await expect(review).toContainText(/Hana House.*Current plan.*Apr 5.*Apr 10.*New plan.*Apr 6.*Apr 11/);
  await review.getByRole("button", { name: "Cancel" }).click();
  await expect(checkIn).toBeVisible();
  await checkIn.dragTo(next);
  await review.getByRole("button", { name: "Confirm move" }).click();
  await expect(first.getByRole("button", { name: "Add stay" })).toBeVisible();
  await page.reload();
  await expect(next.getByRole("button", { name: "Check in Hana House" })).toHaveAccessibleDescription(
    /Check booking · Booked for Apr 5 – Apr 10/,
  );
  await next.getByRole("button", { name: "Check in Hana House" }).click();
  await expect(line(page, "Dates")).toContainText("Apr 11");
});

test("a route saved without times lands once when dropped, with its details", async ({ page }) => {
  const trip = emptyTrip({ ...sampleTrip, id: idFor("fictional"), title: "Tokyo connections" });
  const mode = {
    ...newRow(trip, idFor("rail")),
    kind: "transport",
    name: "Train",
    subcategory: "Train",
  } as const;
  const { timeZone, startDate: date } = trip;
  await open(
    page,
    saveTransport(trip, undefined, [
      {
        id: idFor("leg"),
        mode,
        route: { from: "Tokyo", to: "Kyoto" },
        date,
        arrivalDate: date,
        departureZone: timeZone,
        arrivalZone: timeZone,
        booked: false,
        service: "Test 21",
      },
    ]),
  );
  const before = await read(page);
  expect(coverage(before)[0].status).toBe("No stay yet");
  await page.getByLabel("Library type").selectOption("transport");
  const route = page.getByRole("button", { name: /Tokyo → Kyoto/ });
  const tuesday = day(page, "2027-04-06");
  await route.dragTo(tuesday, { targetPosition: { x: 40, y: (await hourTop(page, "7 AM")) + 20 } });
  const window = page.locator(".detail-window");
  await expect(window.getByLabel("Day", { exact: true })).toHaveValue("2027-04-06");
  await expect(window.getByLabel("Depart", { exact: true })).toHaveValue("07:15");
  await window.getByRole("button", { name: "Done" }).click();
  await expect(tuesday.getByRole("button", { name: /Tokyo → Kyoto/ })).toHaveCount(1);
  const after = await read(page);
  expect(timedLegs(after).map((l) => l.id)).toEqual(before.transport[0].legs.map((l) => l.id));
  expect(after.transport).toHaveLength(1);
  expect(JSON.stringify(after.transport)).toContain("Test 21");
});

const shownLines = (page: Page) =>
  page
    .locator(".ag-resize")
    .evaluateAll((handles) =>
      handles
        .filter((handle) => getComputedStyle(handle.firstElementChild!).opacity !== "0")
        .map((handle) => handle.getAttribute("aria-label")),
    );

test("where cards end together, the lowest cursor resizes the outer one and a higher one the card inside", async ({
  page,
}) => {
  const time = makeRange("2027-04-05", "15:00", "18:00", apart.timeZone);
  const trip = planSeparately(
    {
      ...apart,
      separatePlans: [],
      visits: apart.visits.map(({ pathId: _, ...v }) =>
        v.parentId === exploreGion.id ? { ...v, time: { ...v.time, end: time.end } } : v,
      ),
    },
    {
      time,
      forId: idFor("Maya"),
      joining: [idFor("Maya")],
      guests: [],
      action: "fresh",
      choices: {},
      keepBookings: true,
    },
  );
  await open(page, trip);
  const walk = page.locator(".ag-region-visit").filter({ hasText: "Walk through Gion" });
  await walk.scrollIntoViewIfNeeded();
  const box = (await walk.boundingBox())!;
  const plans = (await page.locator(".ag-separate-plans").boundingBox())!;
  const parent = (await page.locator(`[data-ag-item="${exploreGion.id}"]`).boundingBox())!;
  expect([parent.y, parent.height]).toEqual([plans.y, plans.height]);
  const x = box.x + box.width / 2 - 8;
  const bottom = box.y + box.height;
  for (const [up, name] of [
    [30, "Resize Walk through Gion"],
    [18, "Resize Walk through Gion"],
    [9, "Resize Explore Gion"],
    [1, "Resize separate plans"],
  ] as const) {
    await page.mouse.move(x, bottom - up, { steps: 3 });
    await expect.poll(() => shownLines(page)).toEqual([name]);
    if (up < 30) await expect(page.locator(".ag-resize:hover")).toHaveAccessibleName(name);
  }
});

test("a parent activity made longer by a visit inside can still be resized, and never ends before that visit", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1100 });
  const hours = makeRange("2027-04-05", "15:00", "17:00", sampleTrip.timeZone);
  await open(page, {
    ...sampleTrip,
    separatePlans: [],
    visits: sampleTrip.visits.map(({ pathId: _, ...v }) =>
      v.id === exploreGion.id || v.parentId === exploreGion.id ? { ...v, time: hours } : v,
    ),
  });
  const parent = page.locator(`[data-ag-item="${exploreGion.id}"]`);
  const visit = page.locator(".ag-region-visit").filter({ hasText: "Walk through Gion" });
  await visit.scrollIntoViewIfNeeded();
  const hour = (await hourTop(page, "5 PM")) - (await hourTop(page, "4 PM"));
  const pull = async (up: number, hours: number) => {
    const { x, y, width, height } = (await parent.boundingBox())!;
    const [middle, bottom] = [x + width / 2, y + height];
    await page.mouse.move(middle, bottom + 30);
    await page.mouse.move(middle, bottom - up, { steps: 6 });
    await page.mouse.down();
    await page.mouse.move(middle, bottom - up + hours * hour, { steps: 6 });
    await page.mouse.up();
    await saved(page);
  };
  const inside = sampleTrip.visits.find((v) => v.parentId === exploreGion.id)!.id;
  const ends = async () => {
    const { visits } = await read(page);
    return [exploreGion.id, inside].map((id) => clockFields(visits.find((v) => v.id === id)!.time).endTime);
  };
  await pull(12, 1);
  await expect(visit).toContainText("3:00–6:00 PM");
  const { y, height } = (await parent.boundingBox())!;
  const free = page
    .locator(".ag-gap")
    .filter({ has: page.getByRole("button", { name: /^Choose activity on .* at 6:00 PM/ }) })
    .first();
  expect((await free.boundingBox())!.y).toBeGreaterThanOrEqual(y + height - 1);
  await pull(3, 1);
  await expect.poll(ends).toEqual(["19:00", "18:00"]);
  await pull(3, -3);
  await expect.poll(ends).toEqual(["18:00", "18:00"]);
});

for (const name of ["Add transport", "Plan separately"])
  test(`dragging ${name} near an edge scrolls the calendar too`, async ({ page }) => {
    await open(page, { ...sampleTrip, endDate: "2027-04-14" });
    const board = grid(page);
    const right = await board.evaluate((el) => el.getBoundingClientRect().left + el.clientWidth);
    const y = (await tick(page, "7 AM").boundingBox())!.y + 25;
    await button(page, name).first().hover();
    await page.mouse.down();
    await page.mouse.move(right - 200, y, { steps: 4 });
    await page.mouse.move(right - 20, y, { steps: 4 });
    await expect.poll(() => board.evaluate((el) => el.scrollLeft)).toBeGreaterThan(50);
    await page.keyboard.press("Escape");
    await page.mouse.up();
  });
