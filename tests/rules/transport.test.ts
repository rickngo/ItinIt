import { expect, test } from "vitest";
import { copyTrip } from "../trips";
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
} from "../../lib/model";
import { changeNight, mergeEdit, moveEntry, saveJourney, type LegPlan } from "../../lib/planning";
import { coverage } from "../../lib/accommodation";
import { blankLeg, type Clock, homeRoute, type LegDraft } from "../../components/transport/journeyDraft";
import { inspectLegs } from "../../components/transport/inspectLegs";
import { sampleTrip } from "../../lib/sampleTrip";

const date = "2027-04-05";
function trip(group = false) {
  const t = emptyTrip({ ...sampleTrip, id: "fictional", title: "Tokyo connections" });
  if (group)
    t.travelers = ["Alex", "Maya"].map((name, i) => ({ ...newRow(t, i ? "maya" : "local-traveler"), name }));
  return t;
}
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
test("requires a single overnight leg, preserves overrides, and rejects broken or competing journey edits", () => {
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
  expect(() => saveJourney(t, undefined, [{ ...first, travelerIds: ["missing"] }])).toThrow(/who’s on this/);
  const moved = moveEntry(saved, "two", "2027-04-06", "04:00");
  const other = saveJourney(saved, saved.journeys[0], [{ ...first, notes: "private" }, second]);
  expect(() => mergeEdit(saved, other, mergeEdit(saved, moved, saved))).toThrow(/Someone else changed/);
  const bad = structuredClone(saved);
  bad.journeys[0].legs.push({ id: "one" });
  expect(() => validateTrip(bad)).toThrow(/only one/);
});

test("clocks follow only the passenger through the date line and each connecting landing", () => {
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
  const b = flight("two", "America/Los_Angeles", "America/New_York", "2027-04-06T22:30", "2027-04-07T06:45");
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
});

test("reads standalone legacy routes and custom modes without altering the ticket", () => {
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

test("names the field that keeps a leg from being saved", () => {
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

test("a second flight goes home", () => {
  const trip = copyTrip(sampleTrip);
  expect(homeRoute(trip)).toEqual({ from: "", to: "" });
  expect(homeRoute(trip, "YEG")).toEqual({ from: "YEG", to: "" });
  const flight = { id: "f", tripId: trip.id, revision: 1, name: "Flight", subcategory: "Flight" };
  trip.activities.push({ ...flight, kind: "transport", regionId: null });
  const leg = (id: string, from: string, to: string) => ({
    id,
    pending: { activityId: "f", route: { from, to }, date: "2027-04-05", arrivalDate: "2027-04-05" },
  });
  const journeys = (...legs: object[]) =>
    ({ ...trip, journeys: [{ id: "j", tripId: trip.id, revision: 1, legs }] }) as unknown as typeof trip;
  expect(homeRoute(journeys(leg("a", "YEG", "HND")), "YEG")).toEqual({ from: "", to: "YEG" });
  expect(homeRoute(journeys(leg("a", "YEG", "HND"), leg("b", "HND", "YEG")), "YEG")).toEqual({
    from: "",
    to: "",
  });
});

test("transport without times keeps its day, stays off the calendar and covers no night", () => {
  const t = trip();
  const untimed: LegPlan = {
    ...train(t, "one", "23:00", "02:00"),
    time: undefined,
    arrivalDate: "2027-04-06",
  };
  const saved = saveJourney(t, undefined, [untimed]);
  expect(saved.visits).toEqual([]);
  expect(transportLeg(saved, saved.journeys[0].legs[0])).toMatchObject({ date, label: "North → South" });
  expect(agendaItems(saved)).toEqual([]);
  expect(coverage(saved)[0].status).toBe("Needs accommodation");

  // With its times it is the same route, once.
  const timed = saveJourney(saved, saved.journeys[0], [train(t, "one", "23:00", "29:00")]);
  expect(timed.journeys).toHaveLength(1);
  expect(timed.visits.map((v) => v.id)).toEqual(["one"]);
  expect(timed.journeys[0].legs).toMatchObject([{ id: "one" }]);
  expect(timed.journeys[0].legs[0].pending).toBeUndefined();
  expect(coverage(timed)[0].status).toBe("In transit");

  const back: LegPlan = { ...untimed, id: "two", date: "2027-04-04", arrivalDate: "2027-04-04" };
  expect(() => saveJourney(t, undefined, [untimed, back])).toThrow();
});

test("editing one leg leaves the others, their confirmations and passengers alone", () => {
  const t = trip(true);
  const booked = { booked: true, reference: "SEAT-9" };
  const legs = [
    { ...train(t, "one", "09:00", "10:00", ["maya"]), ...booked },
    { ...train(t, "two", "11:00", "12:00", ["maya", "local-traveler"]), ...booked },
  ];
  const saved = saveJourney(t, undefined, legs);
  const next = saveJourney(saved, saved.journeys[0], [{ ...legs[0], notes: "Quiet car" }, legs[1]]);
  const second = (trip: Trip) => [trip.visits.find((v) => v.id === "two"), trip.journeys[0].legs[1]];
  expect(second(next)).toEqual(second(saved));
  expect(next.visits.find((v) => v.id === "one")).toMatchObject({
    notes: "Quiet car",
    bookings: [{ reference: "SEAT-9" }],
  });
});
