import { expect, test } from "vitest";
import {
  addDays,
  agendaItems,
  clockChanges,
  decodeSharedTrip,
  emptyTrip,
  localEndpoint,
  makeRange,
  newRow,
  ticketEndpoint,
  travelClock,
  type Trip,
  zoneForClock,
} from "../../lib/model";
import { type LegPlan, mergeEdit, moveEntry, saveJourney, updateTripDetails } from "../../lib/planning";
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

function find(t: Trip, title: string, person?: string, follows?: string) {
  const item = agendaItems(t, person, follows).find((i) => i.title === title);
  if (item?.kind !== "visit") throw Error("No visit called " + title);
  return item;
}

test("a booked plan keeps its day and hours when a flight is added and removed", () => {
  const before = plan(trip(toronto), "Dinner", "2027-06-14", "19:00", { booked: true });
  const flown = ride(before, flightOut(before));
  for (const t of [flown, saveJourney(flown, flown.journeys[0], [])]) {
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
  // The same times without choosing a zone are simply that day at seven.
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
  // Paris and Amsterdam always show the same time, so there is nothing to point out.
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
  // Nobody said where the taxi was, so it is at ten in Toronto and still before the flight.
  const cab = agendaItems(flown).find((i) => i.kind === "visit" && i.departure && i.title === "Taxi");
  expect(cab).toMatchObject({ time: "10:00", departure: { zone: toronto }, conflict: false });
  const chosen = ride(t, taxi);
  const stays = ride(chosen, flightOut(chosen)).visits.find((v) => v.id === taxi.id)!;
  expect(stays.time.start.instant).toBe(taxi.time!.start.instant);
});

test("everyone's calendar follows one traveler, and each plan is where its people are", () => {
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

test("an earlier trip shows its plans as before, and compares them on the new clock", () => {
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
});

test("zone edits preserve scheduled clock times and cannot merge with stale scheduling", () => {
  const timeZone = "America/Edmonton";
  const rezoned = updateTripDetails(sampleTrip, { ...sampleTrip, timeZone });
  const saved = mergeEdit(sampleTrip, rezoned, sampleTrip);
  expect(saved.timeZone).toBe(timeZone);
  const schedule = (trip: typeof sampleTrip) =>
    agendaItems(trip).map((item) => [item.date, item.time, item.endTime]);
  expect(schedule(saved)).toEqual(schedule(sampleTrip));
  for (const record of [...saved.visits, ...saved.blocks, ...saved.splits]) {
    expect(record.time.start.zone).toBe(timeZone);
    expect(record.time.end.zone).toBe(timeZone);
  }

  const existing = sampleTrip.visits[0];
  const moved = moveEntry(sampleTrip, existing.id, sampleTrip.startDate, "18:00");
  expect(() => mergeEdit(sampleTrip, moved, saved)).toThrow(/Someone else changed/);
  expect(() => mergeEdit(sampleTrip, rezoned, mergeEdit(sampleTrip, moved, sampleTrip))).toThrow(
    /Someone else changed/,
  );

  const added = moveEntry(sampleTrip, sampleTrip.activities[0].id, sampleTrip.startDate, "18:00");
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
  const shared = (legs: object[]) => decodeSharedTrip({ ...flown, legs: [legs] }).clock;
  expect(shared([{ id: flight.id, counts: true }])).toEqual(travelClock(flown));
  // Somebody else's flight doesn't move the owner's clock.
  expect(shared([{ id: flight.id, counts: false }])).toEqual({ first: tokyo, changes: [] });
  const pending = { arrivalDate: "2027-06-13", from: tokyo, zone: bangkok, flight: false };
  const untimed = shared([{ id: "later", counts: true, pending }]);
  expect(zoneForClock(untimed, "2027-06-12", "23:00")).toBe(tokyo);
  expect(zoneForClock(untimed, "2027-06-13", "00:00")).toBe(bangkok);
});
