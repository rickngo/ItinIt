import { expect, test } from "vitest";
import {
  addDays,
  idKinds,
  type RecordKind,
  recordKinds,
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
import { everyDetail, names } from "../everyDetail";
import { apart, copyTrip } from "../trips";
import { createTrip, saveTrip } from "../saving";
import { idFor, me, traveler } from "../ids";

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

const made = "member-" + uid(1);

const withWords = <T>(trip: T, words: string[] = []): T =>
  JSON.parse(
    words.reduce(
      (text, word) => text.replaceAll(idFor(word), word),
      JSON.stringify(trip).replaceAll(me, made),
    ),
  );

const isIn = (ids: Set<unknown>, value: unknown) => typeof value === "string" && ids.has(value);
function idsIn(value: unknown, ids = new Set<unknown>()) {
  if (!value || typeof value !== "object") return ids;
  if ("id" in value) ids.add(value.id);
  for (const inner of Object.values(value)) idsIn(inner, ids);
  return ids;
}

function numbered(trip: Trip, kinds: readonly RecordKind[] = recordKinds) {
  const ids = idsIn(trip);
  const numbers = new Map<unknown, string>();
  const number = (value: unknown) => {
    if (!numbers.has(value)) numbers.set(value, "#" + numbers.size);
    return numbers.get(value);
  };
  const plain = (value: unknown, name: (id: unknown) => unknown): unknown => {
    if (isIn(ids, value)) return name(value);
    if (Array.isArray(value)) return value.map((inner) => plain(inner, name));
    if (!value || typeof value !== "object") return value;
    const entries = Object.entries(value).filter(([, inner]) => inner !== undefined);
    return Object.fromEntries(
      entries.sort(([a], [b]) => (a < b ? -1 : 1)).map(([key, inner]) => [key, plain(inner, name)]),
    );
  };
  const text = (row: unknown) => JSON.stringify(plain(row, () => "#"));
  return kinds.map((kind) => [
    kind,
    (trip[kind] as unknown[])
      .toSorted((a, b) => (text(a) < text(b) ? -1 : 1))
      .map((row) => plain(row, number)),
  ]);
}

async function carryOver(migration: string, saved: object) {
  const db = await database(migration);
  await db.rpc(1, "save_trip", saved, null);
  for (const step of db.steps) await step.apply();
  const [opened] = await db.rpc(1, "load_trips");
  const read = decodeTrip(opened!.trip);
  expect(read).toEqual(opened!.trip);
  expect([...idsIn(read)].filter((id) => !idKinds.trip.safeParse(id).success)).toEqual([]);
  return { db, read, ...opened! };
}

test("a trip in the first format keeps its plans, and its rides become transport", async () => {
  const trip = copyTrip(sampleTrip);
  trip.activities[0]!.subcategory = "Sightseeing";
  const { db, read, revision, access } = await carryOver("_flat_functions", firstFormat(trip));
  expect(revision).toBe(3);
  expect(read.travelers).toMatchObject([{ id: access.selfId }]);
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
  const kept = ["activities", "visits", "dayIdeas", "stays"] as const;
  expect(numbered(read, kept)).toEqual(numbered(trip, kept));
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
          travelerIds: [idFor("Maya")],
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
  const saved = withWords(secondFormat(before), ["Maya"]);

  const { db, read } = await carryOver("_trip_tables", saved);
  expect(numbered(read)).toEqual(numbered(before));
  await expect(createTrip(1, { ...trip, schemaVersion: 2 } as unknown as Trip, db.rpc)).rejects.toThrow(
    /Reload the page/,
  );
  await db.close();
});

function withEveryNight() {
  const trip = everyDetail();
  for (const activity of trip.activities) {
    delete activity.nightlyPrice;
    delete activity.cancellationPolicy;
    delete activity.placeId;
    delete activity.spot;
  }
  for (const { placement } of trip.dayIdeas)
    if (placement.kind === "day") {
      delete placement.zone;
      delete placement.travelerIds;
    }
  trip.nightOverrides = (["No stay yet", "No stay needed", "In transit"] as const).map((status, i) => ({
    ...newRow(trip),
    ...{ day: addDays(trip.startDate, i), status },
  }));
  return decodeTrip(trip);
}

test("a trip saved in format 3 opens in today’s words", async () => {
  const trip = withEveryNight();
  const { db, read } = await carryOver("_one_word_per_thing", withWords(thirdFormat(trip), names));
  expect(numbered(read)).toEqual(numbered(trip));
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
  expect(opened!.revision).toBe(revision + 2);
  await db.close();
});

test("a trip saved in format 5 opens after stay estimate columns are added", async () => {
  const trip = copyTrip(sampleTrip);
  trip.travelers = [traveler(trip, "Kai", me)];
  const { db, read } = await carryOver("_stay_estimates", withWords({ ...trip, schemaVersion: 5 }));
  expect(numbered(read)).toEqual(numbered(trip));
  await db.close();
});

test("a trip with every detail, its friends, hearts and reports all stay linked when IDs become real", async () => {
  const trip = everyDetail();
  for (const activity of trip.activities) {
    delete activity.placeId;
    delete activity.spot;
  }
  const real = newId();
  trip.activities.push({ ...newRow(trip, real), name: "Garden", kind: "activity" });
  const db = await database("_real_ids");
  const saved = withWords({ ...trip, schemaVersion: 6 }, names);
  await db.rpc(1, "save_trip", saved, null);
  const old = (await db.rpc(1, "load_trips"))[0]!;
  const token = await db.rpc(1, "change_invite_link", old.trip.id, "create");
  const view = await db.rpc(1, "change_view_link", old.trip.id, "create");
  await db.rpc(2, "join_trip", token);
  await db.rpc(2, "change_traveler", old.trip.id, old.revision, "claim", "ann");
  await db.rpc(2, "set_activity_interest", old.trip.id, "a1", true);
  await db.query("insert into itinit_private.removed_travelers values($1,'gone')", [old.trip.id]);
  const before = await db.rpc(2, "load_trips");
  const hearts = await db.rpc(2, "activity_interests", old.trip.id);
  await db.rpc(1, "send_feedback", newId(), "Looks good", old.trip.id, "agenda", "1", "Chrome", null);
  const deleted = newId();
  for (const id of [deleted, "old-trip"])
    await db.query(
      "insert into itinit_private.feedback select (jsonb_populate_record(f,jsonb_build_object('id',gen_random_uuid(),'trip_id',$1::text,'message','Gone','sent_at',now()+interval '1 hour'))).* from itinit_private.feedback f limit 1",
      [id],
    );

  for (const step of db.steps) await step.apply();

  const reports = await db.query(
    "select trip_id from itinit_private.feedback where message='Gone' order by 1",
  );
  expect(reports.rows).toEqual([{ trip_id: deleted }, { trip_id: null }]);
  const [mine] = await db.rpc(1, "load_trips");
  const [theirs] = await db.rpc(2, "load_trips");
  const read = decodeTrip(theirs!.trip);
  expect(numbered(read)).toEqual(numbered(trip));
  expect([...idsIn(read)].filter((id) => !idKinds.trip.safeParse(id).success)).toEqual([]);
  expect(read.activities.find(({ name }) => name === "Garden")!.id).toBe(real);
  const called = (name: string) => read.travelers.find((person) => person.name === name)!.id;
  expect(theirs!.access.selfId).toBe(called("ann"));
  expect(mine!.access.selfId).toBe(called("me"));
  expect(
    theirs!.labels.map(({ id, ...label }) => [read.travelers.find((t) => t.id === id)!.name, label]),
  ).toEqual(before[0]!.labels.map(({ id, ...label }) => [id === made ? "me" : id, label]));
  const museum = read.activities.find(({ name }) => name === "Museum")!.id;
  expect(hearts).toHaveLength(1);
  expect(await db.rpc(2, "activity_interests", read.id)).toEqual([{ ...hearts[0], activityId: museum }]);
  expect((await db.feedback())[0]).toMatchObject({ message: "Looks good", trip_id: read.id });
  const removed = await db.query("select trip_id from itinit_private.removed_travelers");
  expect(removed.rows).toEqual([{ trip_id: read.id }]);
  expect(await db.rpc(3, "invitation", token)).toMatchObject({ title: trip.title });
  expect(await db.rpc(0, "read_link", view)).toMatchObject({ id: read.id });
  const next = { ...read, title: "Changed afterwards" };
  await saveTrip(2, next, theirs!.revision, db.rpc);
  expect((await db.rpc(1, "load_trips"))[0]!.trip.title).toBe(next.title);
  await db.close();
});

test("a stay or Anytime item that names everyone becomes everyone’s, and others keep their people", async () => {
  const trip = structuredClone(everyDetail());
  const everyone = trip.travelers.map(({ id }) => id);
  const [first, second] = trip.stays;
  first!.travelerIds = everyone;
  second!.travelerIds = [me];
  const idea = trip.dayIdeas.find(({ placement }) => placement.kind === "day")!;
  Object.assign(idea.placement, { travelerIds: everyone });
  const db = await database("_everyone_by_name");
  await createTrip(1, trip, db.rpc);
  for (const step of db.steps) await step.apply();
  const [opened] = await db.rpc(1, "load_trips");
  const read = decodeTrip(opened!.trip);
  expect(byId(read.stays).map((stay) => stay.travelerIds)).toEqual(
    byId(trip.stays).map((stay) => (stay.id === second!.id ? [me] : undefined)),
  );
  expect(read.dayIdeas.find(({ id }) => id === idea.id)!.placement).not.toHaveProperty("travelerIds");
  await db.close();
});
