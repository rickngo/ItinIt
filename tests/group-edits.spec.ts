import { expect, type Page, type Locator } from "@playwright/test";
import { account, failNextSave, open, read, test, viewAs } from "./app";
import { rpc } from "./cloudFixture";
import { sampleTrip } from "../lib/sampleTrip";
import { agendaItems, emptyTrip, newId, newRow, makeRange, type Trip } from "../lib/model";
import { addTravelers, planSeparately } from "../lib/planning";

const btn = (p: Page | Locator, name: string) => p.getByRole("button", { name, exact: true });
const card = (p: Page, text: string) => p.locator("button.ag-event-title").filter({ hasText: text }).first();
const row = (p: Page, text: string) => p.locator(".activity-title").filter({ hasText: text });
const dialog = (p: Page) => p.locator("dialog[open]");
const monday = sampleTrip.startDate;
const [coffee, temple, lunch] = sampleTrip.visits;
const pottery = sampleTrip.visits.find((v) => v.bookings.length)!;
const visit = (trip: Trip, id: string) => agendaItems(trip).find((i) => i.id === id)!;

async function start(p: Page, t = sampleTrip) {
  await open(p, t);
  await expect(p.locator(".save-state")).toHaveText("Saved");
}
async function shift(p: Page, name: string, value = "15") {
  // A tab in the background draws once a second.
  await p.bringToFront();
  await card(p, name).click({ modifiers: ["Control"] });
  await btn(p, "Shift time").click();
  await dialog(p).getByLabel("Minutes").fill(value);
  await btn(dialog(p), "Apply changes").click();
  await expect(dialog(p)).toHaveCount(0);
}
function splitTrip() {
  const trip = addTravelers(
    sampleTrip,
    ["Alex", "Emi", "Leo"].map((name, i) => ({ ...newRow(sampleTrip, i ? name : "local-traveler"), name })),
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
  await d.getByText("More", { exact: true }).click();
  await d.getByLabel("Usual duration (min)").fill("45");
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
      regionId: saved.regions.find((r) => r.name === "North")!.id,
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
  expect(await read(p)).toEqual({ ...sampleTrip, travelers: expect.any(Array) });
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
  expect(visit(saved, temple.id)).toMatchObject({ conflict: true });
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
  await p.bringToFront();
  await btn(p, "Undo").click();
  await expect(btn(p, "Redo")).toBeEnabled();
  let trip = await read(p);
  expect(visit(trip, coffee.id).time).toBe("08:00");
  expect(visit(trip, temple.id).time).toBe("10:15");
  await btn(p, "Redo").click();
  await expect(btn(p, "Redo")).toBeDisabled();
  await other.bringToFront();
  await other.reload();
  await expect(btn(other, "Undo")).toBeDisabled();
  await shift(other, "Morning coffee", "5");
  await p.bringToFront();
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
  await failNextSave(p, "Storage full");
  await btn(d, "Apply changes").click();
  await expect(d.getByRole("alert")).toBeVisible();
  await expect(p.locator(".save-state")).toHaveText("Not saved");
  expect(await read(p)).toEqual({ ...sampleTrip, travelers: expect.any(Array) });
  await expect(d.getByLabel("Minutes")).toHaveValue("20");
  await d.getByLabel("Minutes").fill("-1");
  await expect(d.getByRole("alert")).toContainText("whole minutes");
  await d.getByLabel("Minutes").fill("20");
  await btn(d, "Apply changes").click();
  await expect(btn(p, "Select")).toBeFocused();
  await btn(p, "Undo").click();
  await expect(btn(p, "Redo")).toBeEnabled();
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
  await expect(btn(p, "Redo")).toBeEnabled();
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
  await viewAs(p, "Emi");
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
  const second = emptyTrip({ ...sampleTrip, id: newId(), title: "Second trip" });
  await rpc(account(p), "save_trip", second, null);
  await open(p);
  await expect(p.locator(".save-state")).toHaveText("Saved");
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
  await p.bringToFront();
  await btn(dialog(p), "Apply changes").click();
  await expect(dialog(p).getByRole("alert")).toContainText("Another traveler");
  await expect(btn(dialog(p), "Apply changes")).toBeDisabled();
  await btn(dialog(p), "Cancel").click();
  await expect(btn(p, "Undo")).toBeDisabled();
  expect(visit(await read(p), coffee.id).time).toBe("08:00");
  expect(visit(await read(p), temple.id).time).toBe("10:15");
});
