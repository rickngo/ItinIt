import { expect, test, type Page, type Locator } from "@playwright/test";
import { sampleTrip } from "../lib/seed";
import {
  agendaItems,
  clockFields,
  decodeTrip,
  newRow,
  makeRange,
  validateTrip,
  type Trip,
} from "../lib/model";
import {
  addTravelers,
  changeSelection,
  editActivities,
  mergeEdit,
  personalEdit,
  reverseEdit,
  planSeparately,
  saveJourney,
  selectionScope,
} from "../lib/planning";
import { changeReview } from "../components/changeReview";

const btn = (p: Page | Locator, name: string) => p.getByRole("button", { name, exact: true });
const card = (p: Page, text: string) => p.locator("button.ag-event-title").filter({ hasText: text }).first();
const row = (p: Page, text: string) => p.locator(".activity-title").filter({ hasText: text });
const dialog = (p: Page) => p.locator("dialog[open]");
const monday = sampleTrip.startDate;
const [coffee, temple, lunch, walk] = sampleTrip.visits;
const pottery = sampleTrip.visits.find((v) => v.bookings.length)!;
const visit = (trip: Trip, id: string) => agendaItems(trip).find((i) => i.id === id)!;

async function start(p: Page, t = sampleTrip) {
  await p.addInitScript((value) => {
    if (!localStorage.getItem("itinit.trips.v2"))
      localStorage.setItem("itinit.trips.v2", JSON.stringify([value]));
  }, t);
  await p.goto("/");
  await expect(p.locator(".save-state")).toHaveText("Saved on this device");
}
async function read(p: Page) {
  return decodeTrip(await p.evaluate(() => JSON.parse(localStorage.getItem("itinit.trips.v2")!)[0]));
}
async function shift(p: Page, name: string, value = "15") {
  await card(p, name).click({ modifiers: ["Control"] });
  await btn(p, "Shift time").click();
  await dialog(p).getByLabel("Minutes").fill(value);
  await btn(dialog(p), "Apply changes").click();
  await expect(dialog(p)).toHaveCount(0);
}
function splitTrip() {
  const trip = addTravelers(
    sampleTrip,
    ["You", "Emi", "Leo"].map((name, i) => ({ ...newRow(sampleTrip, i ? name : "local-traveler"), name })),
  );
  return planSeparately(trip, {
    time: makeRange(monday, "09:30", "14:30", trip.timeZone),
    forId: "local-traveler",
    joining: ["local-traveler"],
    guests: [],
    action: "copy",
    choices: { [lunch.id]: "shared" },
    keepBookings: true,
  });
}

test("an outing and its selected child travel once, including untimed stops and reservations", () => {
  const t = structuredClone(sampleTrip);
  const v = t.visits[3];
  if (v.plan.kind !== "activity") throw Error();
  v.bookings = [{ activityId: v.plan.activityId, reference: "TEST" }];
  const ids = [v.id, "outing-gion", v.id];
  const next = changeSelection(t, ids, { kind: "shift", minutes: 45 });
  expect(visit(next, v.id)).toMatchObject({ time: "16:15", endTime: "17:45", ticketTime: v.time });
  expect(visit(next, "idea-matcha").time).toBeNull();
  const copy = changeSelection(t, ids, { kind: "duplicate", date: "2027-04-09" });
  const b = copy.blocks.at(-1)!;
  expect(copy.visits).toHaveLength(t.visits.length + 1);
  expect(copy.visits.at(-1)).toMatchObject({ plan: v.plan, regionBlockId: b.id, bookings: [] });
  expect(copy.dayIdeas.at(-1)?.placement).toEqual({ kind: "region", blockId: b.id });
  expect(() => changeSelection(t, [v.id], { kind: "shift", minutes: 90 })).toThrow(/outing/);
  const removed = changeSelection(t, ids, { kind: "remove" });
  expect(removed.blocks).toHaveLength(0);
  expect(removed.dayIdeas.some((i) => i.id === "idea-matcha")).toBe(false);
  expect(removed.activities).toEqual(t.activities);
  expect(changeReview(t, removed).bookings.join()).toContain("TEST");
});

test("split move and copy cover all paths once, reject escaping visits, and keep shared plans when dissolved", () => {
  const t = splitTrip();
  const split = t.splits[0];
  const ids = [split.id, temple.id, lunch.id];
  expect(selectionScope(t, ids).visits).toHaveLength(3);
  expect(() => changeSelection(t, [temple.id], { kind: "shift", minutes: -60 })).toThrow(/split window/);
  const moved = changeSelection(t, ids, { kind: "shift", minutes: 30 });
  for (const person of t.travelers) {
    const view = agendaItems(moved, person.id);
    expect(view.filter((i) => i.title === "Kiyomizu-dera")).toMatchObject([
      { time: "10:30", endTime: "12:00" },
    ]);
    expect(view.filter((i) => i.id === lunch.id)).toMatchObject([{ time: "13:00" }]);
  }
  const copy = changeSelection(t, ids, { kind: "duplicate", date: "2027-04-09" });
  expect(copy.splits).toHaveLength(2);
  expect(visit(copy, lunch.id).date).toBe(monday);
  expect(copy.visits.slice(0, t.visits.length)).toEqual(t.visits);
  expect(copy.visits).toHaveLength(t.visits.length + 3);
  expect(copy.splits[1].paths.flatMap((p) => p.visitIds)).not.toContain(temple.id);
  expect(() => changeSelection(t, [split.id], { kind: "duplicate", date: monday })).toThrow(
    /overlap another split/,
  );
  const dissolved = changeSelection(t, ids, { kind: "remove" });
  expect(dissolved.splits).toHaveLength(0);
  expect(dissolved.visits).toEqual(t.visits);
  validateTrip(dissolved);
});

test("booked transport and stays preserve original references, protect connections and omit tickets on copies", () => {
  const t = structuredClone(sampleTrip);
  const mode = t.activities.find((a) => a.kind === "transport")!;
  const connected = saveJourney(
    t,
    undefined,
    ["07:00", "08:30"].map((time, i) => ({
      id: "train" + i,
      mode,
      route: { from: i ? "Port" : "Station", to: i ? "River" : "Port" },
      date: monday,
      arrivalDate: monday,
      departureZone: t.timeZone,
      arrivalZone: t.timeZone,
      booked: !i,
      reference: "TEST",
      seat: "21",
      time: makeRange(monday, time, null, t.timeZone),
    })),
  );
  expect(() => changeSelection(connected, ["train0"], { kind: "shift", minutes: 60 })).toThrow(
    /River.*previous arrival/,
  );
  const ids = ["train0", "train1", t.stays[0].id];
  const moved = changeSelection(connected, ids, { kind: "move", date: "2027-04-06" });
  expect(visit(moved, "train0").ticketTime).toEqual(visit(connected, "train0").ticketTime);
  expect(moved.stays[0].bookings[0].reserved?.checkIn).toBe(monday);
  expect(changeReview(connected, moved).bookings).toHaveLength(2);
  expect(changeReview(connected, moved).connections.join()).toContain("30 min");
  const copy = changeSelection(connected, ids, { kind: "duplicate", date: "2027-04-06" });
  expect(copy.journeys.at(-1)?.legs).toHaveLength(2);
  expect(JSON.stringify(copy.journeys.at(-1))).not.toMatch(/seat|reservedRoute/);
  expect(copy.stays.at(-1)?.bookings).toEqual([]);
  expect(copy.visits.at(-2)?.bookings).toEqual([]);
  const removed = changeSelection(connected, ids, { kind: "remove" });
  expect(removed.journeys).toHaveLength(0);
  expect(removed.stays).toHaveLength(0);
});

test("history rebases only the writer’s intent and rejects stale reviews and new overlaps", () => {
  const ids = [coffee.id, temple.id];
  const next = changeSelection(sampleTrip, ids, { kind: "shift", minutes: 30 });
  const other = editActivities(sampleTrip, [sampleTrip.activities[0].id], { region: "Central" });
  const latest = mergeEdit(sampleTrip, other, sampleTrip);
  const saved = mergeEdit(sampleTrip, next, latest);
  const reversed = reverseEdit(personalEdit(sampleTrip, next)!, saved);
  expect(reversed.activities).toEqual(latest.activities);
  expect(visit(reversed, coffee.id).time).toBe("08:00");
  const concurrent = mergeEdit(
    saved,
    changeSelection(saved, [temple.id], { kind: "shift", minutes: 5 }),
    saved,
  );
  expect(() => reverseEdit(personalEdit(sampleTrip, next)!, concurrent)).toThrow(/another session/);
  const copied = changeSelection(sampleTrip, ids, { kind: "duplicate", date: "2027-04-10" });
  expect(() => mergeEdit(sampleTrip, copied, saved, ids)).toThrow(/another session/);
  const conflict = changeSelection(sampleTrip, [lunch.id], { kind: "shift", minutes: -45 });
  expect(() => mergeEdit(sampleTrip, next, mergeEdit(sampleTrip, conflict, sampleTrip))).toThrow(
    /another session/,
  );
});

test("bulk edits on sorted rows apply five fields once, preserve visits and support session recovery", async ({
  page: p,
}) => {
  await start(p);
  await btn(p, "Activities").click();
  await row(p, "Bamboo grove").click({ modifiers: ["Meta"] });
  await row(p, "Evening on").click({ modifiers: ["Shift"] });
  await expect(p.getByText("3 selected")).toBeVisible();
  await btn(p, "Edit activities").click();
  const d = dialog(p);
  await d.getByLabel("Category", { exact: true }).selectOption("food");
  await d.getByLabel("Subcategory", { exact: true }).selectOption("Café");
  await d
    .getByRole("textbox", { name: /^Region/ })
    .or(d.getByRole("combobox", { name: /^Region/ }))
    .fill("North");
  await d.getByRole("combobox", { name: /^Subregion/ }).fill("Park");
  await d.getByLabel(/Suggested duration/).fill("45");
  await btn(d, "Apply changes").click();
  await expect(d).toHaveCount(0);
  const saved = await read(p);
  expect(saved.visits).toEqual(sampleTrip.visits);
  const changed = saved.activities.filter((a) => a.suggestedDuration === 45);
  expect(changed).toHaveLength(3);
  for (const a of changed)
    expect(a).toMatchObject({
      kind: "food",
      subcategory: "Café",
      subRegion: "Park",
      regionId: saved.regions.at(-1)!.id,
    });
  await p.keyboard.press("Control+z");
  await expect(btn(p, "Redo")).toBeEnabled();
  const undone = await read(p);
  expect(undone.regions).toEqual(sampleTrip.regions);
  expect(undone.activities.filter((a) => a.suggestedDuration === 45)).toHaveLength(0);
  await p.keyboard.press("Control+Shift+z");
  await expect(btn(p, "Redo")).toBeDisabled();
  await p.reload();
  await expect(btn(p, "Undo")).toBeDisabled();
  expect((await read(p)).activities.filter((a) => a.suggestedDuration === 45)).toHaveLength(3);
});

test("keyboard selection, cancel, explicit booking review, one Undo and Redo for a group", async ({
  page: p,
}) => {
  await start(p);
  await btn(p, "Select").press("Enter");
  await card(p, "Morning coffee").press("Space");
  await card(p, "Pottery studio").press("Enter");
  await btn(p, "List").click();
  await expect(p.getByText("2 selected")).toBeVisible();
  await btn(p, "Shift time").click();
  const d = dialog(p);
  await expect(d).toContainText("Reserved for");
  await expect(btn(d, "Apply changes")).toBeDisabled();
  await btn(d, "Cancel").click();
  expect(await read(p)).toEqual(sampleTrip);
  await btn(p, "Shift time").click();
  await d.getByRole("checkbox").check();
  await d.getByLabel("Minutes").fill("45");
  await expect(d.getByRole("checkbox")).not.toBeChecked();
  await d.getByRole("checkbox").check();
  await btn(d, "Apply changes").click();
  await expect(d).toHaveCount(0);
  expect(visit(await read(p), coffee.id).time).toBe("08:45");
  expect(visit(await read(p), pottery.id)).toMatchObject({ time: "14:45", ticketTime: pottery.time });
  await btn(p, "Undo").click();
  await d.getByRole("checkbox").check();
  await btn(d, "Undo change").click();
  await expect(btn(p, "Redo")).toBeEnabled();
  expect(visit(await read(p), coffee.id).time).toBe("08:00");
  await btn(p, "Redo").click();
  await d.getByRole("checkbox").check();
  await btn(d, "Redo change").click();
  await expect(d).toHaveCount(0);
  expect(visit(await read(p), pottery.id).time).toBe("14:45");
});

test("intentional overlaps keep both plans, duplicate and remove leave the library alone", async ({
  page: p,
}) => {
  await start(p);
  await card(p, "Morning coffee").click({ modifiers: ["Control"] });
  await card(p, "Kiyomizu").click({ modifiers: ["Shift"] });
  await btn(p, "Move to day").click();
  const d = dialog(p);
  await expect(d).toContainText("Bamboo grove walk");
  await btn(d, "Keep overlap").click();
  await expect(d).toHaveCount(0);
  const saved = await read(p);
  expect(visit(saved, coffee.id).date).toBe("2027-04-06");
  expect(visit(saved, temple.id).conflict).toBe(true);
  expect(visit(saved, lunch.id).date).toBe(monday);
  await btn(p, "Undo").click();
  await expect(btn(p, "Redo")).toBeEnabled();
  await card(p, "Morning coffee").click({ modifiers: ["Control"] });
  await btn(p, "Duplicate").click();
  await d.getByLabel("First day of copies").fill("2027-04-09");
  await btn(d, "Duplicate plans").click();
  await expect(card(p, "Morning coffee")).toBeVisible();
  await expect(btn(p, "Redo")).toBeDisabled();
  await p
    .locator(".ag-event-title")
    .filter({ hasText: "Morning coffee" })
    .last()
    .click({ modifiers: ["Control"] });
  await btn(p, "Remove").click();
  await btn(d, "Remove from itinerary").click();
  await expect(d).toHaveCount(0);
  expect((await read(p)).activities).toEqual(sampleTrip.activities);
  expect((await read(p)).visits).toHaveLength(sampleTrip.visits.length);
});

test("two tabs preserve unrelated writes, protect a competing update and let the writer skip a blocked reversal", async ({
  page: p,
  context,
}) => {
  await start(p);
  const other = await context.newPage();
  await start(other);
  await shift(p, "Morning coffee");
  await shift(other, "Kiyomizu");
  await btn(p, "Undo").click();
  await expect(btn(p, "Redo")).toBeEnabled();
  let trip = await read(p);
  expect(visit(trip, coffee.id).time).toBe("08:00");
  expect(visit(trip, temple.id).time).toBe("10:15");
  await btn(p, "Redo").click();
  await expect(btn(p, "Redo")).toBeDisabled();
  await other.reload();
  await expect(btn(other, "Undo")).toBeDisabled();
  await shift(other, "Morning coffee", "5");
  await btn(p, "Undo").click();
  await expect(dialog(p)).toContainText("newer work");
  await btn(dialog(p), "Skip this step").click();
  await expect(btn(p, "Undo")).toBeDisabled();
  trip = await read(p);
  expect(visit(trip, coffee.id).time).toBe("08:20");
  expect(visit(trip, temple.id).time).toBe("10:15");
});

test("failed group edits keep inputs and selection. Retrying records a single undoable change", async ({
  page: p,
}) => {
  await start(p);
  await btn(p, "Select").click();
  await card(p, "Morning coffee").click();
  await card(p, "Kiyomizu").click();
  await btn(p, "Shift time").click();
  const d = dialog(p);
  await d.getByLabel("Minutes").fill("20");
  await p.evaluate(() => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, data) {
      if (key === "itinit.trips.v2") {
        Storage.prototype.setItem = write;
        throw new DOMException("quota", "QuotaExceededError");
      }
      write.call(this, key, data);
    };
  });
  await btn(d, "Apply changes").click();
  await expect(d.getByRole("alert")).toBeVisible();
  await expect(p.locator(".save-state")).toHaveText("Not saved");
  expect(await read(p)).toEqual(sampleTrip);
  await expect(d.getByLabel("Minutes")).toHaveValue("20");
  await d.getByLabel("Minutes").fill("-1");
  await expect(d.getByRole("alert")).toContainText("whole minutes");
  await d.getByLabel("Minutes").fill("20");
  await btn(d, "Apply changes").click();
  await expect(btn(p, "Select")).toBeFocused();
  await btn(p, "Undo").click();
  await expect(btn(p, "Undo")).toBeDisabled();
  expect(visit(await read(p), coffee.id).time).toBe("08:00");
  expect(visit(await read(p), temple.id).time).toBe("10:00");
});

test("repeated edits unwind in order and keyboard shortcuts leave text entry alone", async ({ page: p }) => {
  await start(p);
  await shift(p, "Morning coffee");
  await shift(p, "Morning coffee");
  await btn(p, "Activities").click();
  const search = p.getByLabel("Search activities", { exact: true });
  await search.pressSequentially("river");
  await search.press("Control+z");
  expect(visit(await read(p), coffee.id).time).toBe("08:30");
  await btn(p, "Undo").click();
  await expect(btn(p, "Redo")).toBeEnabled();
  expect(visit(await read(p), coffee.id).time).toBe("08:15");
  await btn(p, "Undo").click();
  await expect(btn(p, "Undo")).toBeDisabled();
  await expect.poll(async () => visit(await read(p), coffee.id).time).toBe("08:00");
  await p.keyboard.press("Meta+Shift+z");
  await expect(btn(p, "Undo")).toBeEnabled();
  await p.keyboard.press("Control+y");
  await expect(btn(p, "Redo")).toBeDisabled();
  await expect.poll(async () => visit(await read(p), coffee.id).time).toBe("08:30");
});

test("split selection protects hidden paths and restores every visit with one Undo", async ({ page: p }) => {
  const t = splitTrip();
  await start(p, t);
  await btn(p, "Select").click();
  await p.locator(".ag-plan-header button").first().click();
  await card(p, "Kiyomizu").click();
  await btn(p, "Shift time").click();
  await expect(dialog(p)).toContainText("Includes every path");
  await expect(dialog(p)).toContainText("Emi");
  await btn(dialog(p), "Apply changes").click();
  await expect(dialog(p)).toHaveCount(0);
  for (const person of t.travelers)
    expect(agendaItems(await read(p), person.id).filter((v) => v.title === "Kiyomizu-dera")).toMatchObject([
      { time: "10:30" },
    ]);
  await p.getByLabel("Viewing itinerary").selectOption("Emi");
  await btn(p, "Undo").click();
  await expect(btn(p, "Redo")).toBeEnabled();
  expect(visit(await read(p), temple.id).time).toBe("10:00");
});

test("phone selection works by touch, limits bulk edits to visible cards and keeps long names readable", async ({
  browser,
  baseURL,
}) => {
  const p = await browser.newPage({ baseURL, hasTouch: true, viewport: { width: 390, height: 844 } });
  try {
    const t = structuredClone(sampleTrip);
    t.activities[0].name = "Morning coffee near the ceramics studio " + "Kyoto".repeat(16);
    await start(p, t);
    await btn(p, "Select").tap();
    await card(p, "Morning coffee").tap();
    await card(p, "Kiyomizu").tap();
    await btn(p, "Shift time").tap();
    const d = dialog(p);
    expect(await d.evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThan(2);
    await btn(d, "Cancel").tap();
    await btn(p, "Activities").tap();
    await btn(p, "Card view").tap();
    await btn(p, "Select").tap();
    await btn(p, "Select all shown").tap();
    await p.getByLabel("Search activities", { exact: true }).fill("Bamboo");
    await expect(p.getByText("1 selected")).toBeVisible();
    await btn(p, "Edit activities").tap();
    await d.getByText("Clear region", { exact: true }).tap();
    await expect(d.getByLabel("Region", { exact: true })).toBeDisabled();
    await btn(d, "Apply changes").tap();
    await expect(d).toHaveCount(0);
    const after = await read(p);
    expect(after.activities.filter((a) => a.revision > 1)).toMatchObject([
      { name: "Bamboo grove walk", regionId: null },
    ]);
  } finally {
    await p.close();
  }
});

test("history follows the trip, excludes failed writes, and starts empty after reload", async ({
  page: p,
}) => {
  await p.addInitScript((t) => {
    if (!localStorage.getItem("itinit.trips.v2"))
      localStorage.setItem(
        "itinit.trips.v2",
        JSON.stringify([
          t,
          {
            ...t,
            id: "second",
            title: "Second trip",
            visits: [],
            activities: [],
            blocks: [],
            dayIdeas: [],
            stays: [],
            regions: [],
          },
        ]),
      );
  }, sampleTrip);
  await p.goto("/");
  await expect(p.locator(".save-state")).toHaveText("Saved on this device");
  await shift(p, "Morning coffee");
  await btn(p, sampleTrip.title + " · My trips").click();
  await dialog(p).getByText("Second trip").click();
  await expect(btn(p, "Undo")).toBeDisabled();
  await btn(p, "Second trip · My trips").click();
  await dialog(p).getByText(sampleTrip.title).click();
  await expect(btn(p, "Undo")).toBeEnabled();
  await p.reload();
  await expect(btn(p, "Undo")).toBeDisabled();
  await expect(card(p, "Morning coffee")).toContainText("8:15");
});

test("another tab editing a selection during review stops the whole change", async ({ page: p, context }) => {
  await start(p);
  await btn(p, "Select").click();
  await card(p, "Morning coffee").click();
  await card(p, "Kiyomizu").click();
  await btn(p, "Shift time").click();
  const other = await context.newPage();
  await start(other);
  await shift(other, "Kiyomizu");
  await btn(dialog(p), "Apply changes").click();
  await expect(dialog(p).getByRole("alert")).toContainText("Another traveler");
  await expect(btn(dialog(p), "Apply changes")).toBeDisabled();
  await btn(dialog(p), "Cancel").click();
  await expect(btn(p, "Undo")).toBeDisabled();
  expect(visit(await read(p), coffee.id).time).toBe("08:00");
  expect(visit(await read(p), temple.id).time).toBe("10:15");
});

test("bulk activity changes keep custom categories and clear only explicit fields", () => {
  const t = structuredClone(sampleTrip);
  t.categories.push({ ...newRow(t, "local"), name: "Local favorites" });
  const ids = t.activities.slice(0, 3).map((a) => a.id);
  const next = editActivities(t, ids, { customCategory: "local", subRegion: "Central", duration: 90 });
  const cleared = editActivities(next, ids, { duration: null, region: "", subRegion: "", subcategory: "" });
  expect(cleared.visits).toEqual(t.visits);
  for (const a of cleared.activities.slice(0, 3)) {
    expect(a.categoryIds).toEqual(["local"]);
    expect(a.regionId).toBeNull();
    expect(a.subcategory).toBeUndefined();
    expect(a.suggestedDuration).toBeUndefined();
    expect(a.subRegion).toBeUndefined();
  }
  expect(() => editActivities(t, ids, { duration: 0 })).toThrow(/whole minutes/);
  expect(() => editActivities(t, [...ids, t.stays[0].activityId], { duration: 65 })).toThrow(
    /saved activities/,
  );
});
