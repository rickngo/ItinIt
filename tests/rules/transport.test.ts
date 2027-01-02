import { expect, test } from "vitest";
import {
  agendaItems,
  emptyTrip,
  makeRange,
  newRow,
  ticketEndpoint,
  transportLeg,
  travelClock,
  validateTrip,
  type Trip,
  type LegId,
  type TravelerId,
} from "../../lib/model";
import { changeNight, mergeEdit, moveItem, saveTransport, type LegPlan } from "../../lib/planning";
import { coverage } from "../../lib/stays";
import { blankLeg, type Clock, type LegDraft } from "../../components/transport/transportDraft";
import { inspectLegs } from "../../components/transport/inspectLegs";
import { sampleTrip } from "../../lib/sampleTrip";
import { sleepingApart } from "../trips";
import { idFor, me, traveler } from "../ids";

const date = "2027-04-05";
function trip(group = false) {
  const t = emptyTrip({ ...sampleTrip, id: idFor("fictional"), title: "Tokyo connections" });
  if (group) t.travelers = [traveler(t, "Alex", me), traveler(t, "Maya", idFor("maya"))];
  return t;
}
function train(t: Trip, id: LegId, start: string, end: string, people?: TravelerId[]): LegPlan {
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
    travelerIds: people,
  };
}
test("requires a single overnight leg, preserves overrides, and rejects broken or competing transport edits", () => {
  const t = trip(true);
  const first = train(t, idFor("one"), "23:00", "02:00", [me]);
  const second = train(t, idFor("two"), "27:00", "30:00");
  const saved = saveTransport(t, undefined, [first, second]);
  expect(coverage(saved, me)[0].status).toBe("No stay yet");
  const full = train(t, idFor("one"), "23:00", "05:00", [me]);
  const automatic = saveTransport(saved, saved.transport[0], [full]);
  expect(coverage(automatic, me)[0].status).toBe("In transit");
  expect(coverage(automatic, idFor("maya"))[0].status).toBe("No stay yet");
  const manual = changeNight(saved, date, me, "No stay needed");
  expect(coverage(saveTransport(manual, manual.transport[0], [full]), me)[0].status).toBe("No stay needed");
  expect(() => saveTransport(saved, saved.transport[0], [full, second])).toThrow(/before/);
  expect(() => saveTransport(t, undefined, [{ ...first, travelerIds: [idFor("missing")] }])).toThrow(
    /who’s on this/,
  );
  const moved = moveItem(saved, idFor("two"), { date: "2027-04-06", time: "04:00" });
  const other = saveTransport(saved, saved.transport[0], [{ ...first, notes: "private" }, second]);
  expect(() => mergeEdit(saved, other, mergeEdit(saved, moved, saved))).toThrow(/Someone else changed/);
  const bad = structuredClone(saved);
  bad.transport[0].legs.push(structuredClone(bad.transport[0].legs[0]));
  expect(() => validateTrip(bad)).toThrow(/only one/);
});

test("clocks follow only the passenger through the date line and each connecting landing", () => {
  const t = trip(true);
  const flight = (id: string, from: string, to: string, depart: string, arrive: string): LegPlan => ({
    ...train(t, idFor(id), "10:00", "13:00", [idFor("maya")]),
    mode: { name: "Flight", type: "Flight" },
    route: { from, to },
    time: {
      start: ticketEndpoint(depart.slice(0, 10), depart.slice(11), from),
      end: ticketEndpoint(arrive.slice(0, 10), arrive.slice(11), to),
    },
  });
  const a = flight("one", "Asia/Tokyo", "America/Los_Angeles", "2027-04-07T00:30", "2027-04-06T18:30");
  const b = flight("two", "America/Los_Angeles", "America/New_York", "2027-04-06T22:30", "2027-04-07T06:45");
  const next = saveTransport(t, undefined, [a, b]);
  expect(travelClock(next, idFor("maya")).changes.map((c) => c.zone)).toEqual([
    "America/Los_Angeles",
    "America/New_York",
  ]);
  expect(travelClock(next, me).changes).toEqual([]);
  expect(agendaItems(next, me)).toHaveLength(0);
  expect(agendaItems(next, idFor("maya"))).toHaveLength(2);
  const withVisit = structuredClone(next);
  withVisit.activities.push({
    ...newRow(t, idFor("museum")),
    name: "Museum",
    kind: "activity",
  });
  withVisit.visits.push({
    ...newRow(t, idFor("opening")),
    plan: { kind: "activity", activityId: idFor("museum") },
    time: makeRange("2027-04-07", "09:00", "10:00", t.timeZone),
    bookings: [],
  });
  const ride = train(t, idFor("cab"), "09:00", "10:00", [idFor("maya")]);
  ride.time = makeRange("2027-04-07", "09:15", "09:45", "America/New_York");
  const withRide = saveTransport(withVisit, undefined, [ride]);
  for (const person of [undefined, idFor("maya")]) {
    const visit = agendaItems(withRide, person).find((v) => v.id === idFor("opening"))!;
    expect(visit).toMatchObject({ time: "09:00", conflictIds: [idFor("cab")] });
  }
  expect(agendaItems(withRide, me)[0]).toMatchObject({ conflict: false });
  const edited = saveTransport(next, next.transport[0], [
    { ...a, time: undefined },
    { ...b, time: undefined },
  ]);
  expect(travelClock(edited, idFor("maya")).changes).toMatchObject([{ timed: false }, { timed: false }]);
  expect(agendaItems(edited, idFor("maya"))).toHaveLength(0);
});

test("names the field that keeps a leg from being saved", () => {
  const t = { ...trip(), startDate: "2027-03-14", endDate: "2027-03-16", timeZone: "America/New_York" };
  const mode = (type: string) => ({ name: type, type });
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

  expect(check(draft(), draft({ start: at("09:30"), end: at("11:00") }))).toMatchObject({
    error: expect.stringContaining("before the previous arrival"),
    field: "time",
  });
  expect(check(draft(), draft({ start: at("10:20"), end: at("11:00") })).connection).toBe("20m");
});

test("transport without times keeps its day, stays off the calendar and covers no night", () => {
  const t = trip();
  const untimed: LegPlan = {
    ...train(t, idFor("one"), "23:00", "02:00"),
    time: undefined,
    arrivalDate: "2027-04-06",
  };
  const saved = saveTransport(t, undefined, [untimed]);
  expect(saved.visits).toEqual([]);
  expect(transportLeg(saved, saved.transport[0].legs[0])).toMatchObject({ date, label: "North → South" });
  expect(agendaItems(saved)).toEqual([]);
  expect(coverage(saved)[0].status).toBe("No stay yet");

  const timed = saveTransport(saved, saved.transport[0], [train(t, idFor("one"), "23:00", "29:00")]);
  expect(timed.transport).toHaveLength(1);
  expect(agendaItems(timed).map((v) => v.id)).toEqual([idFor("one")]);
  expect(timed.transport[0].legs).toMatchObject([{ id: idFor("one") }]);
  expect(timed.transport[0].legs[0].pending).toBeUndefined();
  expect(coverage(timed)[0].status).toBe("In transit");

  const back: LegPlan = { ...untimed, id: idFor("two"), date: "2027-04-04", arrivalDate: "2027-04-04" };
  expect(() => saveTransport(t, undefined, [untimed, back])).toThrow();
});

test("editing one leg leaves the others, their confirmations and passengers alone", () => {
  const t = trip(true);
  const booked = { booked: true, reference: "SEAT-9" };
  const legs = [
    { ...train(t, idFor("one"), "09:00", "10:00", [idFor("maya")]), ...booked },
    { ...train(t, idFor("two"), "11:00", "12:00", [idFor("maya"), me]), ...booked },
  ];
  const saved = saveTransport(t, undefined, legs);
  const next = saveTransport(saved, saved.transport[0], [{ ...legs[0], notes: "Quiet car" }, legs[1]]);
  const second = (trip: Trip) => trip.transport[0].legs[1];
  expect(second(next)).toEqual(second(saved));
  expect(next.transport[0].legs[0]).toMatchObject({
    notes: "Quiet car",
    booking: { reference: "SEAT-9" },
  });
});

test("edited transport keeps its place among the rest", () => {
  const trip = sleepingApart();
  const [first] = trip.transport;
  const [leg] = first.legs;
  if (!leg.time) throw Error();
  const day = "2027-04-06";
  const plan = {
    ...leg,
    time: leg.time,
    mode: { name: "Train", type: "Train" },
    date: day,
    arrivalDate: day,
    departureZone: trip.timeZone,
    arrivalZone: trip.timeZone,
    booked: false,
    notes: "Window seat",
  };
  const next = saveTransport(trip, first, [plan]);
  expect(next.transport.map(({ id }) => id)).toEqual(trip.transport.map(({ id }) => id));
  expect(next.transport[0].legs[0].notes).toBe("Window seat");
});
