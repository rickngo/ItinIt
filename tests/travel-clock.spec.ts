import { expect } from "@playwright/test";
import {
  addDays,
  agendaItems,
  clockChanges,
  emptyTrip,
  type ItemDraft,
  makeRange,
  newRow,
  ticketEndpoint,
  travelClock,
  type Trip,
  zoneForClock,
} from "../lib/model";
import { account, me, open, row, test, tripId, viewAs } from "./app";
import { rpc } from "./cloudFixture";
import { blankItem } from "../components/ui/items";
import { applyItem, type LegPlan, saveJourney } from "../lib/planning";

const [toronto, tokyo, taipei, bangkok] = [
  "America/Toronto",
  "Asia/Tokyo",
  "Asia/Taipei",
  "Asia/Bangkok",
] as const;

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
const flightOut = (t: Trip) =>
  leg(t, "Flight", ["2027-06-10", "13:00", toronto], ["2027-06-11", "15:00", tokyo]);

function plan(t: Trip, title: string, date: string, time: string, more: Partial<ItemDraft> = {}) {
  const [hours, minutes] = time.split(":");
  const endTime = `${Number(hours) + 1}:${minutes}`;
  return applyItem(t, { ...blankItem(date, null, "activity"), kind: "visit", title, time, endTime, ...more });
}
function find(t: Trip, title: string, person?: string, follows?: string) {
  const item = agendaItems(t, person, follows).find((i) => i.title === title);
  if (item?.kind !== "visit") throw Error("No visit called " + title);
  return item;
}

test("a booked plan keeps its day and hours when a flight is added and removed", { tag: "@rules" }, () => {
  const before = plan(trip(toronto), "Dinner", "2027-06-14", "19:00", { booked: true });
  const flown = ride(before, flightOut(before));
  for (const t of [flown, saveJourney(flown, flown.journeys[0], [])]) {
    const dinner = find(t, "Dinner");
    expect(dinner).toMatchObject({ date: "2027-06-14", time: "19:00", mismatchedBookings: [] });
    expect(dinner.ticketTime!.start.zone).toBe(dinner.agendaZone);
  }
  expect(find(flown, "Dinner").agendaZone).toBe(tokyo);
});

test("a booking in a zone that someone chose keeps its moment", { tag: "@rules" }, () => {
  const ticketTime = makeRange("2027-06-14", "19:00", "20:00", toronto);
  const booked = { booked: true, useTicketTime: true, ticketTime };
  const call = plan(trip(), "Video call", "2027-06-15", "08:00", { ...booked, ticketZoneChosen: true });
  expect(find(call, "Video call")).toMatchObject({ date: "2027-06-15", time: "08:00" });
  const move = leg(call, "Train", ["2027-06-13", "10:00", tokyo], ["2027-06-13", "12:00", bangkok]);
  const moved = find(ride(call, move), "Video call");
  expect(moved).toMatchObject({ date: "2027-06-15", time: "06:00", ticketTime: { start: ticketTime.start } });
  // The same times without choosing a zone are simply that day at seven.
  const usual = plan(trip(), "Dinner", "2027-06-14", "19:00", booked);
  expect(find(usual, "Dinner")).toMatchObject({ date: "2027-06-14", time: "19:00", agendaZone: tokyo });
});

test("any transport changes the clock, with or without times", { tag: "@rules" }, () => {
  const t = plan(trip("Europe/London"), "Louvre", "2027-06-13", "10:00");
  const [out, back] = ["2027-06-12", "2027-06-13"];
  const timed = leg(t, "Train", [out, "09:00", "Europe/London"], [out, "12:20", "Europe/Paris"]);
  expect(find(ride(t, timed), "Louvre")).toMatchObject({ time: "10:00", agendaZone: "Europe/Paris" });
  const untimed = leg(t, "Car", [out, undefined, "Europe/London"], [back, undefined, "Europe/Paris"]);
  const clock = travelClock(ride(t, untimed));
  expect(zoneForClock(clock, out, "23:00")).toBe("Europe/London");
  expect(zoneForClock(clock, back, "00:00")).toBe("Europe/Paris");
  // Paris and Amsterdam always show the same time, so there is nothing to point out.
  const same = leg(t, "Train", [out, "09:00", "Europe/Paris"], [out, "12:20", "Europe/Amsterdam"]);
  expect(clockChanges(travelClock(ride(t, same)))).toEqual([]);
});

test("days before the first change use the time where it leaves from", { tag: "@rules" }, () => {
  const t = plan(trip(), "Pack", "2027-06-10", "09:00");
  const taxi = leg(t, "Taxi", ["2027-06-10", "10:00", tokyo], ["2027-06-10", "11:00", tokyo]);
  const early = ride(t, { ...taxi, zoneAssumed: true });
  const flown = ride(early, flightOut(early));
  expect(travelClock(flown).first).toBe(toronto);
  expect(find(flown, "Pack")).toMatchObject({ date: "2027-06-10", time: "09:00", agendaZone: toronto });
  // Nobody said where the taxi was, so it is at ten in Toronto and still before the flight.
  const cab = agendaItems(flown).find((i) => i.kind === "visit" && i.departure && i.title === "Taxi");
  expect(cab).toMatchObject({ time: "10:00", departure: { zone: toronto }, conflict: false });
  const chosen = ride(t, taxi);
  const stays = ride(chosen, flightOut(chosen)).visits.find((v) => v.id === taxi.id)!;
  expect(stays.time.start.instant).toBe(taxi.time!.start.instant);
});

test(
  "everyone's calendar follows one traveler, and each plan is where its people are",
  {
    tag: "@rules",
  },
  () => {
    let t = trip();
    const side = (from: Stop, to: Stop) => ({ ...leg(t, "Flight", from, to), travelerIds: ["alex"] });
    t = ride(t, side(["2027-06-12", "09:00", tokyo], ["2027-06-12", "12:00", taipei]));
    t = ride(t, side(["2027-06-14", "09:00", taipei], ["2027-06-14", "13:00", tokyo]));
    t = plan(t, "Lunch", "2027-06-13", "12:00");
    const lunch = t.visits.find((v) => v.plan.kind === "activity" && !v.route)!;
    expect(lunch.time.start.zone).toBe(tokyo);
    // Shared plans are read on the clock of whoever the calendar follows.
    expect(find(t, "Lunch", undefined, "alex")).toMatchObject({ time: "12:00", agendaZone: taipei });
    expect(find(t, "Lunch", undefined, "maya")).toMatchObject({ time: "12:00", agendaZone: tokyo });
    expect(find(t, "Lunch", "alex").agendaZone).toBe(taipei);
    const day = addDays("2027-06-12", 1);
    t.splits.push({
      ...newRow(t, "apart"),
      title: "Apart",
      time: makeRange(day, "08:00", "20:00", tokyo),
      paths: [
        { id: "a", name: "Alex", travelerIds: ["alex"], visitIds: [lunch.id] },
        { id: "m", name: "Maya", travelerIds: ["maya"], visitIds: [] },
      ],
    });
    for (const follows of ["alex", "maya"])
      expect(find(t, "Lunch", undefined, follows)).toMatchObject({ time: "12:00", agendaZone: taipei });
  },
);

test("separate flights to one place leave no plan behind", { tag: "@rules" }, () => {
  let t = plan(trip(), "Welcome dinner", "2027-06-11", "19:00");
  const vancouver = "America/Vancouver";
  const other = leg(t, "Flight", ["2027-06-10", "14:00", vancouver], ["2027-06-11", "16:00", tokyo]);
  t = ride(t, { ...flightOut(t), travelerIds: ["alex"] });
  t = ride(t, { ...other, travelerIds: ["maya"] });
  expect(travelClock(t)).toEqual({ first: tokyo, changes: [] });
  expect(travelClock(t, "maya").first).toBe(vancouver);
  for (const person of [undefined, "alex", "maya"])
    expect(find(t, "Welcome dinner", person)).toMatchObject({
      date: "2027-06-11",
      time: "19:00",
      agendaZone: tokyo,
      conflict: false,
    });
});

test(
  "an earlier trip shows its plans as before, and compares them on the new clock",
  { tag: "@rules" },
  () => {
    const t = plan(trip(toronto), "Dinner", "2027-06-14", "19:00");
    const saved = ride(t, leg(t, "Train", ["2027-06-12", "10:00", toronto], ["2027-06-13", "19:00", tokyo]));
    // Before this version only flights moved plans to the new zone.
    const dinner = saved.visits.find((v) => !v.route)!;
    dinner.time = makeRange("2027-06-14", "19:00", "20:00", toronto);
    const taxi = leg(saved, "Taxi", ["2027-06-14", "19:30", tokyo], ["2027-06-14", "19:45", tokyo]);
    saved.activities.push(taxi.mode);
    saved.visits.push({
      ...newRow(saved, "taxi"),
      plan: { kind: "activity", activityId: "Taxi" },
      route: taxi.route,
      time: taxi.time!,
      regionBlockId: null,
      bookings: [],
    });
    expect(find(saved, "Dinner")).toMatchObject({
      date: "2027-06-14",
      time: "19:00",
      agendaZone: tokyo,
      conflictIds: ["taxi"],
    });
  },
);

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
