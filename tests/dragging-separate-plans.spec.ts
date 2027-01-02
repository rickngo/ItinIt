import { expect, type Locator, type Page } from "@playwright/test";
import { makeRange } from "../lib/model";
import { addTravelers, planSeparately, resizeSeparatePlans } from "../lib/planning";
import { sampleTrip } from "../lib/sampleTrip";
import { open, read, test } from "./app";
import { apart, lisbon } from "./trips";
import { idFor, me, traveler } from "./ids";

test.use({ reducedMotion: "reduce" });
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const visit = (page: Page, name: string) => page.locator(".ag-event").filter({ hasText: name });
const saved = (page: Page) => expect(page.locator(".save-state")).toHaveText("Saved");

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
  await choices.getByRole("combobox", { name: "Name" }).fill("Tea tasting");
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
