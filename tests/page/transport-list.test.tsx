import { expect, test } from "vitest";
import { emptyTrip, makeRange, ticketEndpoint, timedLegs, type Trip, type LegId } from "../../lib/model";
import { type LegPlan, saveTransport } from "../../lib/planning";
import { sampleTrip } from "../../lib/sampleTrip";
import {
  button,
  change,
  click,
  dialog,
  done,
  field,
  fill,
  gone,
  me,
  moreDetails,
  noPanel,
  noWindow,
  open,
  openLine,
  panel,
  popup,
  read,
  says,
  screen,
  select,
  travelBy,
  user,
  waitFor,
  within,
} from "./app";
import { idFor, traveler } from "../ids";

const date = "2027-04-05";
function connections(...names: string[]) {
  const t = emptyTrip({ ...sampleTrip, id: idFor("fictional"), title: "Tokyo connections" });
  t.travelers = names.map((name, i) => traveler(t, name, i ? idFor(name.toLowerCase()) : me));
  return t;
}
function train(t: Trip, id: LegId, start: string, end: string): LegPlan {
  return {
    id,
    mode: { name: "Train", type: "Train" },
    route: { from: "North", to: "South" },
    time: makeRange(date, start, end, t.timeZone),
    date,
    arrivalDate: date,
    departureZone: t.timeZone,
    arrivalZone: t.timeZone,
    booked: false,
  };
}

const list = () => screen.findByRole("list", { name: "Transport" });
const transport = (name: RegExp) => button(name);
async function start(trip = connections()) {
  await open(trip);
  await click("Transport");
}
async function add() {
  await click("Add transport");
  await moreDetails();
}
async function save() {
  await click(/^Add to /, await panel());
}
async function route(from: string, to: string, departure?: string, arrival?: string) {
  await change("From and to", { From: from, To: to });
  await noWindow();
  if (!departure) return;
  await change("Day and time", { Depart: departure, ...(arrival && { Arrive: arrival }) });
}
const openPart = async (name: RegExp) =>
  user.click(await button(name, await within(await panel()).findByRole("list", { name: "Legs" })));
test("a walk takes a duration instead of an arrival, and a new mode can be made", async () => {
  await start();
  await add();
  await travelBy("Walk");
  await noWindow();
  await change("From and to", { From: "Bridge", To: "Museum entrance" });
  await noWindow();
  await openLine("Day and time");
  await fill("Depart", "08:50");
  await fill("Duration (min)", "15");
  await says(popup, /Arrive 9:05 AM/);
  expect(screen.queryByLabelText("Arrive")).toBeNull();
  await done();
  await noWindow();
  await openLine("Kind of transport");
  await select("Mode", "New custom mode…");
  const mode = await dialog(/mode/i);
  await fill("Name", "Rickshaw", mode);
  await click(/^(Add|Save|Create)/, mode);
  await gone(() => screen.queryByRole("dialog", { name: /transport mode/i }));
  const chosen = async () => {
    const input = (await field("Mode")) as unknown as HTMLSelectElement;
    return input.selectedOptions[0].text;
  };
  await waitFor(async () => expect(await chosen()).toBe("Rickshaw"));
  await done();
  await noWindow();
  await change("Day and time", { Arrive: "09:10" });
  await noWindow();
  await save();
  await noPanel();
  await says(() => transport(/Bridge → Museum entrance/), /Rickshaw/);
});

test("the list goes by departure, counts bookings and follows the search", async () => {
  const t = connections();
  const transfer = train(t, idFor("airport"), "19:00", "20:00");
  transfer.route = { from: "Katong", to: "Changi Airport" };
  transfer.departureZone = transfer.arrivalZone = "Asia/Singapore";
  transfer.time = makeRange(date, "19:00", "20:00", "Asia/Singapore");
  const flight = train(t, idFor("flight"), "23:00", "08:00");
  flight.mode = { name: "Flight", type: "Flight" };
  Object.assign(flight, { route: { from: "SIN", to: "HND" }, booked: true, arrivalDate: "2027-04-06" });
  flight.departureZone = "Asia/Singapore";
  flight.time = {
    start: ticketEndpoint(date, "23:00", flight.departureZone),
    end: ticketEndpoint(flight.arrivalDate, "08:00", flight.arrivalZone),
  };
  const back = (id: string, hours: [string, string], from: string, to: string) => {
    const leg = train(t, idFor(id), ...hours);
    leg.date = leg.arrivalDate = "2027-04-07";
    return { ...leg, time: makeRange(leg.date, ...hours, t.timeZone), route: { from, to } };
  };
  const legs = [
    flight,
    transfer,
    back("back", ["16:00", "17:00"], "Nara", "Kyoto"),
    back("out", ["09:00", "10:00"], "Kyoto", "Nara"),
  ];
  await start(legs.reduce((trip, leg) => saveTransport(trip, undefined, [leg]), t));
  const rows = async () => [...(await list()).querySelectorAll("strong")].map((row) => row.textContent);
  const days = async () => (await within(await list()).findAllByRole("heading")).map((d) => d.textContent);
  expect(await rows()).toEqual(["Katong → Changi Airport", "SIN → HND", "Kyoto → Nara", "Nara → Kyoto"]);
  expect(await days()).toEqual([expect.stringContaining("Apr 5"), expect.stringContaining("Apr 7")]);
  const night = await transport(/SIN → HND/);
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
  const first = { ...train(t, idFor("first"), "09:00", "09:40"), booked: true, reference: "KEEP-123" };
  first.route = { from: "Tokyo", to: "Odawara" };
  const second = {
    ...train(t, idFor("second"), "10:00", "10:30"),
    service: "Local express",
    time: undefined,
  };
  second.route = { from: "Odawara", to: "Hakone" };
  const plan = saveTransport(t, undefined, [first, second]);
  await open(plan);
  await select("Library type", "transport");
  await fill("Search transport", "local express");
  const row = () => transport(/Tokyo → Hakone/);
  await says(row, /Times pending/);
  await user.click(await row());
  await openPart(/Odawara → Hakone.*Times pending/);
  await change("Day and time", { Depart: "10:00", Arrive: "10:30" });
  await noWindow();
  const saved = await read();
  expect(saved.transport.map((j) => j.id)).toEqual([plan.transport[0].id]);
  expect(timedLegs(saved).map((l) => l.id)).toEqual([idFor("first"), idFor("second")]);
  expect(timedLegs(saved)[0].booking).toEqual(timedLegs(plan)[0].booking);
  await click("Transport");
  await says(row, /1 of 2 booked/);
  await says(row, /20m connection/);
});

test("a changed route is marked on the Transport page and in the Library", async () => {
  let t = connections();
  for (const id of ["route-only", "both"]) {
    const booked = { ...train(t, idFor(id), "09:00", "09:40"), booked: true, service: id };
    t = saveTransport(t, undefined, [booked]);
    const time = id === "both" ? makeRange(date, "09:00", "09:50", t.timeZone) : booked.time;
    t = saveTransport(t, t.transport.at(-1), [{ ...booked, route: { from: "North", to: "West" }, time }]);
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
  await openLine("Kind of transport");
  const modes = async () => (await field("Mode")) as unknown as HTMLSelectElement;
  const listed = async () => [...(await modes()).options].map((option) => option.text);
  const make = async (then: string) => {
    await select("Mode", "new");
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
  await done();
  await noWindow();
  await route("North gate", "Garden gate", "08:30", "09:15");
  await noWindow();
  await save();
  await noPanel();
  await add();
  await travelBy("Regional train");
  await noWindow();
  await route("Garden gate", "North gate", "11:00", "11:45");
  await noWindow();
  await save();
  await noPanel();
  const trip = await read();
  expect(trip.modes.map((m) => m.name)).toEqual(["Regional train"]);
  expect(trip.transport.map((j) => j.legs[0]!.modeId)).toEqual([trip.modes[0]!.id, trip.modes[0]!.id]);

  await add();
  await openLine("Kind of transport");
  await select("Mode", "new");
  await fill("Name", "City shuttle", await dialog("New transport mode"));
  await click("Save transport mode");
  await click("Edit mode");
  const edit = await dialog(/transport mode/);
  await click("Delete mode", edit);
  await click("Delete", edit);
  await waitFor(async () => expect(await listed()).not.toContain("City shuttle"));
});
