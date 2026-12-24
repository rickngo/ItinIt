import { expect } from "@playwright/test";
import { agendaItems, emptyTrip, makeRange, newRow, ticketEndpoint, type Trip } from "../lib/model";
import { account, me, open, row, test, tripId, viewAs } from "./app";
import { rpc } from "./cloudFixture";
import { type LegPlan, saveJourney } from "../lib/planning";
import { plan } from "./trips";

const [, tokyo, taipei, bangkok] = ["America/Toronto", "Asia/Tokyo", "Asia/Taipei", "Asia/Bangkok"] as const;

function trip(timeZone: string = tokyo, people: string[] = ["alex", "maya"]) {
  const t = emptyTrip({
    id: "fictional",
    title: "Clocks",
    destination: "Japan",
    startDate: "2027-06-10",
    endDate: "2027-06-20",
    timeZone,
  });
  t.travelers = people.map((id) => ({ ...newRow(t, id), name: id }));
  return t;
}

type Stop = [date: string, time: string | undefined, zone: string];
/** One leg of transport. Without times it only says on which day it leaves and arrives. */
function leg(t: Trip, mode: string, [date, time, from]: Stop, [arrivalDate, until, to]: Stop): LegPlan {
  return {
    id: `${mode}-${date}-${from}`,
    mode: { ...newRow(t, mode), kind: "transport", name: mode, subcategory: mode, regionId: null },
    route: { from, to },
    date,
    arrivalDate,
    departureZone: from,
    arrivalZone: to,
    time: time
      ? { start: ticketEndpoint(date, time, from), end: ticketEndpoint(arrivalDate, until!, to) }
      : undefined,
    booked: false,
  };
}
const ride = (t: Trip, ...legs: LegPlan[]) => saveJourney(t, undefined, legs);

function find(t: Trip, title: string, person?: string, follows?: string) {
  const item = agendaItems(t, person, follows).find((i) => i.title === title);
  if (item?.kind !== "visit") throw Error("No visit called " + title);
  return item;
}

/** Alex owns the trip and goes to Taipei for two days, while Maya stays in Tokyo. */
function sideTrip() {
  let t = trip(tokyo, [me, "maya"]);
  t.travelers[0]!.name = "Alex";
  t.travelers[1]!.name = "Maya";
  const side = (from: Stop, to: Stop) => ({ ...leg(t, "Flight", from, to), travelerIds: [me] });
  t = ride(t, side(["2027-06-11", "09:00", tokyo], ["2027-06-11", "12:00", taipei]));
  t = ride(t, side(["2027-06-12", "18:00", taipei], ["2027-06-12", "22:00", tokyo]));
  t = plan(t, "Hike", "2027-06-12", "09:00");
  t = plan(t, "Museum", "2027-06-12", "10:00");
  const id = (title: string) => find(t, title).id;
  t.splits.push({
    ...newRow(t, "apart"),
    title: "Apart",
    time: makeRange("2027-06-12", "08:00", "17:00", tokyo),
    paths: [
      { id: "path-alex", name: "Alex", travelerIds: [me], visitIds: [id("Hike")] },
      { id: "path-maya", name: "Maya", travelerIds: ["maya"], visitIds: [id("Museum")] },
    ],
  });
  return t;
}

test("everyone's calendar follows the owner until someone else is chosen", async ({ page }) => {
  await open(page, sideTrip());
  const card = (name: string) => page.locator(`[data-ag-day] [aria-label^="${name}"]`);
  await expect(card("Hike")).toHaveAccessibleName(/9:00–10:00 AM, .*Taipei time/);
  await expect(card("Hike")).not.toContainText("Taipei time");
  await viewAs(page, "Everyone");
  await expect(card("Hike")).not.toContainText("time");
  await expect(card("Museum")).toHaveAccessibleName(/10:00–11:00 AM · Tokyo time/);
  await expect(page.getByText("Tokyo → Taipei time")).toBeVisible();

  await page.getByRole("button", { name: "View settings", exact: true }).click();
  await page.locator(".help-mark").last().hover();
  await expect(page.locator(".hint")).toHaveText("The Everyone view shows the time where this traveler is.");
  const follows = page.getByLabel("Itinerary time", { exact: true });
  await expect(follows).toHaveValue(/^member-/);
  await follows.selectOption({ label: "Maya" });
  await page.keyboard.press("Escape");
  await expect(card("Hike")).toHaveAccessibleName(/9:00–10:00 AM · Taipei time/);
  await expect(card("Museum")).not.toHaveAccessibleName(/· Tokyo time/);
  await expect(page.getByText("Tokyo → Taipei time")).toHaveCount(0);
  await page.reload();
  await viewAs(page, "Everyone");
  await expect(card("Hike")).toHaveAccessibleName(/· Taipei time/);
});

test("a view link shows the owner's clock without saying whose it is", async ({ page }) => {
  let t = sideTrip();
  // Without times it isn't on the calendar, but it still changes the clock.
  const last = leg(t, "Train", ["2027-06-14", undefined, tokyo], ["2027-06-15", undefined, bangkok]);
  t = ride(t, last);
  t = ride(t, {
    ...leg(t, "Flight", ["2027-06-14", "09:00", tokyo], ["2027-06-14", "12:00", "Asia/Manila"]),
    travelerIds: ["maya"],
  });
  await open(page, t);
  expect((await row(account(page), tripId(page))).clockTraveler).toMatch(/^member-/);
  const token = await rpc(account(page), "enable_link", tripId(page));
  const shared = await rpc(0, "read_link", token);
  expect(JSON.stringify(shared)).not.toMatch(/maya|member-/i);
  await page.goto("/share/" + token);
  const clocks = page.getByLabel("Itinerary clock changes");
  await expect(clocks).toContainText("Tokyo → Taipei time");
  await expect(clocks).toContainText("Tokyo → Bangkok time");
  await expect(clocks).not.toContainText("Manila");
});

test("picked places set the time zones of a train", async ({ page }) => {
  await open(page, plan(trip("Europe/London", [me]), "Louvre", "2027-06-13", "10:00"));
  await page.getByRole("button", { name: "Add transport", exact: true }).click();
  const form = page.getByRole("dialog", { name: "Add transport" });
  const pick = async (field: string, text: string, option: string) => {
    await form.getByLabel(field, { exact: true }).fill(text);
    await form.getByRole("option", { name: option, exact: true }).click();
  };
  await pick("From", "london", "London United Kingdom");
  await expect(form.locator(".leg-zones summary")).toHaveText("London time");
  await pick("To", "paris", "Paris France");
  await expect(form.getByLabel("To", { exact: true })).toHaveValue("Paris");
  await expect(form.locator(".leg-zones summary")).toHaveText("London time → Paris time");
  await form.getByLabel("Departure date").fill("2027-06-12");
  await form.getByRole("button", { name: "Add transport" }).click();
  await expect(form).toHaveCount(0);
  await expect(page.getByLabel("Itinerary clock changes")).toContainText("Arrival");
  await expect(page.getByLabel("Itinerary clock changes")).toContainText("London → Paris time");
  await expect(page.getByRole("button", { name: /^Louvre/ }).first()).toHaveAccessibleName(
    /10:00–11:00 AM, .*Paris time/,
  );
});
