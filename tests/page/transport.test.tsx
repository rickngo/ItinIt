import { expect, test } from "vitest";
import { coverage } from "../../lib/stays";
import {
  emptyTrip,
  makeRange,
  newRow,
  ticketEndpoint,
  timedLegs,
  type Trip,
  type LegId,
} from "../../lib/model";
import { type LegPlan, saveTransport } from "../../lib/planning";
import { sampleTrip } from "../../lib/sampleTrip";
import {
  button,
  change,
  click,
  dialog,
  done,
  failNextSave,
  field,
  fill,
  focused,
  gone,
  hold,
  line,
  me,
  moreDetails,
  noAddWindow,
  noPanel,
  noWindow,
  open,
  openLine,
  panel,
  popup,
  read,
  reload,
  says,
  screen,
  select,
  tick,
  travelBy,
  user,
  viewAs,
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
const openTransport = async (name: RegExp) => user.click(await transport(name));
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
async function connect(to: string, departure?: string, arrival?: string) {
  await click("Add connection", await panel());
  await fill("To", to);
  await done();
  await noWindow();
  if (departure) await change("Day and time", { Depart: departure, Arrive: arrival! });
}
async function book(reference: string) {
  const window = await openLine("Booking");
  await fill("Confirmation number", reference, window);
  await done();
  await noWindow();
}
const whole = async () => user.click(await line("Leg of"));
const openPart = async (name: RegExp) =>
  user.click(await button(name, await within(await panel()).findByRole("list", { name: "Legs" })));
const problem = async () => within(await panel()).findByRole("alert");

test("a train without times keeps its details and its day, and leaves the night open", async () => {
  await start();
  await add();
  await route("Tokyo", "Kyoto");
  await change("Kind of transport", { "Train number": "Test 21" });
  await change("Notes", { Notes: "Meet at north gate" });
  await save();
  await noPanel();
  await says(() => transport(/Tokyo → Kyoto/), /Anytime/);
  const saved = await read();
  expect(timedLegs(saved)).toHaveLength(0);
  expect(coverage(saved)[0].status).toBe("No stay yet");
  await reload();
  await click("Transport");
  await openTransport(/Tokyo → Kyoto/);
  await says(() => line("Kind of transport"), "Test 21");
  await says(() => line("Notes"), "Meet at north gate");
  await change("Notes", { Notes: "Meet at garden gate" });
  await noWindow();
  expect((await read()).transport[0].legs[0].notes).toBe("Meet at garden gate");
});

test("the first and last day suggest transport until it is added in any way, or closed", async () => {
  await open(connections());
  const there = () => screen.queryByRole("button", { name: "Add transport there" });
  const back = () => screen.queryByRole("button", { name: "Add transport back" });
  await click("Add transport there");
  expect((await field("Day")).value).toBe((await read()).startDate);
  await user.keyboard("{Escape}");
  expect(there()).toBeTruthy();
  await click("Add transport");
  await fill("From", "Porto");
  await fill("To", "Lisbon");
  await click("Train", await popup());
  await click("Add transport", await popup());
  await gone(there);
  expect(back()).toBeTruthy();
  await click("Close Add transport back");
  await gone(back);
  await reload();
  await button("Undo");
  expect(there()).toBeNull();
  expect(back()).toBeNull();
});

test("transport is added in its window, which names what is missing and keeps what was entered", async () => {
  await start();
  await click("Add transport");
  await click("Add transport", await popup());
  await says(popup, /Enter both the departure and arrival locations/);
  await focused(await field("From"));
  await fill("From", "North gate");
  await fill("To", "Garden gate");
  await fill("Depart", "09:00");
  await click("Add transport", await popup());
  await says(popup, /Enter both times/);
  await focused(await field("Arrive"));
  await user.keyboard("{Escape}");
  await click("Resume");
  await says(() => line("From and to"), /North gate.*Garden gate/);
  await click("Cancel", await panel());

  await click("Add transport");
  await fill("From", "North gate");
  await fill("To", "Garden gate");
  await click("Walk", await popup());
  await fill("Depart", "09:00");
  await fill("Duration (min)", "20");
  await user.keyboard("{Enter}");
  await noAddWindow();
  await transport(/North gate → Garden gate/);
  await click("Add transport");
  await fill("From", "Garden gate");
  await fill("To", "East gate");
  await fill("Depart", "09:10");
  await fill("Arrive", "09:30");
  await user.keyboard("{Enter}");
  await click("Adjust time", await dialog(/overlaps/));
  await fill("Depart", "09:20");
  await done();
  await noWindow();
  await save();
  await noPanel();
  expect(timedLegs(await read())).toHaveLength(2);
});

test("what the app recognizes later leaves a message in Add transport where it is", async () => {
  await start();
  const answer = hold("/api/places");
  await click("Add transport");
  await fill("From", "North gate");
  await fill("To", "Lisbon");
  await fill("Depart", "09:00");
  await fill("Arrive", "08:00");
  await fill("Day", "2026-01-01");
  await field("Arrival day");
  await click("Add transport", await popup());
  await says(popup, /departure date within the trip/);
  answer();
  await gone(() => screen.queryByLabelText("Arrival day"));
  await says(popup, /departure date within the trip/);
  await fill("Day", date);
  expect((await popup()).textContent).not.toMatch(/departure date within the trip/);
});

test("a walk can be changed again while it is still being saved", async () => {
  await start();
  await click("Add transport");
  await fill("From", "Hotel door");
  await fill("To", "Night market");
  await click("Walk", await popup());
  await fill("Depart", "09:00");
  await fill("Duration (min)", "20");
  const answer = hold("/api/trips");
  await user.keyboard("{Enter}");
  await openTransport(/Hotel door → Night market/);
  await change("Notes", { Notes: "Along the river" });
  await noWindow();
  answer();
  const [walk] = timedLegs(await read());
  expect(walk).toMatchObject({ notes: "Along the river", duration: 20 });
});

test("Other opens the kinds of transport beside what was entered", async () => {
  await start();
  await click("Add transport");
  await fill("From", "North gate");
  await click("Other", await popup());
  await field("Mode", await popup());
  await says(() => line("From and to"), /North gate/);
});

test("an error opens the window at fault and puts the cursor in the field", async () => {
  await start();
  await add();
  const wrong = async (name: string, error: RegExp) => {
    await says(problem, error);
    await focused((await panel()).querySelector(`[data-field="${name}"]`));
  };
  await save();
  await wrong("from", /departure and arrival locations/);
  await fill("From", "Tokyo");
  await fill("To", "Odawara");
  await done();
  await noWindow();
  await change("Day and time", { Depart: "09:00" });
  await wrong("arrivalTime", /Enter both times/);
  await fill("Arrive", "09:40");
  await fill("Day", "2026-01-01");
  await done();
  await wrong("date", /departure date within the trip/);
  await fill("Day", date);
  await done();
  await noWindow();
  await click("Add connection", await panel());
  expect(await field("From")).toHaveProperty("value", "Odawara");
  await fill("To", "Hakone");
  await done();
  await noWindow();
  await change("Day and time", { Depart: "09:30", Arrive: "10:00" });
  await wrong("time", /before the previous arrival/);
  await fill("Depart", "10:00");
  await fill("Arrive", "10:30");
  await done();
  await whole();
  await openPart(/Tokyo → Odawara/);
  await change("Day and time", { Arrive: "10:10" });
  await noWindow();
  await save();
  await wrong("time", /before the previous arrival/);
  expect((await panel()).querySelector("h2")!.textContent).toBe("Odawara → Hakone");
});

test("moving a booked leg asks first and keeps the original ticket", async () => {
  await start();
  await add();
  await route("Tokyo", "Odawara", "09:00", "09:40");
  await noWindow();
  await book("DEMO-33");
  await connect("Hakone", "10:00", "10:30");
  await noWindow();
  await travelBy("Bus");
  await noWindow();
  await save();
  await noPanel();

  await openTransport(/Tokyo → Hakone/);
  await says(panel, /20m between legs in Odawara/);
  await openPart(/Tokyo → Odawara/);
  await change("Day and time", { Arrive: "10:10" });
  await says(problem, /Odawara → Hakone · .*before the previous arrival/);
  await fill("Arrive", "09:50");
  await done();
  const question = await dialog(/booked/);
  await click("Cancel", question);
  expect(await field("Arrive")).toHaveProperty("value", "09:50");
  await done();
  await click(/Confirm|Move/, await dialog(/booked/));
  await noWindow();
  await says(() => line("Booking"), /Booked for .*9:40 AM/);
  await whole();
  await says(panel, /10m between legs in Odawara/);
  await reload();
  await click("Transport");
  await says(() => transport(/Tokyo → Hakone/), /Check booking times.*9:40 AM/);

  await openTransport(/Tokyo → Hakone/);
  await click("Remove from itinerary");
  await says(() => dialog(/Remove/), /DEMO-33.*won’t be canceled/);
  await click("Cancel", await dialog(/Remove/));
  await click("Remove from itinerary");
  await click("Remove", await dialog(/Remove/));
  await gone(() => screen.queryByRole("button", { name: /Tokyo → Hakone/ }));
  expect(timedLegs(await read())).toHaveLength(0);
});

test("new transport waits as a draft while other transport is open, and its question can be answered later", async () => {
  await start();
  await add();
  await route("Kyoto", "Osaka", "09:00", "09:45");
  await noWindow();
  await save();
  await noPanel();
  await add();
  await route("Osaka", "Nara", "09:30", "10:30");
  await noWindow();
  await openTransport(/Kyoto → Osaka/);
  await click("Close panel", await panel());
  await click("Resume");
  await says(() => line("Day and time"), /9:30–10:30 AM/);
  await save();
  await click("Keep overlap");
  await noPanel();
  const row = await transport(/Osaka → Nara/);
  await focused(row);
  expect(row.textContent).toContain("10:30 AM");
});

test("each leg has its own travelers, and only they are in transit that night", async () => {
  await start(connections("Alex", "Maya"));
  await add();
  await route("Tokyo", "Nagoya");
  await openLine("Day and time");
  await fill("Depart", "22:00");
  await fill("Arrive", "06:00");
  await fill("Arrival day", "2027-04-06");
  await done();
  await noWindow();
  await tick("Maya", await openLine("Traveling"));
  await says(popup, /Alex · Apr 5 · No stay yet → In transit/);
  await done();
  await says(() => line("Traveling"), "Alex");
  await connect("Kyoto", "07:00", "08:30");
  await says(() => line("Traveling"), "Alex");
  await tick("Maya", await openLine("Traveling"));
  await done();
  await whole();
  await says(() => line("Traveling"), "Varies by leg");
  await save();
  await noPanel();
  await transport(/Tokyo → Kyoto/);
  await viewAs("Maya");
  await says(list, /Nagoya → Kyoto/);
  expect((await list()).textContent).not.toContain("Tokyo");
  const [first, second] = (await read()).transport[0].legs;
  expect([first.travelerIds, second.travelerIds]).toEqual([[me], undefined]);
  await click("Stays");
  const night = () => document.querySelector(`[data-night="${date}"]`)?.textContent;
  await waitFor(() => expect(night()).toContain("No stay yet"));
  await viewAs("Alex (you)");
  await waitFor(() => expect(night()).toContain("In transit"));
});

test("travelers default to the group that somebody is in when it leaves", async () => {
  const t = connections("Alex", "Maya");
  t.separatePlans.push({
    ...newRow(t),
    title: "Afternoon",
    time: makeRange(date, "12:00", "16:00", t.timeZone),
    paths: [
      { id: idFor("p1"), name: "A", travelerIds: [me] },
      { id: idFor("p2"), name: "B", travelerIds: [idFor("maya")] },
    ],
  });
  await start(t);
  await add();
  await says(() => line("Traveling"), "Everyone");
  await route("Tokyo", "Nara", "13:30", "15:00");
  await says(() => line("Traveling"), "Alex");
  await save();
  await noPanel();
  expect((await read()).transport[0].legs[0].travelerIds).toEqual([me]);
});

test("the second pass of a repeated hour can be chosen, and a failed save keeps the draft", async () => {
  await start({
    ...connections(),
    startDate: "2027-11-07",
    endDate: "2027-11-08",
    timeZone: "America/New_York",
  });
  await add();
  await route("A", "B");
  await openLine("Day and time");
  await fill("Depart", "01:15");
  await fill("Arrive", "01:45");
  await select("Arrival · repeated hour", "later");
  await says(popup, /1h 30m/);
  await done();
  await noWindow();
  failNextSave("Full device");
  await save();
  await says(problem, /Full device/);
  await save();
  await noPanel();
  await reload();
  await click("Transport");
  await openTransport(/A → B/);
  await openLine("Day and time");
  expect(await field("Arrival · repeated hour")).toHaveProperty("value", "later");
});

test("a removed leg comes back with Undo, and a leg without times invents no connection", async () => {
  const t = connections();
  const plan = (id: string, day: string, from: string, to: string, hours?: [string, string]) => ({
    ...train(t, idFor(id), "09:00", "10:00"),
    route: { from, to },
    date: day,
    arrivalDate: day,
    time: hours && makeRange(day, ...hours, t.timeZone),
  });
  await start(
    saveTransport(t, undefined, [
      plan("one", date, "Tokyo", "North", ["09:00", "09:30"]),
      plan("two", "2027-04-06", "North", "Central"),
      plan("three", "2027-04-06", "Central", "South", ["10:00", "11:00"]),
    ]),
  );
  await openTransport(/Tokyo → South/);
  await says(panel, /Times pending/);
  expect((await panel()).textContent).not.toMatch(/between/);
  await openPart(/North → Central/);
  await click("Remove this leg");
  await click("Remove", await dialog(/Remove North → Central/));
  await says(panel, /24h 30m between legs in Central/);
  await click("Undo");
  await openPart(/North → Central/);
  await says(() => line("Day and time"), /Apr 6.*Anytime/);
  expect(timedLegs(await read())).toHaveLength(2);
});

test("flights over the date line show the real connection, and one changed ticket leaves the other alone", async () => {
  await start();
  await add();
  await travelBy("Flight");
  await noWindow();
  await change("From and to", { "From airport": "HND", "To airport": "LAX" });
  await noWindow();
  const times = async (day: string, time: string, endDay: string, end: string) => {
    await openLine("Day and time");
    await fill("Day", day);
    await tick("Arrives on another day");
    await fill("Arrival day", endDay);
    await fill("Depart", time);
    await fill("Arrive", end);
    await done();
    await noWindow();
  };
  await times("2027-04-07", "00:30", "2027-04-06", "18:30");
  await book("Test-1");
  await click("Add connection", await panel());
  await fill("To airport", "JFK");
  await done();
  await noWindow();
  await times("2027-04-06", "22:30", "2027-04-07", "06:45");
  await book("Test-2");
  await whole();
  await says(panel, /19h 15m in total.*4h between flights in LAX/s);
  await save();
  await noPanel();
  const before = await read();
  await openTransport(/HND → JFK/);
  await openPart(/HND → LAX/);
  await change("Day and time", { Arrive: "20:30" });
  await click(/Confirm|Move/, await dialog(/booked/));
  await noWindow();
  await whole();
  await says(panel, /2h between flights in LAX/);
  const after = await read();
  const ticket = (t: Trip, n: number) => timedLegs(t).find((l) => l.booking?.reference === "Test-" + n)!;
  expect(ticket(after, 2)).toEqual(ticket(before, 2));
  expect(ticket(after, 1).booking).toEqual(ticket(before, 1).booking);
  expect(ticket(after, 1).time).not.toEqual(ticket(before, 1).time);
});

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
