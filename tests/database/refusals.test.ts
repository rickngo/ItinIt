import { afterAll, beforeAll, expect, test } from "vitest";
import { newId, newRow, ticketEndpoint, validateTrip } from "../../lib/model";
import { sampleTrip } from "../../lib/sampleTrip";
import { timeZoneNames } from "../../lib/timeZones";
import { database, row } from "../cloudFixture";
import { allApart, copyTrip } from "../trips";
import { idFor } from "../ids";
import { createTrip, saveTrip } from "../saving";

const owner = 24;
let db: Awaited<ReturnType<typeof database>>;
beforeAll(async () => {
  db = await database();
});
afterAll(() => db.close());

async function saved(trip = copyTrip(sampleTrip)) {
  await createTrip(owner, trip);
  return row(owner, trip.id);
}

test("the database refuses a trip whose records don't fit together", async () => {
  const { trip, revision } = await saved(copyTrip(allApart("Maya")));
  const [separatePlans] = trip.separatePlans;
  const [stay] = trip.stays;
  const [transport] = trip.transport;
  const first = trip.visits.find((v) => v.plan.kind === "activity" && !v.holds && !v.parentId)!;
  const visit = (change: object) => ({
    visits: trip.visits.map((v) => (v.id === first.id ? { ...v, ...change } : v)),
  });
  const booking = { activityId: first.plan.kind === "activity" && first.plan.activityId };
  const hotel = trip.activities.find((a) => a.kind === "stay")!.id;
  const sight = { ...newRow(trip), name: "Sight", kind: "activity" };
  const inStay = (change: object) => ({ stays: [{ ...stay, ...change }] });
  const onLeg = (change: object) => ({
    transport: [{ ...transport, legs: [{ ...transport.legs[0], ...change }] }],
  });
  const wrong: [string, object][] = [
    ["no title", { title: " " }],
    ["dates the wrong way around", { startDate: trip.endDate, endDate: trip.startDate }],
    ["a missing list", { nightOverrides: undefined }],
    ["another trip's record", { travelers: [{ ...trip.travelers[0], tripId: idFor("other") }] }],
    ["the same ID twice", { visits: [...trip.visits, trip.visits[0]] }],
    ["an unknown plan", visit({ pathId: idFor("nobody") })],
    ["an unknown activity", visit({ plan: { kind: "activity", activityId: idFor("nobody") } })],
    ["an empty place on the map", { activities: trip.activities.map((a) => ({ ...a, placeId: "" })) }],
    [
      "an endless place on the map",
      { activities: trip.activities.map((a) => ({ ...a, placeId: "x".repeat(501) })) },
    ],
    ["two bookings of one activity", visit({ bookings: [booking, booking] })],
    ["a visit to a place to stay", visit({ plan: { kind: "activity", activityId: hotel }, bookings: [] })],
    ["check-in hours on an activity", { activities: [...trip.activities, { ...sight, policyIn: "15:00" }] }],
    [
      "an Anytime item at a place to stay",
      {
        dayIdeas: [
          {
            ...newRow(trip),
            activityId: hotel,
            order: 0,
            placement: { kind: "day", date: trip.startDate },
          },
        ],
      },
    ],
    [
      "a reservation day without a time",
      visit({ bookings: [{ ...booking, ticketTime: { displayDay: trip.startDate } }] }),
    ],
    ["no activity", visit({ plan: { kind: "activity" } })],
    ["a visit that ends first", visit({ time: { start: first.time.end, end: first.time.start } })],
    ["a visit without times", visit({ time: undefined })],
    ["a booking for something else", visit({ bookings: [{ activityId: idFor("nobody") }] })],
    [
      "attendance without separate plans",
      visit({ attendance: { include: [trip.travelers[0].id], exclude: [] } }),
    ],
    ["one path", { separatePlans: [{ ...separatePlans, paths: separatePlans.paths.slice(0, 1) }] }],
    [
      "overlapping separate plans",
      { separatePlans: [separatePlans, { ...separatePlans, id: newId(), paths: [] }] },
    ],
    [
      "one person on two paths",
      {
        separatePlans: [
          {
            ...separatePlans,
            paths: separatePlans.paths.map((p) => ({ ...p, travelerIds: [trip.travelers[0].id] })),
          },
        ],
      },
    ],
    [
      "a path for nobody, and somebody without one",
      {
        separatePlans: [
          { ...separatePlans, paths: separatePlans.paths.map((p, i) => (i ? { ...p, travelerIds: [] } : p)) },
        ],
      },
    ],
    ["a stay outside the trip", inStay({ checkOut: "2028-01-01" })],
    [
      "a stay that isn't in a place to stay",
      inStay({ options: [{ activityId: trip.activities[0].id }], primaryActivityId: trip.activities[0].id }),
    ],
    ["an unknown guest", inStay({ travelerIds: [idFor("nobody")] })],
    ["a stay for nobody", inStay({ travelerIds: [] })],
    ["an unknown night", { nightOverrides: [{ ...newRow(trip), day: trip.startDate, status: "Other" }] }],
    ["transport without legs", { transport: [{ ...transport, legs: [] }] }],
    ["a leg without its ride", { transport: [{ ...transport, legs: [{ id: newId() }] }] }],
    ["an unknown passenger", onLeg({ travelerIds: [idFor("nobody")] })],
    ["transport for nobody", onLeg({ travelerIds: [] })],
    ["an unknown mode", onLeg({ type: undefined, modeId: idFor("nobody") })],
    ["transport without a mode", onLeg({ type: undefined })],
  ];
  for (const [name, change] of wrong) {
    const request = JSON.parse(JSON.stringify({ ...trip, ...change }));
    await expect(createTrip(owner, copyTrip(request)), name).rejects.toThrow();
  }
  expect(await row(owner, trip.id)).toMatchObject({ revision, trip });
});

test("over the date line, a flight may leave the day after the trip when it lands within it", async () => {
  const { trip, revision } = await saved();
  const flying = (day: string, arrivalDay: string) => {
    const time = {
      start: ticketEndpoint(day, "00:30", "Asia/Shanghai"),
      end: ticketEndpoint(arrivalDay, "21:25", "America/Vancouver"),
    };
    const legs = [{ id: newId(), type: "Flight" as const, route: { from: "CAN", to: "YVR" }, time }];
    return { ...trip, transport: [...trip.transport, { ...newRow(trip), legs }] };
  };
  for (const wrong of [flying("2027-04-11", "2027-04-11"), flying("2027-04-12", "2027-04-11")]) {
    expect(() => validateTrip(wrong)).toThrow(/departure date within the trip/);
    await expect(saveTrip(owner, wrong, revision)).rejects.toThrow("Transport outside the trip");
  }
  const home = flying("2027-04-11", "2027-04-10");
  validateTrip(home);
  await saveTrip(owner, home, revision);
  expect((await row(owner, trip.id)).trip.transport).toHaveLength(trip.transport.length + 1);
});

test("the database refuses what the app would not open", async () => {
  const { trip, revision } = await saved();
  const activity = trip.activities.find((a) => a.kind === "activity")!;
  const plain = trip.visits.find((v) => v.plan.kind === "activity" && !v.holds && !v.parentId)!;
  const [transport] = trip.transport;
  const [ride] = transport.legs;
  const onRide = (values: object) => ({ transport: [{ ...transport, legs: [{ ...ride, ...values }] }] });
  const [stay] = trip.stays;
  const change = <T extends { id: string }>(rows: T[], { id }: T, values: object) =>
    rows.map((r) => (r.id === id ? { ...r, ...values } : r));
  const visit = (values: object) => ({ visits: change(trip.visits, plain, values) });
  const onActivity = (values: object) => ({ activities: change(trip.activities, activity, values) });
  const years = (time: typeof plain.time, zone = time.start.zone) => ({
    start: { instant: time.start.instant.replace("2027", "2029"), zone },
    end: { instant: time.end.instant.replace("2027", "2029"), zone },
  });
  const zone = (name: string) => visit({ time: { ...plain.time, end: { ...plain.time.end, zone: name } } });
  const placeToStay = trip.activities.find((a) => a.kind === "stay")!;
  const onPlace = (values: object) => ({ activities: change(trip.activities, placeToStay, values) });
  const booking = { activityId: stay.primaryActivityId };
  const wrong: [string, object][] = [
    ["an activity without a name", onActivity({ name: " " })],
    ["an unknown kind", onActivity({ kind: "party" })],
    ["a negative duration", onActivity({ suggestedDuration: -5 })],
    ["a region without a name", onActivity({ region: " " })],
    ["an area without a width", onActivity({ spot: { south: 1, west: 2, north: 3, east: 2 } })],
    ["an area upside down", onActivity({ spot: { south: 3, west: 2, north: 1, east: 4 } })],
    ["a pin off the globe", onActivity({ spot: { south: 91, west: 2, north: 91, east: 2 } })],
    ["half a pin", onActivity({ spot: { south: 1, west: 2 } })],
    [
      "a nightly price on an activity",
      onActivity({ nightlyPrice: { amount: 100, currency: "USD", fees: "unknown" } }),
    ],
    ["a cancellation policy on an activity", onActivity({ cancellationPolicy: "Non-refundable" })],
    ["a negative nightly price", onPlace({ nightlyPrice: { amount: -1, currency: "USD", fees: "unknown" } })],
    [
      "a nightly price too large",
      onPlace({ nightlyPrice: { amount: 1e12, currency: "USD", fees: "unknown" } }),
    ],
    [
      "a nightly price with a bad currency",
      onPlace({ nightlyPrice: { amount: 100, currency: "usd", fees: "unknown" } }),
    ],
    ["a partial nightly price", onPlace({ nightlyPrice: { amount: 100 } })],
    ["an empty cancellation policy", onPlace({ cancellationPolicy: " " })],
    ["a visit outside the trip", visit({ time: years(plain.time) })],
    ["a visit shown on a day outside the trip", visit({ time: { ...plain.time, displayDay: "2029-01-01" } })],
    [
      "an idea on a day outside the trip",
      {
        dayIdeas: [
          {
            ...newRow(trip),
            activityId: activity.id,
            order: 0,
            placement: { kind: "day", date: "2029-01-01" },
          },
        ],
      },
    ],
    ...([[idFor("nobody")], []] as string[][]).map((travelerIds): [string, object] => [
      "an Anytime item for " + (travelerIds[0] ? "nobody" : "no one"),
      {
        dayIdeas: [
          {
            ...newRow(trip),
            activityId: activity.id,
            order: 0,
            placement: { kind: "day", date: trip.startDate, travelerIds },
          },
        ],
      },
    ]),
    ["an unknown home time zone", { timeZone: "Mars/Base" }],
    ["an empty home time zone", { timeZone: "" }],
    ["no home time zone", { timeZone: undefined }],
    ["a visit in an unknown time zone", zone("Mars/Base")],
    ["a time zone that only the database knows", zone("ABC3")],
    ["a time zone that is only an offset", zone("+05:30")],
    [
      "the same option twice",
      visit({
        bookings: [],
        plan: {
          kind: "choice",
          label: "Lunch",
          candidateActivityIds: [activity.id, activity.id],
          primaryActivityId: null,
        },
      }),
    ],
    ["transport without a route", onRide({ route: undefined })],
    ["a landing after the trip", onRide({ time: { ...ride.time!, end: years(ride.time!).end } })],
    [
      "two bookings for one place to stay",
      { stays: change(trip.stays, stay, { bookings: [booking, booking] }) },
    ],
  ];
  for (const [name, values] of wrong) {
    const request = JSON.parse(JSON.stringify({ ...trip, ...values }));
    expect(() => validateTrip(request), name).toThrow();
    await expect(createTrip(owner, copyTrip(request)), name).rejects.toThrow();
  }
  expect(await row(owner, trip.id)).toMatchObject({ revision, trip });
});

test("the database takes every time zone the app offers", async () => {
  const { trip, revision } = await saved();
  const plain = trip.visits.find((v) => v.plan.kind === "activity" && !v.holds && !v.parentId)!;
  const names = timeZoneNames();
  expect(names).toContain("GMT+0");
  const visits = names.map((zone) => ({
    ...plain,
    ...newRow(trip),
    bookings: [],
    time: { ...plain.time, end: { ...plain.time.end, zone } },
  }));
  const next = { ...trip, visits: [...trip.visits, ...visits] };
  validateTrip(structuredClone(next));
  await saveTrip(owner, next, revision);
  expect((await row(owner, trip.id)).trip.visits).toHaveLength(next.visits.length);
});
