import { expect, test } from "vitest";
import {
  addDays,
  agendaItems,
  clockChanges,
  clockFields,
  decodeSharedTrip,
  decodeTrip,
  emptyTrip,
  localEndpoint,
  makeRange,
  newRow,
  ticketEndpoint,
  timedLegs,
  travelClock,
  type Trip,
  zoneForClock,
} from "../../lib/model";
import { type LegPlan, mergeEdit, moveEntry, saveTransport, updateTripDetails } from "../../lib/planning";
import { sampleTrip } from "../../lib/sampleTrip";
import { plan } from "../trips";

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
function leg(t: Trip, mode: string, [date, time, from]: Stop, [arrivalDate, until, to]: Stop): LegPlan {
  return {
    id: `${mode}-${date}-${from}`,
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
const flightOut = (t: Trip) =>
  leg(t, "Flight", ["2027-06-10", "13:00", toronto], ["2027-06-11", "15:00", tokyo]);

function find(t: Trip, title: string, person?: string, follows?: string) {
  const item = agendaItems(t, person, follows).find((i) => i.title === title);
  if (item?.kind !== "visit") throw Error("No visit called " + title);
  return item;
}

test("for everyone, a plan shows the clock that most of its people are on", () => {
  const before = plan(trip(tokyo, ["alex", "maya", "jonah"]), "Dinner", "2027-06-14", "19:00");
  const zoneWhen = (away: string[], follows?: string) => {
    const flight = leg(before, "Flight", ["2027-06-12", "13:00", tokyo], ["2027-06-12", "12:00", toronto]);
    return find(ride(before, { ...flight, travelerIds: away }), "Dinner", undefined, follows).agendaZone;
  };
  expect(zoneWhen(["maya", "jonah"])).toBe(toronto);
  expect(zoneWhen(["alex", "maya"])).toBe(toronto);
  expect(zoneWhen(["maya"])).toBe(tokyo);
  expect(zoneWhen(["alex"])).toBe(tokyo);
  expect(zoneWhen(["maya", "jonah"], "alex")).toBe(tokyo);
});

test("a booked plan keeps its day and hours when a flight is added and removed", () => {
  const before = plan(trip(toronto), "Dinner", "2027-06-14", "19:00", { booked: true });
  const flown = ride(before, flightOut(before));
  for (const t of [flown, saveTransport(flown, flown.transport[0], [])]) {
    const dinner = find(t, "Dinner");
    expect(dinner).toMatchObject({ date: "2027-06-14", time: "19:00", mismatchedBookings: [] });
    expect(dinner.ticketTime!.start.zone).toBe(dinner.agendaZone);
  }
  expect(find(flown, "Dinner").agendaZone).toBe(tokyo);
});

test("a booking in a zone that someone chose keeps its moment", () => {
  const ticketTime = makeRange("2027-06-14", "19:00", "20:00", toronto);
  const booked = { booked: true, useTicketTime: true, ticketTime };
  const call = plan(trip(), "Video call", "2027-06-15", "08:00", { ...booked, ticketZoneChosen: true });
  expect(find(call, "Video call")).toMatchObject({ date: "2027-06-15", time: "08:00" });
  const move = leg(call, "Train", ["2027-06-13", "10:00", tokyo], ["2027-06-13", "12:00", bangkok]);
  const moved = find(ride(call, move), "Video call");
  expect(moved).toMatchObject({ date: "2027-06-15", time: "06:00", ticketTime: { start: ticketTime.start } });
  const usual = plan(trip(), "Dinner", "2027-06-14", "19:00", booked);
  expect(find(usual, "Dinner")).toMatchObject({ date: "2027-06-14", time: "19:00", agendaZone: tokyo });
});

test("any transport changes the clock, with or without times", () => {
  const t = plan(trip("Europe/London"), "Louvre", "2027-06-13", "10:00");
  const [out, back] = ["2027-06-12", "2027-06-13"];
  const timed = leg(t, "Train", [out, "09:00", "Europe/London"], [out, "12:20", "Europe/Paris"]);
  expect(find(ride(t, timed), "Louvre")).toMatchObject({ time: "10:00", agendaZone: "Europe/Paris" });
  const untimed = leg(t, "Car", [out, undefined, "Europe/London"], [back, undefined, "Europe/Paris"]);
  const clock = travelClock(ride(t, untimed));
  expect(zoneForClock(clock, out, "23:00")).toBe("Europe/London");
  expect(zoneForClock(clock, back, "00:00")).toBe("Europe/Paris");
  const same = leg(t, "Train", [out, "09:00", "Europe/Paris"], [out, "12:20", "Europe/Amsterdam"]);
  expect(clockChanges(travelClock(ride(t, same)))).toEqual([]);
});

test("days before the first change use the time where it leaves from", () => {
  const t = plan(trip(), "Pack", "2027-06-10", "09:00");
  const taxi = leg(t, "Taxi", ["2027-06-10", "10:00", tokyo], ["2027-06-10", "11:00", tokyo]);
  const early = ride(t, { ...taxi, zoneAssumed: true });
  const flown = ride(early, flightOut(early));
  expect(travelClock(flown).first).toBe(toronto);
  expect(find(flown, "Pack")).toMatchObject({ date: "2027-06-10", time: "09:00", agendaZone: toronto });
  const cab = agendaItems(flown).find((i) => i.kind === "visit" && i.departure && i.title === "Taxi");
  expect(cab).toMatchObject({ time: "10:00", departure: { zone: toronto }, conflict: false });
  const chosen = ride(t, taxi);
  const stays = timedLegs(ride(chosen, flightOut(chosen))).find((v) => v.id === taxi.id)!;
  expect(stays.time.start.instant).toBe(taxi.time!.start.instant);
});

test("everyone's calendar follows one traveler, and each plan is where its people are", () => {
  let t = trip();
  const side = (from: Stop, to: Stop) => ({ ...leg(t, "Flight", from, to), travelerIds: ["alex"] });
  t = ride(t, side(["2027-06-12", "09:00", tokyo], ["2027-06-12", "12:00", taipei]));
  t = ride(t, side(["2027-06-14", "09:00", taipei], ["2027-06-14", "13:00", tokyo]));
  t = plan(t, "Lunch", "2027-06-13", "12:00");
  const lunch = t.visits.find((v) => v.plan.kind === "activity")!;
  expect(lunch.time.start.zone).toBe(tokyo);
  expect(find(t, "Lunch", undefined, "alex")).toMatchObject({ time: "12:00", agendaZone: taipei });
  expect(find(t, "Lunch", undefined, "maya")).toMatchObject({ time: "12:00", agendaZone: tokyo });
  expect(find(t, "Lunch", "alex").agendaZone).toBe(taipei);
  const day = addDays("2027-06-12", 1);
  lunch.pathId = "a";
  t.separatePlans.push({
    ...newRow(t, "apart"),
    title: "Apart",
    time: makeRange(day, "08:00", "20:00", tokyo),
    paths: [
      { id: "a", name: "Alex", travelerIds: ["alex"] },
      { id: "m", name: "Maya", travelerIds: ["maya"] },
    ],
  });
  for (const follows of ["alex", "maya"])
    expect(find(t, "Lunch", undefined, follows)).toMatchObject({ time: "12:00", agendaZone: taipei });
});

test("separate flights to one place leave no plan behind", () => {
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

test("zone edits preserve scheduled clock times and cannot merge with stale scheduling", () => {
  const timeZone = "America/Edmonton";
  const rezoned = updateTripDetails(sampleTrip, { ...sampleTrip, timeZone });
  const saved = mergeEdit(sampleTrip, rezoned, sampleTrip);
  expect(saved.timeZone).toBe(timeZone);
  const schedule = (trip: typeof sampleTrip) =>
    agendaItems(trip).map((item) => [item.date, item.time, item.endTime]);
  expect(schedule(saved)).toEqual(schedule(sampleTrip));
  const firstTrain = agendaItems(saved)
    .filter((item) => item.kind === "visit" && item.departure)
    .map((item) => item.date!)
    .toSorted()[0]!;
  for (const { time } of saved.visits) {
    const zone = clockFields(time).date < firstTrain ? timeZone : tokyo;
    expect([time.start.zone, time.end.zone]).toEqual([zone, zone]);
  }

  const existing = sampleTrip.visits[0];
  const moved = moveEntry(sampleTrip, existing.id, { date: sampleTrip.startDate, time: "18:00" });
  expect(() => mergeEdit(sampleTrip, moved, saved)).toThrow(/Someone else changed/);
  expect(() => mergeEdit(sampleTrip, rezoned, mergeEdit(sampleTrip, moved, sampleTrip))).toThrow(
    /Someone else changed/,
  );

  const added = moveEntry(sampleTrip, sampleTrip.activities[0].id, {
    date: sampleTrip.startDate,
    time: "18:00",
  });
  expect(() => mergeEdit(sampleTrip, rezoned, mergeEdit(sampleTrip, added, sampleTrip))).toThrow(
    /Someone else changed/,
  );
});

test("handles a westbound date-line crossing and daylight-saving gaps and folds", () => {
  const departure = ticketEndpoint("2027-04-06", "12:00", "America/Los_Angeles");
  const arrival = ticketEndpoint("2027-04-07", "15:30", "Asia/Tokyo");
  expect(Date.parse(arrival.instant) - Date.parse(departure.instant)).toBe(11.5 * 3600000);
  expect(localEndpoint({ ...departure, zone: arrival.zone })).toMatchObject({
    date: "2027-04-07",
    time: "04:00",
  });
  expect(() => ticketEndpoint("2027-03-14", "02:15", "America/New_York")).toThrow(/does not exist/);
  const first = ticketEndpoint("2027-11-07", "01:30", "America/New_York");
  const second = ticketEndpoint("2027-11-07", "01:30", "America/New_York", true);
  expect(Date.parse(second.instant) - Date.parse(first.instant)).toBe(3600000);
});

test("a view link follows the owner's transport, with or without times", () => {
  const t = trip();
  const flight = flightOut(t);
  const flown = ride(plan(t, "Dinner", "2027-06-14", "19:00"), flight);
  const shared = (legs: object[]) => decodeSharedTrip({ ...flown, plans: [], legs: [legs] }).clock;
  expect(shared([{ id: flight.id, counts: true }])).toEqual(travelClock(flown));
  expect(shared([{ id: flight.id, counts: false }])).toEqual({ first: tokyo, changes: [] });
  const pending = { arrivalDate: "2027-06-13", from: tokyo, zone: bangkok, flight: false };
  const untimed = shared([{ id: "later", counts: true, pending }]);
  expect(zoneForClock(untimed, "2027-06-12", "23:00")).toBe(tokyo);
  expect(zoneForClock(untimed, "2027-06-13", "00:00")).toBe(bangkok);
});

const local = (t: Trip, mode: string, day: string, from: string, until: string, zone: string) =>
  leg(t, mode, [day, from, zone], [day, until, zone]);

function bangkokWithoutFlight() {
  let t = ride(
    trip(),
    leg(trip(), "Flight", ["2027-06-12", "09:00", tokyo], ["2027-06-12", "14:00", bangkok]),
  );
  t = plan(t, "Breakfast", "2027-06-14", "08:00");
  t = plan(t, "Lunch", "2027-06-14", "12:00");
  t = plan(t, "Day before", "2027-06-13", "12:00");
  t = ride(t, local(t, "Train", "2027-06-14", "10:00", "11:30", bangkok));
  return saveTransport(t, t.transport[0], []);
}

test("transport that stays after its flight is removed keeps its day in its own zone", () => {
  const t = bangkokWithoutFlight();
  expect(find(t, "Day before")).toMatchObject({ date: "2027-06-13", time: "12:00", agendaZone: tokyo });
  for (const [title, time] of [
    ["Breakfast", "08:00"],
    ["Train", "10:00"],
    ["Lunch", "12:00"],
  ])
    expect(find(t, title!)).toMatchObject({ date: "2027-06-14", time, agendaZone: bangkok, conflict: false });
  const early = trip();
  const west = local(early, "Train", "2027-06-14", "10:00", "11:30", tokyo);
  const inTokyo = ride(plan(trip(bangkok), "Breakfast", "2027-06-14", "08:30"), west);
  expect(find(inTokyo, "Breakfast")).toMatchObject({ time: "08:30", agendaZone: tokyo, conflict: false });
});

test("a zone nobody chose, and transport from where the itinerary already is, change no clock", () => {
  const t = trip();
  const assumed = { ...local(t, "Taxi", "2027-06-14", "10:00", "11:00", tokyo), zoneAssumed: true as const };
  expect(travelClock(ride(t, assumed)).changes).toEqual([]);
  const flown = ride(t, flightOut(t));
  const before = travelClock(flown);
  expect(travelClock(ride(flown, local(t, "Train", "2027-06-11", "18:00", "19:00", tokyo)))).toEqual(before);
  const untimed = leg(t, "Car", ["2027-06-11", undefined, tokyo], ["2027-06-11", undefined, tokyo]);
  expect(travelClock(ride(flown, untimed))).toEqual(before);
  const crossing = leg(t, "Car", ["2027-06-14", undefined, tokyo], ["2027-06-14", undefined, bangkok]);
  const moved = ride(t, crossing);
  const taxi = local(moved, "Taxi", "2027-06-14", "09:00", "09:30", tokyo);
  expect(travelClock(ride(moved, taxi))).toEqual(travelClock(moved));
});

test("missing transport on the day of another arrival counts from the departure", () => {
  const flown = ride(trip(), flightOut(trip()));
  const t = ride(flown, local(flown, "Train", "2027-06-11", "18:00", "19:00", bangkok));
  const clock = travelClock(t);
  expect(zoneForClock(clock, "2027-06-11", "15:30")).toBe(tokyo);
  expect(zoneForClock(clock, "2027-06-11", "18:00")).toBe(bangkok);
});

test("a trip saved before this rule opens on today's clock, at the same hours", () => {
  const t = bangkokWithoutFlight();
  const saved = structuredClone(t);
  for (const visit of saved.visits) visit.time = makeRange("2027-06-14", "12:00", "13:00", tokyo);
  const opened = decodeTrip(saved);
  expect(find(opened, "Lunch")).toMatchObject({ date: "2027-06-14", time: "12:00", conflict: true });
  expect(opened.visits.map((v) => v.time.start.zone)).toEqual(Array(3).fill(bangkok));
  expect(decodeTrip(t)).toEqual(t);
});

test("a view link learns of missing transport from the transport that stays", () => {
  const t = bangkokWithoutFlight();
  const { id } = t.transport[0]!.legs[0]!;
  const clock = (leg: object) => decodeSharedTrip({ ...t, plans: [], legs: [[leg]] }).clock;
  expect(clock({ id, counts: true })).toEqual(travelClock(t));
  expect(clock({ id, counts: true, assumed: true }).changes).toEqual([]);
  const pending = {
    date: "2027-06-14",
    arrivalDate: "2027-06-14",
    from: bangkok,
    zone: bangkok,
    flight: false,
  };
  expect(zoneForClock(clock({ id: "later", counts: true, pending }), "2027-06-14", "08:00")).toBe(bangkok);
});
