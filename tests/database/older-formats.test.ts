import { expect, test } from "vitest";
import {
  addDays,
  collections,
  decodeTrip,
  type Leg,
  makeRange,
  modeOf,
  newId,
  newRow,
  regionNames,
  type SavedMode,
  timedLegs,
  type Trip,
} from "../../lib/model";
import { sampleTrip } from "../../lib/sampleTrip";
import { database, uid } from "../cloudFixture";
import { everyDetail } from "../everyDetail";
import { apart, copyTrip } from "../trips";

const byId = <T extends { id: string }>(rows: T[]) => rows.toSorted((a, b) => (a.id < b.id ? -1 : 1));

const modeId = (leg: Leg) => leg.modeId ?? "mode-" + leg.type;

function rideVisit(trip: Trip, { id, ...leg }: ReturnType<typeof timedLegs>[number]) {
  const { ticketTime, ...booking } = leg.booking ?? {};
  const flight = modeOf(trip, { ...leg }).type === "Flight";
  const activityId = modeId({ id, ...leg });
  return {
    ...newRow(trip, id),
    route: leg.route,
    plan: { kind: "activity", activityId },
    time: { ...leg.time, start: { ...leg.time.start, zone: trip.timeZone, localZone: leg.time.start.zone } },
    notes: leg.notes ?? "",
    bookings: leg.booking ? [{ ...booking, activityId, ...(!flight && { ticketTime }) }] : [],
    ...(flight && { flightTime: ticketTime ?? leg.time }),
  };
}

function plainLeg(leg: Leg) {
  const { type: _type, modeId: _mode, time: _time, pending, route, notes, booking, ...more } = leg;
  const activityId = modeId(leg);
  if (!pending) return more;
  return {
    ...more,
    pending: { ...pending, activityId, route, notes, booking: booking && { ...booking, activityId } },
  };
}

const oldStatus = {
  "No stay yet": "Needs accommodation",
  "No stay needed": "No accommodation needed",
  "In transit": "In transit",
};

/** A trip as format 3 saved it, with the words from before "stay", "transport" and "separate plans". */
function thirdFormat({ transport, separatePlans, ...trip }: Trip) {
  return {
    ...trip,
    schemaVersion: 3,
    journeys: transport,
    splits: separatePlans,
    activities: trip.activities.map((a) => ({ ...a, kind: a.kind === "stay" ? "hotel" : a.kind })),
    nightOverrides: trip.nightOverrides.map((n) => ({ ...n, status: oldStatus[n.status] })),
  };
}

/** A trip as format 2 saved it: plans listed their visits, a ride was a visit to an activity such as
 * "Train", and an undecided stay named its first option. */
function secondFormat(trip: Trip) {
  const regions = regionNames(trip).map((name) => ({ ...newRow(trip, "region-" + name), name }));
  const third = thirdFormat(trip);
  const legs = trip.transport.flatMap((j) => j.legs);
  const modes = new Map(legs.map((leg) => [modeId(leg), modeOf(trip, leg)]));
  return {
    ...third,
    schemaVersion: 2,
    regions,
    modes: undefined,
    activities: [
      ...third.activities.map(({ region, ...a }) => ({
        ...a,
        regionId: region ? "region-" + region : null,
      })),
      ...[...modes].map(([id, { name, type, notes = "", website = "" }]) => ({
        ...newRow(trip, id),
        ...{ kind: "transport", name, subcategory: type, notes, website, regionId: null },
      })),
    ],
    visits: [
      ...trip.visits.map(({ pathId: _, ...v }) => v),
      ...timedLegs(trip).map((leg) => rideVisit(trip, leg)),
    ],
    stays: trip.stays.map(({ options, primaryActivityId, ...s }) => ({
      ...s,
      ...(options.length > 1 && { options }),
      ...(!primaryActivityId && { comparing: true }),
      activityId: primaryActivityId ?? options[0]!.activityId,
    })),
    journeys: third.journeys.map((j) => ({ ...j, legs: j.legs.map(plainLeg) })),
    splits: third.splits.map((s) => ({
      ...s,
      paths: s.paths.map((p) => ({
        ...p,
        visitIds: trip.visits.filter((v) => v.pathId === p.id).map((v) => v.id),
      })),
    })),
  };
}

const oldRides = [
  { name: "Train to Arashiyama", address: "Kyoto Station" },
  { name: "Tram to the gardens", address: "Arashiyama" },
];

/** The sample as it was saved while a ride was an activity of its own, and activities had categories. */
function firstFormat(trip: Trip) {
  const saved = secondFormat(trip);
  const rides = timedLegs(trip);
  return {
    ...saved,
    categories: [],
    blocks: [],
    journeys: [],
    visits: [
      ...trip.visits,
      ...rides.map(({ id, time }, i) => ({
        ...newRow(trip, id),
        ...{ time, bookings: [], plan: { kind: "activity", activityId: "old-ride-" + i } },
      })),
    ],
    activities: [
      ...saved.activities
        .filter((a) => a.kind !== "transport")
        .map((a) => ({ ...a, ...(a.subcategory === "Sightseeing" && { subcategory: "Heritage" }) })),
      ...rides.map((_, i) => ({
        ...newRow(trip, "old-ride-" + i),
        ...{
          kind: "transport",
          subcategory: "Train",
          notes: "",
          website: "",
          regionId: null,
          ...oldRides[i]!,
        },
      })),
    ].map((a) => ({ ...a, categoryIds: [] })),
  };
}

/** Saves a trip before a migration, applies the rest, and opens the trip. */
async function carryOver(migration: string, saved: object) {
  const db = await database(migration);
  await db.rpc(1, "save_trip", saved, null);
  for (const step of db.steps) await step.apply();
  const [opened] = await db.rpc(1, "load_trips");
  const read = decodeTrip(opened!.trip);
  expect(read).toEqual(opened!.trip);
  return { db, read, ...opened! };
}

test("a trip in the first format keeps its plans, and its rides become transport", async () => {
  const trip = copyTrip(sampleTrip);
  trip.activities[0]!.subcategory = "Sightseeing";
  const { db, read, revision, access } = await carryOver("_flat_functions", firstFormat(trip));
  expect(revision).toBe(2);
  expect(access.selfId).toBe("member-" + uid(1));
  const rides = timedLegs(trip);
  expect(read.modes).toEqual([]);
  expect(read.transport).toHaveLength(rides.length);
  expect(byId(timedLegs(read))).toEqual(
    byId(
      rides.map(({ id, time }, i) => ({
        ...{ id, time, type: "Train" },
        route: { from: oldRides[i]!.address, to: oldRides[i]!.name.split(" to ")[1] },
      })),
    ),
  );
  for (const list of ["activities", "visits", "dayIdeas", "stays"] as const)
    expect(byId<{ id: string }>(read[list]), list).toEqual(byId<{ id: string }>(trip[list]));
  await db.close();
});

test("a trip in format 2 keeps its separate plans, regions, transport and stays", async () => {
  const day = "2027-04-07";
  const trip = copyTrip(apart);
  const zone = trip.timeZone;
  const boat: SavedMode = { ...newRow(trip), name: "Water bus", type: "Ferry", notes: "Buy a day pass" };
  const time = makeRange(day, "19:00", "20:00", zone);
  const flown = makeRange(day, "18:00", "19:15", zone);
  const pending = { date: day, arrivalDate: day, departureZone: zone, arrivalZone: zone };
  const booking = { reference: "TICKET" };
  trip.modes = [boat];
  trip.transport.push(
    {
      ...newRow(trip),
      legs: [
        {
          id: newId(),
          type: "Flight",
          route: { from: "KIX", to: "HND" },
          time: { ...time, start: { ...time.start, zone: "Asia/Seoul" } },
          booking: { ...booking, ticketTime: flown },
          seat: "12A",
          notes: "By the window",
        },
      ],
    },
    {
      ...newRow(trip),
      legs: [
        { id: newId(), modeId: boat.id, route: { from: "Pier", to: "Island" }, pending, booking },
        {
          id: newId(),
          type: "Walking",
          route: { from: "Island", to: "Inn" },
          pending,
          travelerIds: ["Maya"],
        },
      ],
    },
  );
  const [stay] = trip.stays;
  const other = { ...trip.activities.find((a) => a.kind === "stay")!, ...newRow(trip), name: "Other inn" };
  trip.activities.push(other);
  stay!.options.push({ activityId: other.id, notes: "Closer to the river" });
  stay!.primaryActivityId = null;
  stay!.bookings = [];
  expect(trip.visits.some((v) => v.pathId)).toBe(true);
  const before = decodeTrip(trip);
  const saved = secondFormat(before);

  const { db, read } = await carryOver("_trip_tables", saved);
  for (const list of ["activities", "modes", "visits", "dayIdeas", "stays"] as const)
    expect(byId<{ id: string }>(read[list]), list).toEqual(byId<{ id: string }>(before[list]));
  expect(read.transport).toEqual(before.transport);
  expect(read.separatePlans.map((s) => s.paths.map((p) => p.id))).toEqual(
    before.separatePlans.map((s) => s.paths.map((p) => p.id)),
  );
  await expect(db.rpc(1, "save_trip", { ...saved, id: newId() }, null)).rejects.toThrow(/Reload the page/);
  await db.close();
});

function withEveryNight() {
  const trip = everyDetail("member-" + uid(1));
  for (const activity of trip.activities) {
    delete activity.nightlyPrice;
    delete activity.cancellationPolicy;
  }
  for (const { placement } of trip.dayIdeas)
    if (placement.kind === "day") {
      delete placement.zone;
      delete placement.travelerIds;
    }
  trip.nightOverrides = (["No stay yet", "No stay needed", "In transit"] as const).map((status, i) => ({
    ...newRow(trip, "night-" + i),
    ...{ day: addDays(trip.startDate, i), status },
  }));
  return decodeTrip(trip);
}

test("a trip saved in format 3 opens in today’s words", async () => {
  const trip = withEveryNight();
  const { db, read } = await carryOver("_one_word_per_thing", thirdFormat(trip));
  for (const list of collections)
    expect(byId<{ id: string }>(read[list]), list).toEqual(byId<{ id: string }>(trip[list]));
  await db.close();
});

test("a restaurant becomes General for everyone, and other subcategories stay", async () => {
  const trip = copyTrip(sampleTrip);
  const [meal, café] = trip.activities.filter((a) => a.kind === "food");
  const sight = trip.activities.find((a) => a.kind === "activity")!;
  meal!.subcategory = sight.subcategory = "Restaurant";
  const db = await database("_drop_restaurant");
  const { revision } = await db.rpc(1, "save_trip", { ...trip, schemaVersion: 4 }, null);
  for (const step of db.steps) await step.apply();
  const [opened] = await db.rpc(1, "load_trips");
  const read = decodeTrip(opened!.trip);
  const now = (id: string) => read.activities.find((a) => a.id === id)!;
  const { subcategory: _, ...general } = meal!;
  expect(now(meal!.id)).toEqual({ ...general, revision: meal!.revision + 1 });
  expect(now(café!.id)).toEqual(café);
  expect(now(sight.id)).toEqual(sight);
  expect(opened!.revision).toBe(revision + 1);
  await db.close();
});

test("a trip saved in format 5 opens after stay estimate columns are added", async () => {
  const trip = copyTrip(sampleTrip);
  trip.travelers = [{ ...newRow(trip, "member-" + uid(1)), name: "Kai" }];
  const { db, read } = await carryOver("_stay_estimates", { ...trip, schemaVersion: 5 });
  for (const list of collections)
    expect(byId<{ id: string }>(read[list]), list).toEqual(byId<{ id: string }>(trip[list]));
  await db.close();
});
