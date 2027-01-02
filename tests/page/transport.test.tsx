import { expect, test } from "vitest";
import { coverage } from "../../lib/stays";
import { emptyTrip, makeRange, newRow, timedLegs, type Trip, type LegId } from "../../lib/model";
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
  const leg = await lastLeg();
  await fill("To", to, leg);
  if (!departure) return;
  await fill("Depart", departure, leg);
  await fill("Arrive", arrival!, leg);
}
async function book(reference: string) {
  const window = await openLine("Booking");
  await fill("Confirmation number", reference, window);
  await done();
  await noWindow();
}
const legs = async (place = panel) => within(await place()).findByRole("list", { name: "Legs" });
const lastLeg = async () =>
  within(await legs())
    .getAllByRole("group", { name: /→/ })
    .at(-1)!;
const openLeg = async (name: RegExp) => {
  const leg = await within(await legs()).findByRole("group", { name });
  const row = within(leg).getAllByRole("button")[0];
  if (row.ariaExpanded !== "true") await user.click(row);
  return leg;
};
const leave = async () => user.click((await panel()).querySelector("h2")!);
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
  await focused(await field("To"));
  await fill("To", "Hakone");
  await fill("Depart", "09:30");
  await fill("Arrive", "10:00");
  await save();
  await wrong("time", /before the previous arrival/);
  await fill("Depart", "10:00");
  await fill("Arrive", "10:30");
  await click(/^Odawara → Hakone/, await panel());
  await fill("Arrive", "10:10", await openLeg(/Tokyo → Odawara/));
  await save();
  const second = await openLeg(/Odawara → Hakone/);
  await says(() => second, /before the previous arrival/);
  await focused(await field("Depart", second));
});

test("moving a booked leg asks first and keeps the original ticket", async () => {
  await start();
  await add();
  await route("Tokyo", "Odawara", "09:00", "09:40");
  await noWindow();
  await book("DEMO-33");
  await connect("Hakone", "10:00", "10:30");
  await select("Mode", "Bus", await lastLeg());
  await save();
  await noPanel();

  await openTransport(/Tokyo → Hakone/);
  await says(panel, /20m in Odawara/);
  await openLeg(/Tokyo → Odawara/);
  await fill("Arrive", "10:10");
  await leave();
  await says(problem, /before the previous arrival/);
  await fill("Arrive", "09:50");
  await leave();
  const question = await dialog(/booked/);
  await click("Cancel", question);
  expect(await field("Arrive")).toHaveProperty("value", "09:50");
  await leave();
  await click(/Confirm|Move/, await dialog(/booked/));
  await says(() => openLeg(/Tokyo → Odawara/), /Booked for .*9:40 AM/);
  await says(panel, /10m in Odawara/);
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
  await click("More details", await lastLeg());
  await tick("Maya", await lastLeg());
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
  expect((await legs()).textContent).not.toMatch(/ in (North|Central)/);
  await click("Remove this leg", await openLeg(/North → Central/));
  await click("Remove", await dialog(/Remove North → Central/));
  await says(panel, /No leg from North to Central|24h 30m/);
  await click("Undo");
  const back = await openLeg(/North → Central/);
  expect(await field("Day", back)).toHaveProperty("value", "2027-04-06");
  expect(await field("Depart", back)).toHaveProperty("value", "");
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
  const second = await lastLeg();
  expect(await field("Day", second)).toHaveProperty("value", "2027-04-06");
  await fill("To airport", "JFK", second);
  await fill("Depart", "22:30", second);
  await fill("Arrive", "06:45", second);
  expect(await field("Arrival day", second)).toHaveProperty("value", "2027-04-07");
  await fill("Confirmation number", "Test-2", second);
  await says(panel, /19h 15m in total.*4h in LAX/s);
  await save();
  await noPanel();
  const before = await read();
  await openTransport(/HND → JFK/);
  await fill("Arrive", "20:30", await openLeg(/HND → LAX/));
  await leave();
  await click(/Confirm|Move/, await dialog(/booked/));
  await says(panel, /2h in LAX/);
  const after = await read();
  const ticket = (t: Trip, n: number) => timedLegs(t).find((l) => l.booking?.reference === "Test-" + n)!;
  expect(ticket(after, 2)).toEqual(ticket(before, 2));
  expect(ticket(after, 1).booking).toEqual(ticket(before, 1).booking);
  expect(ticket(after, 1).time).not.toEqual(ticket(before, 1).time);
});
