import { expect, test } from "vitest";
import { addDays, type Trip, validateTrip } from "../../lib/model";
import { everyDetail } from "../everyDetail";
import { idFor } from "../ids";

const nobody = idFor("nobody");
type Row = Record<string, unknown>;
const rows = (trip: Trip) => (kind: string, id: string) =>
  (trip as unknown as Record<string, (Row & { id: string })[]>)[kind].find((row) => row.id === idFor(id))!;
const spoil = (change: (row: ReturnType<typeof rows>, trip: Trip) => void) => () => {
  const trip = everyDetail();
  change(rows(trip), trip);
  return validateTrip(trip);
};
const range = (start: string, end: string) => ({
  start: { instant: start + ":00Z", zone: "Asia/Tokyo" },
  end: { instant: end + ":00Z", zone: "Asia/Tokyo" },
});
const planKinds = ["visits", "stays", "transport", "dayIdeas", "nightOverrides", "separatePlans"] as const;
const refused: [string, (row: ReturnType<typeof rows>, trip: Trip) => void, RegExp][] = [
  [
    "a trip that ends before it starts",
    (_, t) => {
      for (const kind of planKinds) t[kind] = [];
      t.endDate = addDays(t.startDate, -1);
    },
    /Check the trip dates/,
  ],
  ["the year 0", (_, t) => (t.startDate = "0000-12-31"), /startDate/],
  ["an unknown time zone", (_, t) => (t.timeZone = "Mars/Base"), /timeZone/],
  ["an offset as a time zone", (_, t) => (t.timeZone = "+09:00"), /timeZone/],
  ["text with half an emoji", (_, t) => (t.title = "a\ud83d"), /title/],
  ["text with an empty character", (_, t) => (t.title = "a\u0000"), /title/],
  [
    "a visit that ends before it starts",
    (r) => (r("visits", "v2").time = range("2027-04-02T02:00", "2027-04-02T01:00")),
    /End must/,
  ],
  [
    "a visit without length",
    (r) => (r("visits", "v2").time = range("2027-04-02T02:00", "2027-04-02T02:00")),
    /End must/,
  ],
  [
    "an area without a width",
    (r) => (r("activities", "a1").spot = { south: 1, west: 2, north: 3, east: 2 }),
    /activities/,
  ],
  [
    "a pin off the globe",
    (r) => (r("activities", "a1").spot = { south: 91, west: 2, north: 91, east: 2 }),
    /activities/,
  ],
  ["half a pin", (r) => (r("activities", "a1").spot = { south: 1, west: 2 }), /activities/],
  ["an empty place on the map", (r) => (r("activities", "a1").placeId = ""), /activities/],
  ["an endless place on the map", (r) => (r("activities", "a1").placeId = "x".repeat(501)), /activities/],
  [
    "a price for a night on an activity",
    (r) => (r("activities", "a1").nightlyPrice = { amount: 1, currency: "USD" }),
    /activities/,
  ],
  [
    "a cancellation policy on an activity",
    (r) => (r("activities", "a1").cancellationPolicy = "Free"),
    /activities/,
  ],
  ["check-in hours on an activity", (r) => (r("activities", "a1").policyIn = "15:00"), /activities/],
  [
    "a visit to a place to stay",
    (r, t) =>
      (r("visits", "v1").plan = {
        kind: "activity",
        activityId: t.activities.find((a) => a.kind === "stay")!.id,
      }),
    /activities and bookings/,
  ],
  [
    "two bookings of one activity",
    (r) => (r("visits", "v1").bookings = [{ activityId: idFor("a1") }, { activityId: idFor("a1") }]),
    /activities and bookings/,
  ],
  [
    "an Anytime item at a place to stay",
    (r, t) => (r("dayIdeas", "i1").activityId = t.activities.find((a) => a.kind === "stay")!.id),
    /Invalid day suggestion/,
  ],
  [
    "an Anytime item for a stranger",
    (r) => ((r("dayIdeas", "i1").placement as Row).travelerIds = [idFor("ann"), nobody]),
    /travelers on this Anytime/,
  ],
  [
    "a booking that ends after the trip",
    (r) =>
      (r("visits", "v1").bookings = [
        { activityId: idFor("a1") },
        { activityId: idFor("a1"), ticketTime: range("2027-04-02T01:00", "2027-04-02T02:00") },
      ]) && (r("visits", "v1").time = range("2027-04-02T01:00", "2027-04-14T01:00")),
    /booking ends outside/,
  ],
  [
    "an option that was deleted",
    (r) => ((r("visits", "v4").plan as Row).candidateActivityIds = [idFor("a1"), nobody]),
    /activities and bookings/,
  ],
  [
    "a choice as a parent activity",
    (r) => Object.assign(r("visits", "v4"), { holds: true, pathId: undefined, attendance: undefined }),
    /parent activity/,
  ],
  [
    "transport with a stranger",
    (r) => ((r("transport", "j2").legs as Row[])[0].travelerIds = [idFor("ann"), nobody]),
    /on this transport/,
  ],
  [
    "an unknown kind of transport",
    (r) => ((r("transport", "j1").legs as Row[])[0].modeId = nobody),
    /transport mode/,
  ],
  [
    "a leg that leaves before the last one arrives",
    (r) => (r("transport", "j2").legs as Row[]).reverse(),
    /leaves before the previous arrival/,
  ],
  ["a leg with two kinds", (r) => ((r("transport", "j2").legs as Row[])[0].modeId = idFor("m1")), /legs/],
  ["a leg without a kind", (r) => delete (r("transport", "j1").legs as Row[])[0].modeId, /legs/],
  ["a leg without a day", (r) => delete (r("transport", "j1").legs as Row[])[0].time, /legs/],
  [
    "a stay with a stranger",
    (r) => (r("stays", "st1").travelerIds = [idFor("ann"), nobody]),
    /travelers on this stay/,
  ],
  [
    "a comparison of one place",
    (r) => (r("stays", "st2").options as Row[]).pop(),
    /properties and reservations/,
  ],
  [
    "a stay at a museum",
    (r) => ((r("stays", "st2").options as Row[])[1].activityId = idFor("a1")),
    /properties and reservations/,
  ],
  [
    "a stay booked at a place that isn’t an option",
    (r) => (r("stays", "st2").bookings = [{ activityId: idFor("a1") }]),
    /properties and reservations/,
  ],
  [
    "a stay booked twice at one place",
    (r) => (r("stays", "st2").bookings = [{ activityId: idFor("h1") }, { activityId: idFor("h1") }]),
    /properties and reservations/,
  ],
  [
    "a stay of no nights",
    (r) => (r("stays", "st2").checkOut = "2027-04-05"),
    /a later checkout by .*13.*\.$/,
  ],
  [
    "a quote for no nights",
    (r) =>
      (((r("stays", "st1").options as Row[])[0].quote as Row).dates = {
        checkIn: "2027-04-02",
        checkOut: "2027-04-02",
      }),
    /stays/,
  ],
  [
    "separate plans before the trip",
    (r) => (r("separatePlans", "s1").time = range("2027-03-30T02:00", "2027-03-30T08:00")),
    /within the trip/,
  ],
  [
    "separate plans after the trip",
    (r) => (r("separatePlans", "s1").time = range("2027-04-13T02:00", "2027-04-13T08:00")),
    /within the trip/,
  ],
  [
    "separate plans that end days after the trip",
    (r) => (r("separatePlans", "s1").time = range("2027-04-12T02:00", "2027-04-14T08:00")),
    /within the trip/,
  ],
  [
    "separate plans that forget someone",
    (r) => ((r("separatePlans", "s1").paths as Row[])[1].travelerIds = [idFor("cy")]),
    /place in every set/,
  ],
  [
    "someone who both joins and skips",
    (r) => (r("visits", "v3").attendance = { include: [idFor("bob")], exclude: [idFor("bob")] }),
    /attending this visit/,
  ],
  [
    "someone who skips what everyone does",
    (r) => (r("visits", "v2").attendance = { include: [], exclude: [idFor("bob")] }),
    /separate plan can have/,
  ],
  [
    "two notes for one night",
    (_, t) => t.nightOverrides.push({ ...t.nightOverrides[0], id: idFor("n3") }),
    /overnight/,
  ],
];

test("the trip that every wrong one starts from is fine", () => {
  expect(spoil(() => {})).not.toThrow();
});

test.each(refused)("%s is refused", (_, change, reason) => {
  expect(spoil(change)).toThrow(reason);
});

const taken: [string, (row: ReturnType<typeof rows>, trip: Trip) => void][] = [
  ["a stay until the day after the trip", (r) => (r("stays", "st2").checkOut = "2027-04-13")],
  [
    "separate plans until the night after the trip",
    (r) => (r("separatePlans", "s1").time = range("2027-04-05T02:00", "2027-04-12T20:00")),
  ],
  [
    "a booked visit until the night after the trip",
    (r) => (r("visits", "v1").time = range("2027-04-02T00:00", "2027-04-12T20:00")),
  ],
  [
    "a trip of one day",
    (_, t) => {
      for (const kind of planKinds) t[kind] = [];
      t.endDate = t.startDate;
    },
  ],
  ["a time zone that Intl knows by another name", (_, t) => (t.timeZone = "US/Pacific")],
];

test.each(taken)("%s is fine", (_, change) => {
  expect(spoil(change)).not.toThrow();
});
