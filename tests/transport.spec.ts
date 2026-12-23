import { expect, type Page, type Locator } from "@playwright/test";
import { failNextSave, open, read, test, viewAs } from "./app";
import {
  agendaItems,
  decodeTrip,
  emptyTrip,
  journeysFor,
  makeRange,
  newRow,
  ticketEndpoint,
  transportLeg,
  travelClock,
  validateTrip,
  type Trip,
} from "../lib/model";
import { changeNight, mergeEdit, moveEntry, saveJourney, type LegPlan } from "../lib/planning";
import { coverage } from "../lib/accommodation";
import { blankLeg, type Clock, inspectLegs, type LegDraft } from "../components/transport/journeyDraft";
import { sampleTrip } from "../lib/sampleTrip";

const date = "2027-04-05";
function trip(group = false) {
  const t = emptyTrip({ ...sampleTrip, id: "fictional", title: "Tokyo connections" });
  if (group)
    t.travelers = ["Alex", "Maya"].map((name, i) => ({ ...newRow(t, i ? "maya" : "local-traveler"), name }));
  return t;
}
const btn = (p: Page | Locator, name: string) => p.getByRole("button", { name, exact: true });
const add = (p: Page) => editor(p).getByRole("button", { name: "Add transport", exact: true });
const editor = (p: Page) => p.locator(".journey-panel:visible");
const leg = (p: Page, i = 0) => editor(p).getByRole("group", { name: "Part " + (i + 1) });
async function start(p: Page, t = trip()) {
  await open(p, t);
  await btn(p, "Transport").click();
  await btn(p, "Add transport").click();
}
async function route(l: Locator, from: string, to: string, departure?: string, arrival?: string) {
  await l.getByLabel("From", { exact: true }).fill(from);
  await l.getByLabel("To", { exact: true }).fill(to);
  if (departure) await l.getByLabel("Departure time", { exact: true }).fill(departure);
  if (arrival) await l.getByLabel("Arrival time", { exact: true }).fill(arrival);
}

test("saves an untimed train, schedules it by sidebar drag only once and reopens its details", async ({
  page: p,
}) => {
  await start(p);
  await route(leg(p), "Tokyo", "Kyoto");
  await leg(p).getByText("Notes & booking").click();
  await leg(p).getByLabel("Train number").fill("Test 21");
  await leg(p).getByRole("textbox", { name: "Notes", exact: true }).fill("Meet at north gate");
  await add(p).click();
  const row = p.getByRole("button", { name: /Tokyo → Kyoto/ });
  await expect(row).toContainText("Anytime");
  await expect(row).not.toContainText(/Anytime.*Anytime/s);
  const before = await read(p);
  expect(before.visits).toHaveLength(0);
  expect(coverage(before)[0].status).toBe("Needs accommodation");
  await btn(p, "Itinerary").click();
  await p.reload();
  await p.getByLabel("Library type").selectOption("transport");
  await expect(row).toHaveAttribute("draggable", "true");
  const day = p.locator('[data-ag-day="2027-04-06"]');
  await row.dragTo(day, { targetPosition: { x: 40, y: 20 } });
  await expect(leg(p).getByLabel("Departure date")).toHaveValue("2027-04-06");
  await expect(leg(p).getByLabel("Departure time", { exact: true })).toHaveValue("07:15");
  await btn(p, "Save changes").click();
  await expect(day.getByRole("button", { name: /Tokyo → Kyoto/ })).toHaveCount(1);
  const after = await read(p);
  expect(after.visits[0].id).toEqual(before.journeys[0].legs[0].id);
  expect(after.journeys).toHaveLength(1);
  expect(after.visits).toHaveLength(1);
  await p.reload();
  await day.getByRole("button", { name: /Tokyo → Kyoto/ }).click();
  await leg(p)
    .getByText(/Notes & booking/)
    .click();
  await expect(leg(p).getByLabel("Train number")).toHaveValue("Test 21");
  await expect(leg(p).getByRole("textbox", { name: "Notes", exact: true })).toHaveValue("Meet at north gate");
});

test("names each changed leg, keeps a broken connection across rows and protects the original ticket", async ({
  page: p,
}) => {
  await start(p);
  await route(leg(p), "Tokyo", "Odawara", "09:00", "09:40");
  await leg(p).getByText("Notes & booking").click();
  await leg(p).getByLabel("Booked").check();
  await leg(p).getByLabel("Booking reference").fill("DEMO-33");
  await btn(p, "Add connection").click();
  await expect(leg(p, 1).getByLabel("From", { exact: true })).toHaveValue("Odawara");
  await leg(p, 1).getByLabel("Transport mode").selectOption({ label: "Bus" });
  await route(leg(p, 1), "Odawara", "Hakone", "10:00", "10:30");
  await add(p).click();
  await expect(editor(p)).toHaveCount(0);
  await btn(p, "Add transport").click();
  await route(leg(p), "Kyoto", "Osaka");
  await add(p).click();
  const journey = p.getByRole("button", { name: /Tokyo → Hakone/ });
  await journey.click();
  const arrival = (i: number) => leg(p, i).getByLabel("Arrival time", { exact: true });
  await arrival(0).fill("10:10");
  await arrival(1).fill("10:45");
  await btn(p, "Save changes").click();
  await expect(editor(p).getByRole("alert")).toContainText("before the previous arrival");
  await expect(leg(p, 1).getByLabel("Departure time", { exact: true })).toBeFocused();
  for (const part of ["Tokyo → Odawara", "Odawara → Hakone"])
    await expect(editor(p).locator("footer")).toContainText(part);
  await p.getByRole("button", { name: /Kyoto → Osaka/ }).click();
  await expect(editor(p).locator(".draft-notice")).toContainText("before the previous arrival");
  await btn(p, "Resume").click();
  await expect(arrival(0)).toHaveValue("10:10");
  await expect(arrival(1)).toHaveValue("10:45");
  await arrival(0).fill("09:50");
  await arrival(1).fill("10:30");
  await expect(editor(p).locator("footer")).toContainText("Odawara · 10m connection");
  await expect(editor(p)).toContainText("Total · 1h 30m");
  await btn(p, "Save changes").click();
  await expect(editor(p).locator("footer")).toContainText("DEMO-33");
  await btn(p, "Save anyway").click();
  await expect(editor(p)).toHaveCount(0);
  await expect(journey).toBeFocused();
  await p.reload();
  await btn(p, "Transport").click();
  await expect(journey).toContainText("Check booking times");
  await expect(journey).toContainText("10m connection");
  await expect(journey).toContainText("1h 30m");
  await expect(journey.locator(".booking-warning")).toContainText("9:40 AM");
  await journey.click();
  await expect(editor(p).locator("footer")).toContainText(/Booked for .*9:40 AM/);
  await expect(arrival(0)).toHaveValue("09:50");
  await expect(arrival(1)).toHaveValue("10:30");
  await expect(leg(p)).toContainText("9:40 AM");
  await expect(leg(p)).toContainText("DEMO-33");
  await btn(p, "Remove from itinerary").click();
  await p.locator("dialog[open]").getByRole("button", { name: "Cancel" }).click();
  await expect(arrival(0)).toHaveValue("09:50");
  await btn(p, "Remove from itinerary").click();
  await p.locator("dialog[open]").getByRole("button", { name: "Remove", exact: true }).click();
  await expect(journey).toHaveCount(0);
  expect((await read(p)).visits).toHaveLength(0);
});

test("returns keyboard focus to the journey after booking and overlap confirmations", async ({ page: p }) => {
  await start(p);
  await route(leg(p), "Tokyo", "Odawara", "09:00", "09:45");
  await leg(p).getByText("Notes & booking").click();
  await leg(p).getByLabel("Booked").check();
  await add(p).click();
  await expect(editor(p)).toHaveCount(0);
  await btn(p, "Add transport").click();
  await route(leg(p), "Odawara", "Hakone", "10:00", "10:30");
  await add(p).click();
  await expect(editor(p)).toHaveCount(0);
  const journey = p.getByRole("button", { name: /Tokyo → Odawara/ });
  await journey.press("Enter");
  await leg(p).getByLabel("Arrival time", { exact: true }).fill("10:05");
  await btn(p, "Save changes").press("Enter");
  await btn(p, "Save anyway").press("Enter");
  await btn(p, "Keep overlap").press("Enter");
  await expect(editor(p)).toHaveCount(0);
  await expect(journey).toBeFocused();
  await expect(journey).toContainText("10:05 AM");
});

test("assigns passengers per leg, keeps separate arrivals and covers only the overnight passenger", async ({
  page: p,
}) => {
  await start(p, trip(true));
  await route(leg(p), "Tokyo", "Nagoya", "22:00", "06:00");
  await leg(p).getByLabel("Arrival date").fill("2027-04-06");
  await leg(p).getByText("Passengers · Everyone").click();
  await btn(leg(p), "Maya").click();
  await expect(editor(p).locator("footer")).toContainText("Alex · Apr 5 · No stay yet → In transit");
  await btn(p, "Add connection").click();
  await route(leg(p, 1), "Nagoya", "Kyoto", "07:00", "08:30");
  await leg(p, 1).getByText("Passengers · Alex", { exact: true }).click();
  await btn(leg(p, 1), "Everyone").click();
  await add(p).click();
  await expect(p.getByRole("button", { name: /Tokyo → Kyoto/ })).toBeVisible();
  await viewAs(p, "Maya");
  await expect(p.getByRole("list", { name: "Transport" })).not.toContainText("Tokyo");
  await expect(p.getByRole("list", { name: "Transport" })).toContainText("Nagoya → Kyoto");
  await btn(p, "Add transport").click();
  await route(leg(p), "Osaka", "Nagoya", "19:00", "21:30");
  await leg(p).getByText("Passengers · Everyone").click();
  await btn(leg(p), "Alex").click();
  await add(p).click();
  await btn(p, "Stays").click();
  const night = p.locator('[data-night="2027-04-05"]');
  await expect(night).toContainText("No stay yet");
  await viewAs(p, "Alex (you)");
  await expect(night).toContainText("In transit");
  await btn(p, "Itinerary").click();
  await expect(p.locator(".ag-board")).toContainText("Tokyo → Nagoya");
  await expect(p.locator(".ag-board")).not.toContainText("Osaka → Nagoya");
  await viewAs(p, "Maya");
  await expect(p.locator(".ag-board")).not.toContainText("Tokyo → Nagoya");
  await expect(p.locator(".ag-board")).toContainText("Osaka → Nagoya");
  await expect(p.locator(".ag-board")).toContainText("Nagoya → Kyoto");
});

test("uses the chosen occurrence of a repeated hour, and recovers a failed save", async ({ page: p }) => {
  await start(p, { ...trip(), startDate: "2027-11-07", endDate: "2027-11-08", timeZone: "America/New_York" });
  await route(leg(p), "A", "B", "01:15", "01:45");
  await leg(p).getByLabel("Arrival · repeated hour").selectOption("later");
  await expect(leg(p)).toContainText("1h 30m");
  await failNextSave(p, "Full device");
  await add(p).click();
  await expect(editor(p).getByRole("alert")).toContainText("Full device");
  await expect(p.locator(".save-state")).toHaveText("Not saved");
  await add(p).click();
  await expect(editor(p)).toHaveCount(0);
  await p.reload();
  await btn(p, "Transport").click();
  await p.getByRole("button", { name: /A → B/ }).click();
  await expect(leg(p).getByLabel("Arrival · repeated hour")).toHaveValue("later");
});

function train(t: Trip, id: string, start: string, end: string, people?: string[]): LegPlan {
  return {
    id,
    mode: {
      ...newRow(t, "rail"),
      kind: "transport",
      name: "Train",
      subcategory: "Train",
      regionId: null,
    },
    route: { from: "North", to: "South" },
    time: makeRange(date, start, end, t.timeZone),
    date,
    arrivalDate: date,
    departureZone: t.timeZone,
    arrivalZone: t.timeZone,
    booked: false,
    travelerIds: people,
  };
}
test(
  "requires a single overnight leg, preserves overrides, and rejects broken or competing journey edits",
  { tag: "@rules" },
  () => {
    const t = trip(true);
    const first = train(t, "one", "23:00", "02:00", ["local-traveler"]);
    const second = train(t, "two", "27:00", "30:00");
    const saved = saveJourney(t, undefined, [first, second]);
    expect(coverage(saved, "local-traveler")[0].status).toBe("Needs accommodation");
    const full = train(t, "one", "23:00", "05:00", ["local-traveler"]);
    const automatic = saveJourney(saved, saved.journeys[0], [full]);
    expect(coverage(automatic, "local-traveler")[0].status).toBe("In transit");
    expect(coverage(automatic, "maya")[0].status).toBe("Needs accommodation");
    const manual = changeNight(saved, date, "local-traveler", "No accommodation needed");
    expect(coverage(saveJourney(manual, manual.journeys[0], [full]), "local-traveler")[0].status).toBe(
      "No accommodation needed",
    );
    expect(() => saveJourney(saved, saved.journeys[0], [full, second])).toThrow(/before/);
    expect(() => saveJourney(t, undefined, [{ ...first, travelerIds: ["missing"] }])).toThrow(
      /who’s on this/,
    );
    const moved = moveEntry(saved, "two", "2027-04-06", "04:00");
    const other = saveJourney(saved, saved.journeys[0], [{ ...first, notes: "private" }, second]);
    expect(() => mergeEdit(saved, other, mergeEdit(saved, moved, saved))).toThrow(/Someone else changed/);
    const bad = structuredClone(saved);
    bad.journeys[0].legs.push({ id: "one" });
    expect(() => validateTrip(bad)).toThrow(/only one/);
  },
);

test(
  "clocks follow only the passenger through the date line and each connecting landing",
  { tag: "@rules" },
  () => {
    const t = trip(true);
    const flight = (id: string, from: string, to: string, depart: string, arrive: string): LegPlan => ({
      ...train(t, id, "10:00", "13:00", ["maya"]),
      mode: {
        ...newRow(t, "air"),
        kind: "transport",
        name: "Flight",
        subcategory: "Flight",
        regionId: null,
      },
      route: { from, to },
      time: {
        start: ticketEndpoint(depart.slice(0, 10), depart.slice(11), from),
        end: ticketEndpoint(arrive.slice(0, 10), arrive.slice(11), to),
      },
    });
    const a = flight("one", "Asia/Tokyo", "America/Los_Angeles", "2027-04-07T00:30", "2027-04-06T18:30");
    const b = flight(
      "two",
      "America/Los_Angeles",
      "America/New_York",
      "2027-04-06T22:30",
      "2027-04-07T06:45",
    );
    const next = saveJourney(t, undefined, [a, b]);
    expect(travelClock(next, "maya").changes.map((c) => c.zone)).toEqual([
      "America/Los_Angeles",
      "America/New_York",
    ]);
    expect(travelClock(next, "local-traveler").changes).toEqual([]);
    expect(agendaItems(next, "local-traveler")).toHaveLength(0);
    expect(agendaItems(next, "maya")).toHaveLength(2);
    const withVisit = structuredClone(next);
    withVisit.activities.push({
      ...newRow(t, "museum"),
      name: "Museum",
      kind: "activity",
      regionId: null,
    });
    withVisit.visits.push({
      ...newRow(t, "opening"),
      plan: { kind: "activity", activityId: "museum" },
      time: makeRange("2027-04-07", "09:00", "10:00", t.timeZone),
      regionBlockId: null,
      bookings: [],
    });
    const ride = train(t, "cab", "09:00", "10:00", ["maya"]);
    ride.time = makeRange("2027-04-07", "09:15", "09:45", "America/New_York");
    const withRide = saveJourney(withVisit, undefined, [ride]);
    for (const person of [undefined, "maya"]) {
      const visit = agendaItems(withRide, person).find((v) => v.id === "opening")!;
      expect(visit).toMatchObject({ time: "09:00", conflictIds: ["cab"] });
    }
    expect(agendaItems(withRide, "local-traveler")[0]).toMatchObject({ conflict: false });
    const edited = saveJourney(next, next.journeys[0], [
      { ...a, time: undefined },
      { ...b, time: undefined },
    ]);
    expect(travelClock(edited, "maya").changes).toMatchObject([{ timed: false }, { timed: false }]);
    expect(agendaItems(edited, "maya")).toHaveLength(0);
  },
);

test("reads standalone legacy routes and custom modes without altering the ticket", { tag: "@rules" }, () => {
  const t = trip();
  const planned = saveJourney(t, undefined, [
    { ...train(t, "legacy", "09:00", "10:00"), booked: true, reference: "DEMO" },
  ]);
  const legacy = decodeTrip({ ...planned, journeys: [] });
  const j = journeysFor(legacy)[0];
  const moved = moveEntry(legacy, "legacy", date, "12:00");
  const l = transportLeg(moved, j.legs[0]);
  expect(l.booking?.reference).toBe("DEMO");
  expect(l.ticket?.start.instant).toBe(ticketEndpoint(date, "09:00", t.timeZone).instant);
});

test("orders untimed legs by feasible local dates and restores a removed draft without inventing a layover", async ({
  page: p,
}) => {
  await start(p);
  await route(leg(p), "Tokyo", "North", "09:00", "09:30");
  await btn(p, "Add connection").click();
  await route(leg(p, 1), "North", "Central");
  await leg(p, 1).getByLabel("Departure date").fill("2027-04-08");
  await btn(p, "Add connection").click();
  await route(leg(p, 2), "Central", "South", "10:00", "11:00");
  await leg(p, 2).getByLabel("Departure date").fill("2027-04-06");
  await add(p).click();
  await expect(editor(p).getByRole("alert")).toContainText("previous arrival");
  await leg(p, 1).getByLabel("Departure date").fill("2027-04-06");
  await expect(editor(p)).not.toContainText(/\dm connection/);
  await btn(leg(p, 1), "Remove").click();
  await expect(editor(p)).toContainText("24h 30m connection");
  await btn(p, "Restore leg · North → Central").click();
  await expect(leg(p, 1).getByLabel("To", { exact: true })).toHaveValue("Central");
  await expect(editor(p)).not.toContainText(/\dm connection/);
  await add(p).click();
  await expect(p.locator(".saved-feedback")).toContainText("Saved Tokyo → South");
  expect((await read(p)).visits).toHaveLength(2);
});

test("a date-line journey measures the actual time between flights and preserves the second ticket", async ({
  page: p,
}) => {
  await start(p);
  for (const [i, from, to, day, time, endDay, end] of [
    [0, "HND", "LAX", "2027-04-07", "00:30", "2027-04-06", "18:30"],
    [1, "LAX", "JFK", "2027-04-06", "22:30", "2027-04-07", "06:45"],
  ] as const) {
    if (i) await btn(p, "Add connection").click();
    const part = leg(p, i);
    await part.getByLabel("Transport mode").selectOption({ label: "Flight" });
    await part.getByLabel("From airport").fill(from);
    await part.getByLabel("To airport").fill(to);
    await part.getByLabel("Departure date").fill(day);
    await part.getByLabel("Arrival date").fill(endDay);
    await part.getByLabel("Departure time", { exact: true }).fill(time);
    await part.getByLabel("Arrival time", { exact: true }).fill(end);
    await part.getByText("Notes & booking").click();
    await part.getByLabel("Booked").check();
    await part.getByLabel("Booking reference").fill("Test-" + i);
  }
  await expect(editor(p).locator("footer")).toContainText("LAX · 4h connection");
  await expect(editor(p).locator("footer")).toContainText("19h 15m");
  await add(p).click();
  await expect(editor(p)).toHaveCount(0);
  const before = await read(p);
  await p.getByRole("button", { name: /HND → JFK/ }).click();
  await leg(p).getByLabel("Arrival time", { exact: true }).fill("20:30");
  await expect(editor(p).locator("footer")).toContainText("LAX · 2h connection");
  await btn(p, "Save changes").click();
  await expect(editor(p).getByText("Your booking won’t change.")).toBeInViewport({ ratio: 1 });
  await btn(p, "Save anyway").click();
  await expect(editor(p)).toHaveCount(0);
  const saved = await read(p);
  const second = (v: { bookings: { reference?: string }[] }) => v.bookings[0].reference === "Test-1";
  expect(saved.visits.find(second)).toEqual(before.visits.find(second));
  expect(saved.visits[0].bookings).toEqual(before.visits[0].bookings);
  await p.reload();
  await expect(p.locator(".ag-clocks")).toContainText("Los Angeles → New York time");
});

test("keeps separate journeys independent of a split after taking its departure group", async ({
  page: p,
}) => {
  const t = trip(true);
  t.splits.push({
    ...newRow(t),
    title: "Afternoon",
    time: makeRange(date, "12:00", "16:00", t.timeZone),
    paths: [
      { id: "p1", name: "A", travelerIds: ["local-traveler"], visitIds: [] },
      { id: "p2", name: "B", travelerIds: ["maya"], visitIds: [] },
    ],
  });
  await start(p, t);
  await route(leg(p), "Tokyo", "Nara", "13:30", "15:00");
  await expect(leg(p)).toContainText("Passengers · Alex");
  await add(p).click();
  await expect(editor(p)).toHaveCount(0);
  const saved = await read(p);
  saved.splits = [];
  validateTrip(saved);
  expect(agendaItems(saved, "maya")).toHaveLength(0);
  expect(agendaItems(saved, "local-traveler")).toHaveLength(1);
});

test("keeps long routes and the save action usable on a small screen and at desktop zoom", async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 1024, height: 640 });
  await start(p);
  const station = "North terminal " + "Concourse".repeat(12);
  await route(leg(p), station, "Riverside pedestrian bridge", "08:00", "08:40");
  await btn(p, "Add connection").click();
  await leg(p, 1).getByLabel("Transport mode").selectOption({ label: "Walk" });
  await leg(p, 1).getByLabel("To", { exact: true }).fill("Museum entrance");
  await leg(p, 1).getByLabel("Departure time", { exact: true }).fill("08:50");
  await leg(p, 1).getByLabel("Duration (min)").fill("15");
  await expect(leg(p, 1)).toContainText("Arrive 9:05 AM");
  await expect(leg(p, 1).getByLabel("Arrival time", { exact: true })).toHaveCount(0);
  const save = add(p);
  for (const [width, height] of [
    [1024, 640],
    [390, 844],
  ]) {
    await p.setViewportSize({ width, height });
    await expect(save).toBeInViewport({ ratio: 1 });
    expect(
      await editor(p)
        .locator("footer")
        .evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBe(true);
    expect(
      await editor(p)
        .locator(".journey-review")
        .evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBe(true);
  }
  await save.press("Enter");
  await expect(editor(p)).toHaveCount(0);
  await expect(p.locator(".leg-list")).toContainText("1h 5m");
  expect(await p.evaluate(() => document.body.scrollWidth <= innerWidth)).toBe(true);
});

test("aligns local departures and the overnight arrival with a same-day return in the correct group", async ({
  page: p,
}) => {
  const t = trip();
  const transfer = train(t, "airport", "19:00", "20:00");
  transfer.route = { from: "Katong", to: "Changi Airport" };
  transfer.departureZone = transfer.arrivalZone = "Asia/Singapore";
  transfer.time = makeRange(date, "19:00", "20:00", "Asia/Singapore");
  const flight = train(t, "flight", "23:00", "08:00");
  flight.mode = { ...flight.mode, id: "air", name: "Flight", subcategory: "Flight" };
  flight.route = { from: "SIN", to: "HND" };
  flight.booked = true;
  flight.service = "Overnight flight";
  flight.departureZone = "Asia/Singapore";
  flight.arrivalDate = "2027-04-06";
  flight.time = {
    start: ticketEndpoint(date, "23:00", flight.departureZone),
    end: ticketEndpoint(flight.arrivalDate, "08:00", flight.arrivalZone),
  };
  const legs = [flight, transfer];
  for (const [id, start, end, from, to] of [
    ["back", "16:00", "17:00", "Nara", "Kyoto"],
    ["out", "09:00", "10:00", "Kyoto", "Nara"],
  ]) {
    const rail = train(t, id, start, end);
    rail.date = rail.arrivalDate = "2027-04-07";
    rail.time = makeRange(rail.date, start, end, t.timeZone);
    rail.route = { from, to };
    legs.push(rail);
  }
  const plan = legs.reduce((current, part) => saveJourney(current, undefined, [part]), t);
  validateTrip(plan);
  await start(p, plan);
  await btn(p, "Cancel").click();
  const list = p.getByRole("list", { name: "Transport" });
  await expect(list.getByRole("heading")).toHaveText([/Apr 5/, /Apr 7/]);
  await expect(list.locator("strong")).toHaveText([
    "Katong → Changi Airport",
    "SIN → HND",
    "Kyoto → Nara",
    "Nara → Kyoto",
  ]);
  const night = list.getByRole("button", { name: /SIN → HND/ });
  await expect(night.locator("time")).toHaveText(["11:00 PM", "8:00 AM"]);
  await expect(night.locator(".journey-date")).toHaveText("Apr 6");
  await expect(night.locator(".journey-duration")).toContainText("8h");
  await expect(night).toContainText("Booked");
  await expect(p.locator(".departure-summary")).toContainText("1 booked · 3 planned");
  for (const width of [1440, 1280, 1024, 800, 390]) {
    await p.setViewportSize({ width, height: 800 });
    expect(await list.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBeTruthy();
    for (const selector of [
      ".journey-service",
      ".journey-endpoint:nth-child(2)",
      ".journey-endpoint:nth-child(4)",
      ".journey-duration",
      ".journey-status",
      ".journey-action",
    ]) {
      const starts = await list
        .locator(selector)
        .evaluateAll((cells) =>
          cells.map(
            (el) =>
              el.getBoundingClientRect()[
                el.matches(".journey-action,.journey-status") && innerWidth < 700 ? "right" : "left"
              ],
          ),
        );
      expect(starts).toHaveLength(4);
      expect(Math.max(...starts) - Math.min(...starts)).toBeLessThan(1);
    }
  }
  await p.setViewportSize({ width: 800, height: 640 });
  await night.press("Enter");
  await btn(p, "Cancel").press("Enter");
  await expect(night).toBeFocused();
  await p.getByLabel("Search transport").fill("Nara");
  await expect(list.getByRole("heading")).toHaveCount(1);
  await expect(list.getByRole("button")).toHaveCount(2);
  await expect(p.locator(".departure-summary")).toContainText("0 booked · 2 planned");
});

test("searches pending connections in the Library and keeps the original leg IDs when setting times", async ({
  page: p,
}) => {
  const t = trip();
  const first = train(t, "first", "09:00", "09:40");
  first.route = { from: "Tokyo", to: "Odawara" };
  first.booked = true;
  first.reference = "KEEP-123";
  const second: LegPlan = {
    ...train(t, "second", "10:00", "10:30"),
    route: { from: "Odawara", to: "Hakone" },
    service: "Local express",
    time: undefined,
  };
  const plan = saveJourney(t, undefined, [first, second]);
  await start(p, plan);
  await btn(p, "Cancel").click();
  await expect(p.locator(".departure-day")).toHaveCount(1);
  await expect(p.locator(".journey-note")).toHaveText(
    "Change at Odawara · Arrive 9:40 AM · Local express · Departure pending",
  );
  await expect(p.getByText("Needs a time", { exact: true })).toHaveCount(0);
  await btn(p, "Itinerary").click();
  await p.getByLabel("Library type").selectOption("transport");
  await p.getByLabel("Search transport").fill("local express");
  const routeRow = p.getByRole("list", { name: "Transport" }).getByRole("button", { name: /Tokyo → Hakone/ });
  await expect(routeRow).toContainText("Set time");
  await p.setViewportSize({ width: 1280, height: 800 });
  await routeRow.press("Enter");
  const pending = leg(p, 1).getByLabel("Departure time", { exact: true });
  await expect(pending).toBeFocused();
  await expect(pending).toBeInViewport({ ratio: 1 });
  await leg(p, 1).getByLabel("Departure time", { exact: true }).fill("10:00");
  await leg(p, 1).getByLabel("Arrival time", { exact: true }).fill("10:30");
  await btn(p, "Save changes").click();
  await expect(editor(p)).toHaveCount(0);
  const saved = await read(p);
  expect(saved.journeys.map((j) => j.id)).toEqual([plan.journeys[0].id]);
  expect(saved.visits.map((v) => v.id)).toEqual(["first", "second"]);
  expect(saved.visits[0].bookings).toEqual(plan.visits[0].bookings);
  await p.reload();
  await btn(p, "Transport").click();
  await expect(routeRow).toContainText("20m connection");
  await expect(routeRow).toContainText("1 of 2 booked");
  await expect(routeRow).not.toContainText("Set time");
});

test("warns about route changes in both Transport and the Library, including when the time also changes", async ({
  page: p,
}) => {
  let t = trip();
  for (const id of ["route-only", "both"]) {
    const booked = { ...train(t, id, "09:00", "09:40"), booked: true, service: id };
    t = saveJourney(t, undefined, [booked]);
    const updated = {
      ...booked,
      route: { from: "North", to: "West" },
      time: id === "both" ? makeRange(date, "09:00", "09:50", t.timeZone) : booked.time,
    };
    t = saveJourney(t, t.journeys.at(-1), [updated]);
  }
  validateTrip(t);
  await start(p, t);
  await btn(p, "Cancel").click();
  const warnings = p.getByRole("list", { name: "Transport" }).locator(".booking-warning");
  await expect(warnings).toHaveText([
    /Check booked route · Original ticket · North → South/,
    /Check booking times and route · Original ticket · North → South/,
  ]);
  await btn(p, "Itinerary").click();
  await p.getByLabel("Library type").selectOption("transport");
  await expect(warnings).toHaveText(["Check booked route", "Check booking times and route"]);
});

test("puts the cursor in the field that an error is about", async ({ page: p }) => {
  await open(p);
  await p.getByRole("button", { name: "Transport", exact: true }).click();
  await p.getByRole("button", { name: "Add transport", exact: true }).first().click();
  const e = editor(p);
  const save = async (field: string, error: string | RegExp) => {
    await e.getByRole("button", { name: "Add transport", exact: true }).click();
    await expect(e.getByRole("alert")).toContainText(error);
    await expect(e.locator('[data-field="' + field + '"]')).toBeFocused();
  };
  const time = (which: string) => e.getByLabel(which + " time", { exact: true });
  await save("from", "departure and arrival locations");
  // The places are still empty, but the error is about the times.
  await time("Departure").fill("09:00");
  await save("arrivalTime", "Enter both times");
  await e.getByLabel("Departure date").fill("2026-01-01");
  await save("date", "departure date within the trip");
});

test("names the field that keeps a leg from being saved", { tag: "@rules" }, () => {
  const t = { ...trip(), startDate: "2027-03-14", endDate: "2027-03-16", timeZone: "America/New_York" };
  const mode = (name: string) => ({
    ...newRow(t, name),
    kind: "transport" as const,
    name,
    subcategory: name,
    regionId: null,
  });
  const at = (time: string, more: Partial<Clock> = {}): Clock => ({
    date: t.startDate,
    time,
    zone: t.timeZone,
    ...more,
  });
  const draft = (more: Partial<LegDraft> = {}, name = "Train"): LegDraft => ({
    ...blankLeg(mode(name), t.startDate, t.timeZone, { from: "North", to: "South" }),
    start: at("09:00"),
    end: at("10:00"),
    ...more,
  });
  const check = (...legs: LegDraft[]) => inspectLegs(t, legs).at(-1)!;
  expect(check(draft())).toMatchObject({ error: "", field: undefined });

  const both = "Enter both times";
  const places = "departure and arrival locations";
  const code = "three-letter airport code";
  const cases: [string | undefined, string, LegDraft][] = [
    ["from", places, draft({ from: " ", to: "" })],
    ["to", places, draft({ to: "" })],
    // The places are still empty, but the error is about the times.
    ["arrivalTime", both, draft({ from: "", end: at("") })],
    ["time", both, draft({ start: at("") })],
    ["arrivalTime", "must follow the start", draft({ start: at("11:00") })],
    ["time", "does not exist", draft({ start: at("02:15"), end: at("04:30") })],
    ["date", "departure date within the trip", draft({ start: at("09:00", { date: "2026-01-01" }) })],
    ["arrivalDate", "arrival date within the trip", draft({ end: at("10:00", { date: "2027-03-18" }) })],
    ["zone", "valid local time zone", draft({ start: at("09:00", { zone: "Nowhere" }) })],
    ["arrivalZone", "valid local time zone", draft({ end: at("10:00", { zone: "Nowhere" }) })],
    ["passengers", "at least one passenger", draft({ passengers: [] })],
    ["duration", "walking duration", draft({ duration: "0.5" }, "Walking")],
    ["duration", "walking duration", draft({ duration: "" }, "Walking")],
    ["from", code, draft({}, "Flight")],
    ["to", code, draft({ from: "JFK" }, "Flight")],
  ];
  for (const [field, error, leg] of cases) {
    const found = check(leg);
    expect(found.error).toContain(error);
    expect(found.field, error).toBe(field);
  }

  // A connection has to leave after the leg before it arrives.
  expect(check(draft(), draft({ start: at("09:30"), end: at("11:00") }))).toMatchObject({
    error: expect.stringContaining("before the previous arrival"),
    field: "time",
  });
  expect(check(draft(), draft({ start: at("10:20"), end: at("11:00") })).connection).toBe("20m connection");
});
