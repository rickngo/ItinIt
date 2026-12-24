import { expect, test } from "vitest";
import { coverage } from "../../lib/accommodation";
import { emptyTrip, makeRange, newRow, ticketEndpoint, type Trip } from "../../lib/model";
import { type LegPlan, saveJourney } from "../../lib/planning";
import { sampleTrip } from "../../lib/sampleTrip";
import {
  button,
  click,
  dialog,
  failNextSave,
  field,
  fill,
  focused,
  gone,
  me,
  open,
  read,
  reload,
  says,
  screen,
  select,
  tick,
  user,
  viewAs,
  waitFor,
  within,
} from "./app";

const date = "2027-04-05";
function connections(...names: string[]) {
  const t = emptyTrip({ ...sampleTrip, id: "fictional", title: "Tokyo connections" });
  t.travelers = names.map((name, i) => ({ ...newRow(t, i ? name.toLowerCase() : me), name }));
  return t;
}
function train(t: Trip, id: string, start: string, end: string): LegPlan {
  return {
    id,
    mode: { ...newRow(t, "rail"), kind: "transport", name: "Train", subcategory: "Train", regionId: null },
    route: { from: "North", to: "South" },
    time: makeRange(date, start, end, t.timeZone),
    date,
    arrivalDate: date,
    departureZone: t.timeZone,
    arrivalZone: t.timeZone,
    booked: false,
  };
}

const form = () => dialog(/(Add|Edit) transport/);
const part = async (n = 1) => within(await form()).findByRole("group", { name: "Part " + n });
const review = async () => (await form()).querySelector("footer")!;
const list = () => screen.findByRole("list", { name: "Transport" });
const journey = (name: RegExp) => button(name);
async function start(trip = connections()) {
  await open(trip);
  await click("Transport");
}
const add = () => click("Add transport");
async function save(name = "Add transport") {
  await click(name, await form());
}
const closed = () => gone(() => screen.queryByRole("dialog", { name: /transport/ }));
async function route(n: number, from: string, to: string, departure?: string, arrival?: string) {
  const leg = await part(n);
  await fill("From", from, leg);
  await fill("To", to, leg);
  if (departure) await fill("Departure time", departure, leg);
  if (arrival) await fill("Arrival time", arrival, leg);
}
test("a train without times keeps its details and its day, and leaves the night open", async () => {
  await start();
  await add();
  await route(1, "Tokyo", "Kyoto");
  await fill("Train number", "Test 21", await part());
  await fill("Notes", "Meet at north gate", await part());
  await save();
  await says(() => journey(/Tokyo → Kyoto/), /Anytime/);
  const saved = await read();
  expect(saved.visits).toHaveLength(0);
  expect(coverage(saved)[0].status).toBe("Needs accommodation");
  await reload();
  await click("Transport");
  await user.click(await journey(/Tokyo → Kyoto/));
  expect(await field("Train number")).toHaveProperty("value", "Test 21");
  expect(await field("Notes", await part())).toHaveProperty("value", "Meet at north gate");
});

test("an error names the leg and puts the cursor in the field at fault", async () => {
  await start();
  await add();
  const wrong = async (name: string, error: RegExp, n = 1) => {
    await save();
    await says(async () => within(await form()).findByRole("alert"), error);
    const input = (await part(n)).querySelector(`[data-field="${name}"]`);
    await focused(input);
  };
  await wrong("from", /departure and arrival locations/);
  // The places are still empty, but the error is about the times.
  await fill("Departure time", "09:00");
  await wrong("arrivalTime", /Enter both times/);
  await fill("Departure date", "2026-01-01");
  await wrong("date", /departure date within the trip/);
  await fill("Departure date", date);
  await route(1, "Tokyo", "Odawara", "09:00", "09:40");
  await click("Add connection");
  // The next part starts where the last one ended.
  expect(await field("From", await part(2))).toHaveProperty("value", "Odawara");
  await route(2, "Odawara", "Hakone", "09:30", "10:00");
  await wrong("time", /Odawara → Hakone · .*before the previous arrival/, 2);
});

test("changing a booked journey names what changes and keeps the original ticket", async () => {
  await start();
  await add();
  await route(1, "Tokyo", "Odawara", "09:00", "09:40");
  await tick("Booked", await part());
  await fill("Booking reference", "DEMO-33", await part());
  await click("Add connection");
  await select("Transport mode", "Bus", await part(2));
  await route(2, "Odawara", "Hakone", "10:00", "10:30");
  await save();
  await closed();
  await add();
  await route(1, "Kyoto", "Osaka");
  await save();
  await closed();

  await user.click(await journey(/Tokyo → Hakone/));
  await fill("Arrival time", "10:10", await part(1));
  await fill("Arrival time", "10:45", await part(2));
  await save("Save changes");
  await says(review, /Tokyo → Odawara.*Odawara → Hakone.*before the previous arrival/s);
  // Another row opens, and the unfinished change waits.
  await user.click(await journey(/Kyoto → Osaka/));
  await click("Resume");
  expect(await field("Arrival time", await part(1))).toHaveProperty("value", "10:10");
  expect(await field("Arrival time", await part(2))).toHaveProperty("value", "10:45");
  await fill("Arrival time", "09:50", await part(1));
  await fill("Arrival time", "10:30", await part(2));
  await says(review, /Odawara · 10m connection.*Total · 1h 30m/s);
  await save("Save changes");
  await says(review, /DEMO-33/);
  await save("Save anyway");
  await closed();

  await reload();
  await click("Transport");
  const row = () => journey(/Tokyo → Hakone/);
  await says(
    row,
    /10m connection.*Check booking times.*9:40 AM|Check booking times.*9:40 AM.*10m connection/s,
  );
  await user.click(await row());
  await says(review, /Booked for .*9:40 AM/);
  await click("Remove from itinerary");
  await click("Cancel", await dialog(/Remove/));
  expect(await field("Arrival time", await part(1))).toHaveProperty("value", "09:50");
  await click("Remove from itinerary");
  await click("Remove", await dialog(/Remove/));
  await gone(() => screen.queryByRole("button", { name: /Tokyo → Hakone/ }));
  expect((await read()).visits).toHaveLength(0);
});

test("after its questions, the cursor returns to the journey", async () => {
  await start();
  await add();
  await route(1, "Tokyo", "Odawara", "09:00", "09:45");
  await tick("Booked", await part());
  await save();
  await closed();
  await add();
  await route(1, "Odawara", "Hakone", "10:00", "10:30");
  await save();
  await closed();
  await user.click(await journey(/Tokyo → Odawara/));
  await fill("Arrival time", "10:05", await part());
  await save("Save changes");
  await save("Save anyway");
  await click("Keep overlap");
  await closed();
  const row = await journey(/Tokyo → Odawara/);
  await focused(row);
  expect(row.textContent).toContain("10:05 AM");
});

test("each leg has its own passengers, and only they are in transit that night", async () => {
  await start(connections("Alex", "Maya"));
  await add();
  await route(1, "Tokyo", "Nagoya", "22:00", "06:00");
  await fill("Arrival date", "2027-04-06", await part());
  await click("Maya", await part());
  await says(review, /Alex · Apr 5 · No stay yet → In transit/);
  await click("Add connection");
  await route(2, "Nagoya", "Kyoto", "07:00", "08:30");
  await within(await part(2)).findByText("Passengers · Alex");
  await click("Everyone", await part(2));
  await save();
  await journey(/Tokyo → Kyoto/);
  await viewAs("Maya");
  await says(list, /Nagoya → Kyoto/);
  expect((await list()).textContent).not.toContain("Tokyo");
  const [first, second] = (await read()).journeys[0].legs;
  expect([first.travelerIds, second.travelerIds]).toEqual([[me], undefined]);
  await click("Stays");
  const night = () => document.querySelector(`[data-night="${date}"]`)?.textContent;
  await waitFor(() => expect(night()).toContain("No stay yet"));
  await viewAs("Alex (you)");
  await waitFor(() => expect(night()).toContain("In transit"));
});

test("passengers default to the group the traveler is in when it leaves", async () => {
  const t = connections("Alex", "Maya");
  t.splits.push({
    ...newRow(t),
    title: "Afternoon",
    time: makeRange(date, "12:00", "16:00", t.timeZone),
    paths: [
      { id: "p1", name: "A", travelerIds: [me], visitIds: [] },
      { id: "p2", name: "B", travelerIds: ["maya"], visitIds: [] },
    ],
  });
  await start(t);
  await add();
  await route(1, "Tokyo", "Nara", "13:30", "15:00");
  await says(part, /Passengers · Alex/);
  await save();
  await closed();
  expect((await read()).journeys[0].legs[0].travelerIds).toEqual([me]);
});

test("the second pass of a repeated hour can be chosen, and a failed save keeps the form", async () => {
  await start({
    ...connections(),
    startDate: "2027-11-07",
    endDate: "2027-11-08",
    timeZone: "America/New_York",
  });
  await add();
  await route(1, "A", "B", "01:15", "01:45");
  await select("Arrival · repeated hour", "later");
  await says(part, /1h 30m/);
  failNextSave("Full device");
  await save();
  await says(async () => within(await form()).findByRole("alert"), /Full device/);
  await save();
  await closed();
  await reload();
  await click("Transport");
  await user.click(await journey(/A → B/));
  expect(await field("Arrival · repeated hour")).toHaveProperty("value", "later");
});

test("a removed leg can be restored, and a leg without times invents no connection", async () => {
  await start();
  await add();
  await route(1, "Tokyo", "North", "09:00", "09:30");
  await click("Add connection");
  await route(2, "North", "Central");
  await fill("Departure date", "2027-04-08", await part(2));
  await click("Add connection");
  await route(3, "Central", "South", "10:00", "11:00");
  await fill("Departure date", "2027-04-06", await part(3));
  await save();
  await says(async () => within(await form()).findByRole("alert"), /previous arrival/);
  await fill("Departure date", "2027-04-06", await part(2));
  await waitFor(async () => expect((await form()).textContent).not.toMatch(/\dm connection/));
  await click("Remove", await part(2));
  await says(form, /24h 30m connection/);
  await click("Restore leg · North → Central");
  expect(await field("To", await part(2))).toHaveProperty("value", "Central");
  await waitFor(async () => expect((await form()).textContent).not.toMatch(/\dm connection/));
  await save();
  await closed();
  expect((await read()).visits).toHaveLength(2);
});

test("flights over the date line show the real connection, and one changed ticket leaves the other alone", async () => {
  await start();
  await add();
  for (const [n, from, to, day, time, endDay, end] of [
    [1, "HND", "LAX", "2027-04-07", "00:30", "2027-04-06", "18:30"],
    [2, "LAX", "JFK", "2027-04-06", "22:30", "2027-04-07", "06:45"],
  ] as const) {
    if (n > 1) await click("Add connection");
    const leg = await part(n);
    await select("Transport mode", "Flight", leg);
    await fill("From airport", from, leg);
    await fill("To airport", to, leg);
    await fill("Departure date", day, leg);
    await fill("Arrival date", endDay, leg);
    await fill("Departure time", time, leg);
    await fill("Arrival time", end, leg);
    await tick("Booked", leg);
    await fill("Booking reference", "Test-" + n, leg);
  }
  await says(review, /LAX · 4h connection.*19h 15m/s);
  await save();
  await closed();
  const before = await read();
  await user.click(await journey(/HND → JFK/));
  await fill("Arrival time", "20:30", await part(1));
  await says(review, /LAX · 2h connection/);
  await save("Save changes");
  await says(review, /Your booking won’t change/);
  await save("Save anyway");
  await closed();
  const after = await read();
  const ticket = (t: Trip, n: number) => t.visits.find((v) => v.bookings[0].reference === "Test-" + n)!;
  expect(ticket(after, 2)).toEqual(ticket(before, 2));
  expect(ticket(after, 1).bookings).toEqual(ticket(before, 1).bookings);
  expect(ticket(after, 1).time).not.toEqual(ticket(before, 1).time);
});

test("a walk takes a duration instead of an arrival, and a new mode can be made", async () => {
  await start();
  await add();
  await select("Transport mode", "Walk", await part());
  await fill("From", "Bridge", await part());
  await fill("To", "Museum entrance", await part());
  await fill("Departure time", "08:50", await part());
  await fill("Duration (min)", "15", await part());
  await says(part, /Arrive 9:05 AM/);
  expect(within(await part()).queryByLabelText("Arrival time")).toBeNull();
  await select("Transport mode", "New custom mode…", await part());
  const mode = await dialog(/mode/i);
  await fill("Name", "Rickshaw", mode);
  await click(/^(Add|Save|Create)/, mode);
  await gone(() => screen.queryByRole("dialog", { name: /mode/i }));
  const chosen = async () => {
    const input = (await field("Transport mode", await part())) as unknown as HTMLSelectElement;
    return input.selectedOptions[0].text;
  };
  await waitFor(async () => expect(await chosen()).toBe("Rickshaw"));
  await fill("Arrival time", "09:10", await part());
  await save();
  await closed();
  await says(() => journey(/Bridge → Museum entrance/), /Rickshaw/);
});

test("the list goes by departure, counts bookings and follows the search", async () => {
  const t = connections();
  const transfer = train(t, "airport", "19:00", "20:00");
  transfer.route = { from: "Katong", to: "Changi Airport" };
  transfer.departureZone = transfer.arrivalZone = "Asia/Singapore";
  transfer.time = makeRange(date, "19:00", "20:00", "Asia/Singapore");
  const flight = train(t, "flight", "23:00", "08:00");
  flight.mode = { ...flight.mode, id: "air", name: "Flight", subcategory: "Flight" };
  Object.assign(flight, { route: { from: "SIN", to: "HND" }, booked: true, arrivalDate: "2027-04-06" });
  flight.departureZone = "Asia/Singapore";
  flight.time = {
    start: ticketEndpoint(date, "23:00", flight.departureZone),
    end: ticketEndpoint(flight.arrivalDate, "08:00", flight.arrivalZone),
  };
  const back = (id: string, hours: [string, string], from: string, to: string) => {
    const leg = train(t, id, ...hours);
    leg.date = leg.arrivalDate = "2027-04-07";
    return { ...leg, time: makeRange(leg.date, ...hours, t.timeZone), route: { from, to } };
  };
  const legs = [
    flight,
    transfer,
    back("back", ["16:00", "17:00"], "Nara", "Kyoto"),
    back("out", ["09:00", "10:00"], "Kyoto", "Nara"),
  ];
  await start(legs.reduce((trip, leg) => saveJourney(trip, undefined, [leg]), t));
  const rows = async () => [...(await list()).querySelectorAll("strong")].map((row) => row.textContent);
  const days = async () => (await within(await list()).findAllByRole("heading")).map((d) => d.textContent);
  expect(await rows()).toEqual(["Katong → Changi Airport", "SIN → HND", "Kyoto → Nara", "Nara → Kyoto"]);
  expect(await days()).toEqual([expect.stringContaining("Apr 5"), expect.stringContaining("Apr 7")]);
  const night = await journey(/SIN → HND/);
  expect([...night.querySelectorAll("time")].map((time) => time.textContent)).toEqual([
    "11:00 PM",
    "8:00 AM",
  ]);
  expect(night.textContent).toMatch(/Apr 6.*8h|8h.*Apr 6/);
  await screen.findByText("1 booked · 3 planned");
  await fill("Search transport", "Nara");
  expect(await rows()).toHaveLength(2);
  expect(await days()).toHaveLength(1);
  await screen.findByText("0 booked · 2 planned");
});

test("a connection waiting for its time is found in the Library, and keeps its legs and tickets", async () => {
  const t = connections();
  const first = { ...train(t, "first", "09:00", "09:40"), booked: true, reference: "KEEP-123" };
  first.route = { from: "Tokyo", to: "Odawara" };
  const second = { ...train(t, "second", "10:00", "10:30"), service: "Local express", time: undefined };
  second.route = { from: "Odawara", to: "Hakone" };
  const plan = saveJourney(t, undefined, [first, second]);
  await open(plan);
  await select("Library type", "transport");
  await fill("Search transport", "local express");
  const row = () => journey(/Tokyo → Hakone/);
  await says(row, /Set time/);
  await user.click(await row());
  const pending = await field("Departure time", await part(2));
  await focused(pending);
  await fill("Departure time", "10:00", await part(2));
  await fill("Arrival time", "10:30", await part(2));
  await save("Save changes");
  await closed();
  const saved = await read();
  expect(saved.journeys.map((j) => j.id)).toEqual([plan.journeys[0].id]);
  expect(saved.visits.map((v) => v.id)).toEqual(["first", "second"]);
  expect(saved.visits[0].bookings).toEqual(plan.visits[0].bookings);
  await click("Transport");
  await says(row, /1 of 2 booked/);
  await says(row, /20m connection/);
});

test("a changed route is marked on the Transport page and in the Library", async () => {
  let t = connections();
  for (const id of ["route-only", "both"]) {
    const booked = { ...train(t, id, "09:00", "09:40"), booked: true, service: id };
    t = saveJourney(t, undefined, [booked]);
    const time = id === "both" ? makeRange(date, "09:00", "09:50", t.timeZone) : booked.time;
    t = saveJourney(t, t.journeys.at(-1), [{ ...booked, route: { from: "North", to: "West" }, time }]);
  }
  await open(t);
  const warnings = async () =>
    [...(await list()).querySelectorAll(".booking-warning")].map((warning) => warning.textContent);
  await select("Library type", "transport");
  expect(await warnings()).toEqual(["Check booked route", "Check booking times and route"]);
  await click("Transport");
  await waitFor(async () =>
    expect(await warnings()).toEqual([
      expect.stringMatching(/Check booked route · Original ticket · North → South/),
      expect.stringMatching(/Check booking times and route · Original ticket · North → South/),
    ]),
  );
});

test("a custom mode is used again by other routes, and can be canceled and deleted", async () => {
  await start();
  await add();
  const modes = async () => (await field("Transport mode")) as unknown as HTMLSelectElement;
  const listed = async () => [...(await modes()).options].map((option) => option.text);
  const make = async (then: string) => {
    await select("Transport mode", "new");
    const mode = await dialog("New transport mode");
    await fill("Name", "Regional train", mode);
    await click(then, mode);
    await gone(() => screen.queryByRole("dialog", { name: "New transport mode" }));
  };
  await make("Cancel");
  expect(await listed()).not.toContain("Regional train");
  await make("Save transport mode");
  expect((await modes()).selectedOptions[0].text).toBe("Regional train");
  // Made-up places, because the time zone of a real one would arrive while the form is filled in.
  await route(1, "North gate", "South gate", "08:30", "09:15");
  await save();
  await closed();
  await add();
  await select("Transport mode", "Regional train");
  await route(1, "South gate", "North gate", "11:00", "11:45");
  await save();
  await closed();
  const { visits, activities } = await read();
  expect(new Set(visits.map((v) => "activityId" in v.plan && v.plan.activityId)).size).toBe(1);
  expect(activities.filter((a) => a.name === "Regional train")).toHaveLength(1);

  await add();
  await select("Transport mode", "new");
  await fill("Name", "City shuttle", await dialog("New transport mode"));
  await click("Save transport mode");
  await click("Edit mode");
  const edit = await dialog(/transport mode/);
  await click("Delete mode", edit);
  await click("Delete", edit);
  await waitFor(async () => expect(await listed()).not.toContain("City shuttle"));
});
