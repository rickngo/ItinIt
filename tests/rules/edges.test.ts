import { expect, test } from "vitest";
import {
  agendaItems,
  differentStayDates,
  elapsedTime,
  emptyTrip,
  makeRange,
  newRow,
  savedActivities,
  stayStatus,
  ticketEndpoint,
  timeOverlaps,
  type ActivityId,
} from "../../lib/model";
import { sampleTrip } from "../../lib/sampleTrip";
import { plan } from "../trips";
import { idFor } from "../ids";

const day = "2027-04-05";
const zone = "Asia/Tokyo";
const at = (from: string, to: string) => makeRange(day, from, to, zone);

test("plans that only touch don’t overlap, and one shared minute does", () => {
  for (const [first, second, overlap] of [
    [at("09:00", "10:00"), at("10:00", "11:00"), false],
    [at("09:00", "10:01"), at("10:00", "11:00"), true],
  ] as const) {
    expect(timeOverlaps(first, second)).toBe(overlap);
    expect(timeOverlaps(second, first)).toBe(overlap);
  }
  let trip = plan(emptyTrip(sampleTrip), "Breakfast", day, "09:00");
  const [breakfast] = trip.visits;
  breakfast!.time = at("09:00", "10:00");
  trip = plan(trip, "Museum", day, "10:00");
  const conflicts = () => agendaItems(trip).map((item) => "conflict" in item && item.conflict);
  expect(conflicts()).toEqual([false, false]);
  trip.visits.find(({ id }) => id === breakfast!.id)!.time = at("09:00", "10:01");
  expect(conflicts()).toEqual([true, true]);
});

test("a stay is Booked only by the place to stay that was chosen, and names other dates than it was reserved for", () => {
  const dates = { checkIn: day, checkOut: "2027-04-07" };
  const option = (activityId: ActivityId) => ({ ...newRow(emptyTrip(sampleTrip)), activityId });
  const stay = {
    ...sampleTrip.stays[0]!,
    ...dates,
    options: [option(idFor("inn")), option(idFor("lodge"))],
    primaryActivityId: idFor("inn"),
    bookings: [{ activityId: idFor("lodge") }],
  } as (typeof sampleTrip.stays)[number];
  expect(stayStatus(stay)).toBe("Planned");
  expect(stayStatus({ ...stay, primaryActivityId: idFor("lodge") })).toBe("Booked");
  expect(stayStatus({ ...stay, primaryActivityId: null })).toBe("Comparing · 2 options");
  const reservedFor = (reserved: typeof dates) =>
    differentStayDates({ ...stay, bookings: [{ activityId: idFor("inn"), reserved }] });
  expect(reservedFor(dates)).toBeUndefined();
  for (const other of [{ checkIn: "2027-04-04" }, { checkOut: "2027-04-08" }])
    expect(reservedFor({ ...dates, ...other })).toEqual({ ...dates, ...other });
  expect(differentStayDates(stay)).toBeUndefined();
});

test("lengths are written without empty parts", () => {
  for (const [until, length] of [
    ["09:00", "0m"],
    ["09:45", "45m"],
    ["11:00", "2h"],
    ["11:30", "2h 30m"],
  ] as const)
    expect(elapsedTime(at("09:00", "10:00").start, ticketEndpoint(day, until, zone))).toBe(length);
});

test("a day or time that doesn’t exist is refused", () => {
  for (const [date, time] of [
    ["2027-02-30", "09:00"],
    ["2027-4-5", "09:00"],
    ["12027-04-05", "09:00"],
    [day + "1", "09:00"],
    [day, "24:00"],
    [day, "9:00"],
    [day, "109:00"],
    [day, "09:000"],
    [day, "09:60"],
  ] as const)
    expect(() => ticketEndpoint(date, time, zone), date + " " + time).toThrow("Enter the local date");
});

test("a quick item is on the itinerary only", () => {
  const [first, ...rest] = sampleTrip.activities;
  const trip = { ...sampleTrip, activities: [{ ...first!, itineraryOnly: true }, ...rest] };
  expect(savedActivities(trip as typeof sampleTrip)).toEqual(rest);
});
