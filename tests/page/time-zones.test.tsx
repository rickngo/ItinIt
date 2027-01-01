import { expect, test, vi } from "vitest";
import {
  agendaItems,
  emptyTrip,
  makeRange,
  newRow,
  ticketEndpoint,
  type Trip,
  type PathId,
} from "../../lib/model";
import { type LegPlan, saveTransport } from "../../lib/planning";
import { row, rpc } from "../cloudFixture";
import { plan } from "../trips";
import {
  change,
  click,
  dialog,
  done,
  field,
  fill,
  gone,
  hold,
  me,
  noWindow,
  open,
  moreDetails,
  openLine,
  panel,
  person,
  newActivity,
  reload,
  screen,
  select,
  tick,
  travelBy,
  user,
  viewAs,
  visitLink,
  waitFor,
  within,
  pickType,
} from "./app";
import { idFor, traveler } from "../ids";

const value = (label: string, text: string | RegExp) =>
  waitFor(async () => expect((await field(label)).value).toMatch(text));
const zone = "Main time zone";
const options = async () =>
  within(await screen.findByRole("listbox"))
    .getAllByRole("option")
    .map((option) => option.textContent);
async function newTrip() {
  await open();
  await click(/My trips/);
  await click("Create trip", await dialog());
}
async function newTripWithDates() {
  await newTrip();
  await fill("Trip name", "Spring trip");
  await fill("Start date", "2027-05-01");
}

test("a trip needs its name, dates and time zone, and a zone is found by a part of its name", async () => {
  await newTrip();
  await click("Next");
  await screen.findByText("Add a trip name and destination.");
  await fill("Trip name", "Himalayan weekend");
  await fill("Destination", "Grandma’s cabin");
  await click("Next");
  await screen.findByText("Choose a start and end date in order.");
  await fill("Start date", "2027-06-10");
  await fill("End date", "2027-06-11");
  await click("Next");
  await click("Create trip", await dialog());
  await screen.findByText("Choose the main time zone.");
  await fill(zone, "Kathmandu");
  await screen.findByRole("option", { name: "Asia/Kathmandu" });
  await user.keyboard("{ArrowDown}{Enter}");
  await value(zone, "Asia/Kathmandu");
  await click("Create trip", await dialog());
  await screen.findByRole("heading", { name: "Himalayan weekend" });

  await click("Edit trip");
  await value(zone, "Asia/Kathmandu");
  await fill(zone, "Australia Lord Howe");
  await user.click(await screen.findByRole("option", { name: "Australia/Lord_Howe" }));
  await click("Save changes", await dialog());
  await gone(() => screen.queryByRole("dialog"));
  await click("Edit trip");
  await value(zone, "Australia/Lord_Howe");
});

test("creating a trip explains its main time zone, and going back keeps everything", async () => {
  await newTrip();
  const form = await dialog("Create a trip");
  await fill("Trip name", "Lisbon weekend");
  await fill("Destination", "Lisbon");
  await fill("Start date", "2027-05-01");
  await user.keyboard("{Enter}");
  const step = await within(form).findByRole("group", { name: "Step 2 of 2" });
  await waitFor(() => expect(document.activeElement).toBe(step));
  expect(step.textContent).toMatch(
    /Your plans use this time zone.*Add transport.*there.*back.*updates automatically/,
  );
  await value(zone, "Europe/Lisbon");
  await click("Back");
  await value("Trip name", "Lisbon weekend");
  await fill("Trip name", "Lisbon with friends");
  await click("Next");
  await value(zone, "Europe/Lisbon");
  await click("Create trip", form);
  await screen.findByRole("heading", { level: 1, name: "Lisbon with friends" });
});

test("time zones start with six suggestions, also when the browser has no list of them", async () => {
  vi.stubGlobal("Intl", Object.assign(Object.create(Intl), { supportedValuesOf: undefined }));
  await open();
  await click("Edit trip");
  await user.click(await field(zone));
  const listed = await options();
  expect(listed.slice(0, 2)).toEqual(["Asia/Tokyo", "America/Edmonton"]);
  expect(new Set(listed).size).toBe(6);
});

test("a destination brings its time zone, or the ones to choose from", async () => {
  await newTripWithDates();
  await fill("Destination", "kyo");
  await waitFor(async () => expect((await options())[0]).toBe("Kyoto Japan"));
  await user.keyboard("{ArrowDown}{Enter}");
  await value("Destination", "Kyoto, Japan");
  await click("Next");
  await value(zone, "Asia/Tokyo");
  await click("Back");
  await fill("Destination", "united st");
  await user.click(await screen.findByRole("option", { name: "United States" }));
  await click("Next");
  await value(zone, /^$/);
  await user.click(await field(zone));
  expect((await options()).slice(0, 2)).toEqual(["America/New_York", "America/Chicago"]);
  await click("Back");
  await fill("Destination", "Lisbon");
  await user.click(await field("Trip name"));
  await value(zone, "Europe/Lisbon");
  await fill("Destination", "Tokyo");
  await screen.findByRole("listbox");
  await user.click(await field("Trip name"));
  await value(zone, "Europe/Lisbon");
});

test("a time zone that arrives while its field is open is replaced by typing", async () => {
  await newTripWithDates();
  const answer = hold("/api/places");
  await fill("Destination", "Lisbon");
  await click("Next");
  await user.click(await field(zone));
  answer();
  await value(zone, "Europe/Lisbon");
  await user.keyboard("Europe/Madrid");
  await value(zone, /^Europe\/Madrid$/);
});

test("airports entered before their list arrives get their time zones afterwards", async () => {
  let arrive = () => {};
  const wait = new Promise<void>((resolve) => (arrive = resolve));
  vi.doMock("../../lib/data/airport-zones.json", async (original) => {
    await wait;
    return original();
  });
  await open();
  await click("Transport");
  await click("Add transport");
  await moreDetails();
  await travelBy("Flight");
  await openLine("From and to");
  await fill("From airport", "HND");
  await fill("To airport", "LAX");
  arrive();
  await done();
  await noWindow();
  await openLine("Day and time");
  await value("Departure time zone", "Asia/Tokyo");
  await value("Arrival time zone", "America/Los_Angeles");
  vi.doUnmock("../../lib/data/airport-zones.json");
});

test("a booking in another time zone lands on the local day, and keeps its own time when the visit moves", async () => {
  await open();
  await newActivity("2027-04-05");
  await fill("Name", "Gallery opening", await panel());
  await pickType();
  await openLine("Booking");
  await tick("The booking has other times");
  await fill("Booking start date", "2027-04-04");
  await fill("Booking start time", "18:30");
  await fill("Booking start time zone", "Europe/London");
  await fill("Booking end date", "2027-04-04");
  await fill("Booking end time", "19:30");
  await screen.findByText(/Apr 5 · 2:30 AM · Tokyo time/);
  await done();
  await click(/^Add to /, await panel());
  const card = (day: string) =>
    waitFor(() => {
      const column = document.querySelector<HTMLElement>(`[data-ag-day="${day}"]`)!;
      return within(column).getByRole("button", { name: /^Gallery opening/ });
    });
  expect((await card("2027-04-05")).getAttribute("aria-label")).toMatch(/2:30–3:30 AM/);
  await user.click(await card("2027-04-05"));
  await change("Day and time", { Day: "2027-04-06" });
  await screen.findByText(/Reserved for/);
  expect(document.querySelector(".booking-comparison")!.textContent).toMatch(
    /Reserved for.*London time.*New plan/,
  );
  await click("Confirm move");
  await noWindow();
  await reload();
  await user.click(await card("2027-04-06"));
  await openLine("Booking");
  await screen.findByText("Starts · Apr 4 · 6:30 PM · London time");
});

const [tokyo, taipei, bangkok] = ["Asia/Tokyo", "Asia/Taipei", "Asia/Bangkok"] as const;
type Stop = [date: string, time: string | undefined, zone: string];
function leg(t: Trip, mode: string, [date, time, from]: Stop, [arrivalDate, until, to]: Stop): LegPlan {
  return {
    id: idFor(`${mode}-${date}-${from}`),
    mode: { name: mode, type: mode },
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
const ride = (t: Trip, ...legs: LegPlan[]) => saveTransport(t, undefined, legs);
const dates = { startDate: "2027-06-10", endDate: "2027-06-20" };

function sideTrip() {
  let t = emptyTrip({
    id: idFor("fictional"),
    title: "Clocks",
    destination: "Japan",
    ...dates,
    timeZone: tokyo,
  });
  t.travelers = [traveler(t, "Alex", me), { ...newRow(t, idFor("maya")), name: "Maya" }];
  const side = (from: Stop, to: Stop) => ({ ...leg(t, "Flight", from, to), travelerIds: [me] });
  t = ride(t, side(["2027-06-11", "09:00", tokyo], ["2027-06-11", "12:00", taipei]));
  t = ride(t, side(["2027-06-12", "18:00", taipei], ["2027-06-12", "22:00", tokyo]));
  t = plan(t, "Hike", "2027-06-12", "09:00");
  t = plan(t, "Museum", "2027-06-12", "10:00");
  const items = agendaItems(t);
  const assign = (title: string, pathId: PathId) => {
    const { id } = items.find((item) => item.title === title)!;
    t.visits.find((v) => v.id === id)!.pathId = pathId;
  };
  assign("Hike", idFor("path-alex"));
  assign("Museum", idFor("path-maya"));
  t.separatePlans.push({
    ...newRow(t, idFor("apart")),
    title: "Apart",
    time: makeRange("2027-06-12", "08:00", "17:00", tokyo),
    paths: [
      { id: idFor("path-alex"), name: "Alex", travelerIds: [me] },
      { id: idFor("path-maya"), name: "Maya", travelerIds: [idFor("maya")] },
    ],
  });
  return t;
}

test("everyone's calendar follows the owner until someone else is chosen", async () => {
  await open(sideTrip());
  const card = (name: string) => document.querySelector(`[data-ag-day] [aria-label^="${name}"]`);
  const says = (name: string, text: RegExp) =>
    waitFor(() => expect(card(name)?.getAttribute("aria-label")).toMatch(text));
  await says("Hike", /9:00–10:00 AM, .*Taipei time/);
  await viewAs("Everyone");
  await says("Museum", /10:00–11:00 AM · Tokyo time/);
  await screen.findByRole("separator", { name: "Taipei time" });

  await click("View settings");
  const follows = await field("Itinerary time");
  expect(follows.value).toBe(person.self);
  await select("Itinerary time", "Maya");
  await says("Hike", /9:00–10:00 AM · Taipei time/);
  expect(card("Museum")!.getAttribute("aria-label")).not.toMatch(/· Tokyo time/);
  expect(screen.queryByRole("separator")).toBeNull();
  await reload();
  await viewAs("Everyone");
  await says("Hike", /· Taipei time/);
});

test("a view link shows the owner's clock without saying whose it is", async () => {
  let t = sideTrip();
  t = ride(t, leg(t, "Train", ["2027-06-14", undefined, tokyo], ["2027-06-15", undefined, bangkok]));
  t = ride(t, {
    ...leg(t, "Flight", ["2027-06-14", "09:00", tokyo], ["2027-06-14", "12:00", "Asia/Manila"]),
    travelerIds: [idFor("maya")],
  });
  await open(t);
  expect((await row(person.n, person.id)).clockTraveler).toBe(me);
  const token = (await rpc(person.n, "change_view_link", person.id, "create"))!;
  const link = JSON.stringify(await rpc(0, "read_link", token));
  for (const secret of ["Maya", me, idFor("maya")]) expect(link).not.toContain(secret);
  await visitLink(token);
  const lines = (await screen.findAllByRole("separator")).map((line) => line.getAttribute("aria-label"));
  expect(lines).toEqual(["Taipei time", "Tokyo time", "Bangkok time"]);
});

test("picked places set the time zones of a train", async () => {
  let t = emptyTrip({
    id: idFor("fictional"),
    title: "Rails",
    destination: "x",
    ...dates,
    timeZone: "Europe/London",
  });
  t.travelers = [traveler(t, "Alex", me)];
  t = plan(t, "Louvre", "2027-06-13", "10:00");
  await open(t);
  await click("Add transport");
  await moreDetails();
  const form = await openLine("From and to");
  await fill("From", "london", form);
  await user.click(await within(form).findByRole("option", { name: "London United Kingdom" }));
  await fill("To", "paris", form);
  await user.click(await within(form).findByRole("option", { name: "Paris France" }));
  await value("To", /^Paris$/);
  await done();
  await noWindow();
  await openLine("Day and time");
  await value("Departure time zone", "Europe/London");
  await value("Arrival time zone", "Europe/Paris");
  await fill("Day", "2027-06-12");
  await done();
  await noWindow();
  await click("Add to Saturday");
  await gone(() => screen.queryByRole("dialog"));
  await screen.findByRole("separator", { name: "Paris time" });
  const louvre = (await screen.findAllByRole("button", { name: /^Louvre/ }))[0];
  expect(louvre.getAttribute("aria-label")).toMatch(/10:00–11:00 AM, .*Paris time/);
});

test("removing a flight keeps later transport and the plans around it in one time zone", async () => {
  let t = emptyTrip({
    id: idFor("fictional"),
    title: "Clocks",
    destination: "Asia",
    ...dates,
    timeZone: tokyo,
  });
  t.travelers = [traveler(t, "Alex", me)];
  t = ride(t, leg(t, "Flight", ["2027-06-11", "09:00", tokyo], ["2027-06-11", "14:00", bangkok]));
  t = plan(t, "Lunch", "2027-06-12", "12:00");
  t = ride(t, leg(t, "Train", ["2027-06-12", "10:00", bangkok], ["2027-06-12", "11:30", bangkok]));
  const assumed = leg(t, "Taxi", ["2027-06-13", "10:00", bangkok], ["2027-06-13", "10:30", bangkok]);
  t = ride(t, { ...assumed, zoneAssumed: true });
  t = ride(t, leg(t, "Bus", ["2027-06-14", undefined, taipei], ["2027-06-14", undefined, taipei]));
  await open(t);
  await user.click((await screen.findAllByRole("button", { name: /^Flight, / }))[0]!);
  await click("Remove from itinerary", await panel());
  await click("Remove", await dialog());
  const expectClocks = async () => {
    await gone(() => screen.queryByText(/landing/));
    const lines = (await screen.findAllByRole("separator")).map((line) => line.getAttribute("aria-label"));
    expect(lines).toEqual(["Bangkok time", "Taipei time"]);
    for (const name of ["Train", "Lunch"]) {
      const card = document.querySelector(`[data-ag-day] [aria-label^="${name}, "]`)!;
      expect(card.getAttribute("aria-label")).toMatch(/Bangkok time/);
      expect(card.getAttribute("aria-label")).not.toMatch(/Time conflict/);
    }
  };
  await expectClocks();
  await waitFor(async () =>
    expect((await row(person.n, person.id)).trip.transport).toHaveLength(t.transport.length - 1),
  );
  await visitLink((await rpc(person.n, "change_view_link", person.id, "create"))!);
  await expectClocks();
});
