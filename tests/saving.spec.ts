import { expect, type Page } from "@playwright/test";
import { agendaItems, newRow } from "../lib/model";
import { sampleTrip } from "../lib/sampleTrip";
import { account, open, read, row, test, tripId } from "./app";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const day = (page: Page, date: string) => page.locator(`[data-ag-day="${date}"]`);
const card = (page: Page, date: string, name: string) =>
  day(page, date).locator(".ag-event-title").filter({ hasText: name });
const panel = (page: Page) => page.locator(".activity-panel:not([hidden])");
const alert = (page: Page) => page.getByRole("main").getByRole("alert");
const status = (page: Page) => page.locator(".save-state");
const coffee = agendaItems(sampleTrip).find((i) => i.title === "Morning coffee")!;
const monday = "2027-04-05",
  wednesday = "2027-04-07",
  thursday = "2027-04-08";
const placed = async (page: Page) => agendaItems(await read(page)).find((i) => i.id === coffee.id)!;

/** Keep saves waiting. `answer` lets them through in turn, or fails the first of them. */
async function holdSaves(page: Page) {
  let answer = (_: "save" | "fail") => {};
  const held = new Promise<"save" | "fail">((resolve) => (answer = resolve));
  let sent = 0;
  await page.route("**/api/trips", async (route) => {
    const first = !sent++;
    if ((await held) === "fail" && first)
      await route.fulfill({ status: 500, json: { error: "The server is full." } });
    else await route.continue();
  });
  return { answer: (how: "save" | "fail") => answer(how), sent: () => sent };
}
const drag = (page: Page, from: string, to: string) =>
  card(page, from, "Morning coffee").dragTo(day(page, to), { targetPosition: { x: 60, y: 500 } });

test("edits show at once, stack up while a save is on its way and arrive in order", async ({ page }) => {
  await open(page);
  const saves = await holdSaves(page);
  await drag(page, monday, thursday);
  await expect(card(page, thursday, "Morning coffee")).toBeVisible();
  await expect(card(page, monday, "Morning coffee")).toHaveCount(0);
  await expect(status(page)).toContainText("Saving…");
  // The same visit moves again, and Undo takes back that second move, before anything is saved.
  await drag(page, thursday, wednesday);
  await expect(card(page, wednesday, "Morning coffee")).toBeVisible();
  await button(page, "Undo").click();
  await expect(card(page, thursday, "Morning coffee")).toBeVisible();
  // One at a time, so that a later edit can't overtake an earlier one.
  expect(saves.sent()).toBe(1);
  saves.answer("save");
  await expect(status(page)).toHaveText("Saved");
  expect(saves.sent()).toBe(3);
  await expect(card(page, thursday, "Morning coffee")).toBeVisible();
  expect((await placed(page)).date).toBe(thursday);
  await button(page, "Undo").click();
  await expect(card(page, monday, "Morning coffee")).toBeVisible();
  expect((await placed(page)).date).toBe(monday);
});

test("when a save fails, it and the edits built on it go back and can be tried again", async ({ page }) => {
  await open(page);
  const saves = await holdSaves(page);
  await drag(page, monday, thursday);
  await expect(card(page, thursday, "Morning coffee")).toBeVisible();
  await drag(page, thursday, wednesday);
  await expect(card(page, wednesday, "Morning coffee")).toBeVisible();
  saves.answer("fail");
  await expect(alert(page)).toContainText("The server is full.");
  await expect(alert(page)).toContainText("An earlier change wasn’t saved.");
  await expect(card(page, monday, "Morning coffee")).toBeVisible();
  await expect(button(page, "Undo")).toBeDisabled();
  expect(saves.sent()).toBe(1);
  expect((await placed(page)).date).toBe(monday);
  await alert(page).getByRole("button", { name: "Retry" }).click();
  await expect(card(page, wednesday, "Morning coffee")).toBeVisible();
  expect((await placed(page)).date).toBe(wednesday);
});

test("a saved form closes at once and comes back as it was when its save fails", async ({ page }) => {
  await open(page);
  const saves = await holdSaves(page);
  await card(page, monday, "Morning coffee").click();
  await panel(page).getByLabel("Visit notes").fill("By the window");
  await button(page, "Save changes").click();
  await expect(panel(page)).toHaveCount(0);
  await expect(button(page, "Resume")).toHaveCount(0);
  saves.answer("fail");
  await expect(panel(page).getByRole("alert")).toContainText("The server is full.");
  await expect(panel(page).getByLabel("Visit notes")).toHaveValue("By the window");
  await button(page, "Save changes").click();
  await expect(panel(page)).toHaveCount(0);
  expect((await placed(page)).notes).toBe("By the window");
});

test("a form that can't be saved leaves the panel opened since alone", async ({ page }) => {
  await open(page);
  const saves = await holdSaves(page);
  await card(page, monday, "Morning coffee").click();
  await panel(page).getByLabel("Visit notes").fill("By the window");
  await button(page, "Save changes").click();
  await card(page, monday, "Kiyomizu").click();
  await expect(panel(page)).toContainText("Kiyomizu");
  saves.answer("fail");
  await expect(status(page)).toContainText("Not saved");
  await expect(panel(page)).toContainText("Unsaved visit · Morning coffee");
  await button(page, "Resume").click();
  await expect(panel(page).getByLabel("Visit notes")).toHaveValue("By the window");
});

test("removing a visit from its panel shows at once, and a failure brings it back", async ({ page }) => {
  await open(page);
  const saves = await holdSaves(page);
  await card(page, monday, "Morning coffee").click();
  await button(page, "Remove from itinerary").click();
  await page
    .getByRole("dialog", { name: "Remove Morning coffee?" })
    .getByRole("button", { name: "Remove" })
    .click();
  await expect(card(page, monday, "Morning coffee")).toHaveCount(0);
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  saves.answer("fail");
  await expect(card(page, monday, "Morning coffee")).toBeVisible();
  await expect(panel(page).getByRole("alert")).toContainText("The server is full.");
});

test("a save doesn't load every trip again", async ({ page }) => {
  await open(page);
  await expect(status(page)).toHaveText("Saved");
  await page.waitForLoadState("networkidle");
  let loads = 0;
  page.on("request", (r) => {
    if (r.url().endsWith("itinit_load_trips")) loads++;
  });
  // Hold the save, or it can be over before anyone looks.
  const saves = await holdSaves(page);
  await drag(page, monday, thursday);
  await expect(status(page)).toContainText("Saving…");
  saves.answer("save");
  await expect(status(page)).toHaveText("Saved");
  await page.waitForTimeout(500);
  expect(saves.sent()).toBe(1);
  expect(loads).toBe(0);
});

test("a trip saved with its own categories opens, and loses them on the next save", async ({ page }) => {
  const own = { ...newRow(sampleTrip, "local"), name: "Local favorites" };
  const earlier = {
    ...sampleTrip,
    categories: [own],
    activities: sampleTrip.activities.map((a) => ({ ...a, categoryIds: [own.id] })),
  };
  await open(page, earlier);
  const stored = async () => JSON.stringify((await row(account(page), tripId(page))).trip);
  expect(await stored()).toContain("Local favorites");
  await expect(card(page, monday, "Morning coffee")).toBeVisible();
  await expect(page.getByText("Local favorites")).toHaveCount(0);
  await drag(page, monday, thursday);
  await expect(card(page, thursday, "Morning coffee")).toBeVisible();
  const trip = await read(page);
  expect(trip.activities).toEqual(sampleTrip.activities);
  expect(await stored()).not.toMatch(/Local favorites|categoryIds/);
});
