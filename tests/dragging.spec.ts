import { expect, type Locator, type Page } from "@playwright/test";
import { coverage } from "../lib/stays";
import { addDays, emptyTrip, makeRange, newRow, timedLegs } from "../lib/model";
import { addTravelers, planSeparately, resizeSeparatePlans, saveTransport } from "../lib/planning";
import { sampleTrip } from "../lib/sampleTrip";
import { hourTop, line, open, read, test, tick } from "./app";
import { apart, lisbon, exploreGion } from "./trips";
import { idFor, me, traveler } from "./ids";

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

  // Hold the save so the pending layout is visible even on fast devices.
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
  // A stay can't be dragged while an earlier change is still saving.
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

test("dragging an edge resizes a visit and a separate plan, and names what it overlaps", async ({ page }) => {
  const people = [traveler(sampleTrip, "Kai", me), traveler(sampleTrip, "Maya")];
  const trip = planSeparately(addTravelers(sampleTrip, people), {
    time: makeRange("2027-04-08", "16:00", "17:00", sampleTrip.timeZone),
    forId: me,
    joining: [me],
    guests: [],
    action: "fresh",
    choices: {},
    keepBookings: true,
  });
  await open(page, trip);
  const coffee = visit(page, "Morning coffee");
  const handle = button(page, "Resize Morning coffee");
  await button(page, "View settings").click();
  await page.getByLabel("Grid zoom").selectOption("Compact");
  await page.keyboard.press("Escape");
  const hour = (await page.locator(".ag-tick").first().boundingBox())!.height;
  const grip = (await handle.boundingBox())!;
  await page.mouse.move(grip.x + 10, grip.y + 3);
  await page.mouse.down();
  await page.mouse.move(grip.x + 10, grip.y + 3 + hour * 1.25, { steps: 8 });
  await expect(page.locator(".ag-feedback")).toHaveText(/8:00–10:15 AM.*Kiyomizu-dera.*15m/);
  await page.mouse.up();
  await button(page, "Keep overlap").click();
  await expect(coffee.locator(".ag-event-title")).toHaveAccessibleName(/10:15 AM.*Time conflict/);
  const first = (await coffee.boundingBox())!;
  const second = (await visit(page, "Kiyomizu-dera").boundingBox())!;
  expect(first.x + first.width).toBeLessThanOrEqual(second.x);

  const booked = button(page, "Resize Pottery studio visit");
  await booked.scrollIntoViewIfNeeded();
  const end = (await booked.boundingBox())!;
  await page.mouse.move(end.x + 10, end.y + 3);
  await page.mouse.down();
  await page.mouse.move(end.x + 10, end.y + 3 + hour, { steps: 8 });
  await expect(page.locator(".ag-feedback")).toContainText("Booked");
  await page.keyboard.press("Escape");
  await expect(page.locator(".ag-feedback")).toHaveCount(0);
  await page.mouse.up();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect((await booked.boundingBox())!.y).toBeCloseTo(end.y, 0);
  await page.mouse.move(end.x + 10, end.y + 3);
  await page.mouse.down();
  await page.mouse.move(end.x + 10, end.y + 3 + hour, { steps: 8 });
  await page.mouse.up();
  await page
    .getByRole("dialog", { name: "Move a booked visit?" })
    .getByRole("button", { name: "Cancel" })
    .click();

  const period = button(page, "Resize separate plans");
  await period.scrollIntoViewIfNeeded();
  const edge = (await period.boundingBox())!;
  await page.mouse.move(edge.x + 10, edge.y + 3);
  await page.mouse.down();
  await page.mouse.move(edge.x + 10, edge.y + 3 + hour, { steps: 8 });
  await page.mouse.up();
  await expect(page.getByRole("button", { name: /^Separate plans for.*6:00 PM/ }).first()).toBeVisible();
  await saved(page);
  await page.reload();
  await expect(coffee.locator(".ag-event-title")).toHaveAccessibleName(/10:15 AM.*Time conflict/);
  expect((await read(page)).separatePlans[0].time.end.instant).toBe(
    makeRange("2027-04-08", "16:00", "18:00", sampleTrip.timeZone).end.instant,
  );
});

test("separate plans move by their edge or free time, also while open, and carry what is inside", async ({
  page,
}) => {
  const [separatePlans] = apart.separatePlans;
  await open(page, resizeSeparatePlans(apart, separatePlans.id, "12:00"));
  const card = page.locator(".ag-separate-plans");
  await card.scrollIntoViewIfNeeded();
  const hour = (await page.locator(".ag-tick").first().boundingBox())!.height;
  const walk = visit(page, "Bamboo grove walk").locator(".ag-event-title");
  async function drag(from: { x: number; y: number }, hours: number) {
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(from.x + 4, from.y + 8, { steps: 3 });
    await page.mouse.move(from.x + 4, from.y + hour * hours, { steps: 8 });
  }
  let box = (await card.boundingBox())!;
  await drag({ x: box.x + 12, y: box.y + box.height - 20 }, 6);
  await expect(page.locator(".ag-proposal .ag-feedback")).toHaveText(/4:00–6:00 PM/);
  await page.mouse.up();
  const ask = page.getByRole("dialog", { name: "Move separate plans?" });
  await expect(ask).toContainText("Moves 1 visit with them.");
  await ask.getByRole("button", { name: "Move", exact: true }).click();
  await expect(walk).toHaveAccessibleName(/4:00–5:30 PM/);

  await page.getByRole("button", { name: /^Separate plans for/ }).click();
  await expect(page.getByText("Nothing planned")).toBeVisible();
  box = (await card.boundingBox())!;
  await drag({ x: box.x + box.width / 2, y: box.y + box.height - 16 }, 1);
  await page.mouse.up();
  await ask.getByRole("button", { name: "Move", exact: true }).click();
  await expect(walk).toHaveAccessibleName(/5:00–6:30 PM/);
  await saved(page);
  expect((await read(page)).separatePlans[0].time.start.instant).toBe(
    makeRange("2027-04-06", "17:00", "19:00", apart.timeZone).start.instant,
  );
});

const shownLines = (page: Page) =>
  page
    .locator(".ag-resize")
    .evaluateAll((handles) =>
      handles
        .filter((handle) => getComputedStyle(handle.firstElementChild!).opacity !== "0")
        .map((handle) => handle.getAttribute("aria-label")),
    );

test("separate plans show the same resize line as other cards, clear of the words in free time", async ({
  page,
}) => {
  await open(page, resizeSeparatePlans(apart, apart.separatePlans[0].id, "12:00"));
  const place = async (card: Locator, name: string) => {
    const box = (await card.boundingBox())!;
    const line = (await button(page, name).locator("span").boundingBox())!;
    return { center: line.x + line.width / 2 - box.x - box.width / 2, up: box.y + box.height - line.y };
  };
  const card = page.locator(".ag-separate-plans");
  await card.scrollIntoViewIfNeeded();
  const plans = await place(card, "Resize separate plans");
  expect(plans).toEqual(await place(visit(page, "Riverside soba"), "Resize Riverside soba"));
  const box = (await card.boundingBox())!;
  const middle = box.x + box.width / 2;
  await page.mouse.move(middle, box.y + box.height - plans.up - 5, { steps: 3 });
  await expect.poll(() => shownLines(page)).toEqual(["Resize separate plans"]);
  const choose = (await page.locator('.ag-gap[data-separate="true"] .ag-gap-choose').boundingBox())!;
  expect(choose.y + choose.height).toBeLessThanOrEqual(box.y + box.height - plans.up);
  await page.mouse.move(middle, box.y + 40, { steps: 3 });
  await expect.poll(() => shownLines(page)).toEqual(["Resize Bamboo grove walk"]);
});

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

test("a press on free time in separate plans adds an activity there, for that side only", async ({
  page,
}) => {
  const trip = lisbon("Friends in Lisbon");
  const friends = [traveler(trip, "Kai", me), traveler(trip, "Maya")];
  const separate = {
    time: makeRange("2027-05-05", "10:00", "16:00", trip.timeZone),
    forId: idFor("Maya"),
    joining: [idFor("Maya")],
    guests: [],
    action: "fresh" as const,
    choices: {},
    keepBookings: true,
  };
  await open(page, planSeparately(addTravelers(trip, friends), separate));
  const card = page.locator(".ag-separate-plans");
  await card.scrollIntoViewIfNeeded();
  await page.getByRole("button", { name: /^Separate plans for/ }).click();
  const box = (await card.boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  const choices = page.getByRole("group", { name: /^Choose activity for/ });
  await choices.getByRole("textbox", { name: "Name" }).fill("Tea tasting");
  await choices.getByRole("button", { name: "Quick item" }).click();
  await expect(visit(page, "Tea tasting")).toBeVisible();
  await saved(page);
  const { activities, visits, separatePlans } = await read(page);
  const activity = activities.find(({ name }) => name === "Tea tasting")!;
  const added = visits.find(({ plan }) => plan.kind === "activity" && plan.activityId === activity.id)!;
  const sides = separatePlans[0].paths.filter(({ id }) => id === added.pathId);
  expect(sides.map(({ travelerIds }) => travelerIds)).toEqual([[me]]);
});

test("an activity dragged out of separate plans asks before it is shared with everyone", async ({ page }) => {
  await open(page, apart);
  const walk = visit(page, "Bamboo grove walk");
  await walk.scrollIntoViewIfNeeded();
  const before = await walk.locator(".ag-event-title").getAttribute("aria-label");
  const ask = page.getByRole("dialog", { name: "Share Bamboo grove walk with everyone?" });
  const hour = (await page.locator(".ag-tick").first().boundingBox())!.height;
  async function drag() {
    const box = (await walk.boundingBox())!;
    const from = { x: box.x + box.width / 2, y: box.y + 14 };
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(from.x, from.y + 8, { steps: 3 });
    await page.mouse.move(from.x, from.y + hour * 6, { steps: 8 });
    await page.mouse.up();
  }
  await drag();
  await ask.getByRole("button", { name: "Cancel" }).click();
  expect(await walk.locator(".ag-event-title").getAttribute("aria-label")).toBe(before);
  await drag();
  await ask.getByRole("button", { name: "Share", exact: true }).click();
  await saved(page);
  const trip = await read(page);
  expect(trip.visits.filter((v) => v.pathId)).toEqual([]);
  await expect(page.getByRole("button", { name: "Undo", exact: true }).first()).toBeEnabled();
});
