import { afterAll, beforeAll, expect, test } from "vitest";
import { PATCH, POST } from "../../app/api/trips/route";
import {
  agendaItems,
  decodeSharedTrip,
  decodeTrip,
  makeRange,
  newId,
  newRow,
  regionNames,
  type Trip,
  validateTrip,
} from "../../lib/model";
import { addTravelers, applyItem, foreseeEdit, moveEntry, saveJourney } from "../../lib/planning";
import { sampleTrip } from "../../lib/sampleTrip";
import { timeZoneNames } from "../../lib/timeZones";
import { database, email, invite, row, rpc, session, uid } from "../cloudFixture";
import { allApart, apart, copyTrip, plan } from "../trips";

const [owner, editor, stranger] = [21, 22, 23];
let db: Awaited<ReturnType<typeof database>>;
beforeAll(async () => {
  db = await database();
});
afterAll(() => db.close());

async function shared(trip = copyTrip(sampleTrip)) {
  await rpc(owner, "save_trip", trip, null);
  await invite(owner, trip.id, editor);
  await row(editor, trip.id);
  return trip;
}

async function save(n: number, base: Trip | undefined, next: Trip, revision: number | null, more = {}) {
  const response = await POST(
    new Request("http://itinit.test/api/trips", {
      method: "POST",
      headers: n ? { Authorization: "Bearer " + session(n).access_token } : {},
      body: JSON.stringify({ trip: next, base, revision, ...more }),
    }),
  );
  return { status: response.status, body: await response.json() };
}

test("nobody reaches a function without signing in, except the two that open a link", async () => {
  const functions = await db.functions();
  expect(functions.length).toBeGreaterThan(20);
  const open = functions.filter((f) => f.anonymous).map((f) => f.name);
  expect(open.sort()).toEqual(["itinit_invitation", "itinit_read_link"]);
  expect(await db.openTables()).toEqual([]);
});

test("a stranger gets nothing from a trip, and only its owner manages it", async () => {
  const { id } = await shared();
  const activity = (await row(owner, id)).trip.activities[0].id;
  const { trip, revision } = await row(owner, id);
  const everyone: (() => [Parameters<typeof rpc>[1], ...unknown[]])[] = [
    () => ["save_trip", { ...trip, title: "Taken" }, revision],
    () => ["activity_interests", id],
    () => ["set_activity_interest", id, activity, true],
    () => ["change_traveler", id, revision, "claim", trip.travelers[0].id],
  ];
  const ownerOnly: typeof everyone = [
    () => ["remove_editor", id, uid(editor)],
    () => ["view_link", id],
    () => ["change_view_link", id, "create"],
    () => ["invite_link", id],
    () => ["change_invite_link", id, "create"],
    () => ["assign_traveler", id, revision, trip.travelers[0].id, uid(editor)],
    () => ["delete_trip", id],
  ];
  expect(await row(stranger, id)).toBeUndefined();
  expect(await rpc(stranger, "load_trip", id)).toBeNull();
  for (const call of [...everyone, ...ownerOnly])
    for (const n of [0, stranger]) await expect(rpc(n, ...call()), call()[0]).rejects.toThrow();
  for (const call of ownerOnly) await expect(rpc(editor, ...call()), call()[0]).rejects.toThrow();
  expect((await row(owner, id)).revision).toBe(revision);
});

test("saving one trip leaves the others as they were", async () => {
  const [one, two] = [await shared(), await shared()];
  const before = await row(owner, two.id);
  const { trip, revision } = await row(owner, one.id);
  const saved = await save(owner, trip, { ...trip, title: "Renamed" }, revision);
  expect(saved.body.trip.title).toBe("Renamed");
  expect(await row(owner, two.id)).toEqual(before);
});

test("a view link shows the plan and nothing private", async () => {
  const trip = copyTrip(sampleTrip);
  const secret = "SECRET";
  const [coffee, pottery] = [trip.visits[0], trip.visits.find((v) => v.bookings.length)!];
  coffee.notes = secret;
  pottery.bookings[0].reference = secret;
  trip.activities.forEach((a) => (a.notes = secret));
  trip.travelers = [{ ...newRow(trip, "guest"), name: secret }];
  const [stay] = trip.stays;
  const other = { ...trip.activities.find((a) => a.id === stay.activityId)!, ...newRow(trip), name: secret };
  trip.activities.push(other);
  stay.notes = secret;
  stay.bookings = [];
  stay.comparing = true;
  const quote = {
    currency: "EUR",
    basis: "total",
    amount: 4242,
    fees: "included",
    dates: { checkIn: stay.checkIn, checkOut: stay.checkOut },
  } as const;
  stay.options = [{ activityId: stay.activityId, quote }, { activityId: other.id }];
  await shared(trip);
  const link = await rpc(owner, "change_view_link", trip.id, "create");
  const token = link!;
  const seen = await rpc(0, "read_link", token);
  const text = JSON.stringify(seen);
  expect(text).toContain("Morning coffee");
  for (const hidden of [secret, "4242", "Hana House", "Evening on the Kamo River", email(owner), uid(owner)])
    expect(text, hidden).not.toContain(hidden);
  expect(seen.visits.flatMap((v) => v.bookings)).toEqual([]);

  const next = (await rpc(owner, "change_view_link", trip.id, "reset"))!;
  expect(await rpc(0, "read_link", token)).toBeNull();
  expect(await rpc(0, "read_link", next)).not.toBeNull();
  await rpc(owner, "change_view_link", trip.id, "off");
  expect(await rpc(0, "read_link", next)).toBeNull();
});

test("two people save at once and both edits survive, exactly as each saw them", async () => {
  const { id } = await shared();
  const { trip, revision } = await row(owner, id);
  const item = (title: string) => agendaItems(trip).find((i) => i.title === title)!;
  const mine = applyItem(trip, { ...item("Morning coffee"), notes: "By the window" });
  const theirs = moveEntry(trip, item("Tea and wagashi").id, { date: "2027-04-08", time: "15:00" });
  const replies = await Promise.all([
    save(owner, trip, mine, revision),
    save(editor, trip, theirs, revision),
  ]);
  expect(replies.map((r) => r.status)).toEqual([200, 200]);
  const latest = await row(owner, id);
  expect(latest.revision).toBe(revision + 2);
  expect(latest.trip).toEqual(foreseeEdit(trip, theirs, foreseeEdit(trip, mine, trip)));

  const clash = await save(
    editor,
    trip,
    applyItem(trip, { ...item("Morning coffee"), notes: "No" }),
    revision,
  );
  expect(clash).toEqual({ status: 409, body: { error: expect.stringContaining("Someone else changed") } });
  await expect(rpc(editor, "save_trip", { ...trip, title: "Old" }, revision)).rejects.toThrow();
  expect((await row(owner, id)).revision).toBe(revision + 2);
});

test("the server refuses a save without an account, access or a valid trip", async () => {
  const { id } = await shared();
  const { trip, revision } = await row(owner, id);
  const renamed = { ...trip, title: "Renamed" };
  expect((await save(0, trip, renamed, revision)).status).toBe(401);
  expect((await save(stranger, trip, renamed, revision)).status).toBe(403);
  expect((await save(owner, undefined, renamed, revision)).status).toBe(400);
  const broken = { ...trip, visits: [...trip.visits, trip.visits[0]] };
  expect((await save(owner, trip, broken, revision)).status).toBe(400);
  expect((await row(owner, id)).trip).toEqual(trip);
});

test("the server refuses a traveler change without access, a confirmed booking or the latest trip", async () => {
  const people = ["Sam", "Amy"];
  const plain = copyTrip(sampleTrip);
  const { id } = await shared(
    addTravelers(
      plain,
      people.map((name) => ({ ...newRow(plain, name), name })),
    ),
  );
  const { revision } = await row(owner, id);
  const change = async (n: number, change: object, at = revision) => {
    const response = await PATCH(
      new Request("http://itinit.test/api/trips", {
        method: "PATCH",
        headers: n ? { Authorization: "Bearer " + session(n).access_token } : {},
        body: JSON.stringify({ id, revision: at, change }),
      }),
    );
    return response.status;
  };
  const remove = { action: "delete", id: "Sam", confirmBookings: false };
  expect(await change(0, remove)).toBe(401);
  expect(await change(stranger, remove)).toBe(403);
  expect(await change(editor, { ...remove, confirmBookings: "true" })).toBe(400);
  expect(await change(editor, remove)).toBe(400);
  expect(await change(editor, { action: "assign", id: "Sam", account: uid(owner) })).toBe(403);
  expect(await change(editor, { action: "claim", id: "Sam" })).toBe(200);
  expect(await change(owner, { ...remove, confirmBookings: true })).toBe(409);
  const latest = await row(owner, id);
  expect(await change(owner, { ...remove, confirmBookings: true }, latest.revision)).toBe(403);
  expect((await row(owner, id)).trip.travelers).toHaveLength(latest.trip.travelers.length);
});

test("only a parent activity can hold others, and a view link shows what belongs together", async () => {
  const { id } = await shared();
  const { trip, revision } = await row(owner, id);
  const inside = trip.visits.find((v: Trip["visits"][number]) => v.parentId)!;
  const parent = trip.visits.find((v: Trip["visits"][number]) => v.id === inside.parentId)!;
  const other = trip.visits.find((v: Trip["visits"][number]) => !v.holds && !v.parentId)!;
  const changed = (row: { id: string }, change: object) => ({
    ...trip,
    visits: trip.visits.map((v: Trip["visits"][number]) => (v.id === row.id ? { ...v, ...change } : v)),
  });
  for (const wrong of [
    changed(inside, { parentId: other.id }),
    changed(parent, { holds: undefined }),
    changed(parent, { parentId: parent.id }),
  ])
    await expect(rpc(owner, "save_trip", wrong, revision)).rejects.toThrow(/parent activity/);
  expect((await row(owner, id)).revision).toBe(revision);

  const token = await rpc(owner, "change_view_link", id, "create");
  const seen = await rpc(0, "read_link", token);
  const visit = (key: string) => seen.visits.find((v: { id: string }) => v.id === key)!;
  expect(visit(parent.id).holds).toBe(true);
  expect(visit(inside.id).parentId).toBe(parent.id);
  expect(visit(other.id)).not.toHaveProperty("holds");
});

test("a view link says which visits are quick items, and nothing else new", async () => {
  const day = sampleTrip.startDate;
  const { id } = await shared(
    copyTrip(plan(sampleTrip, "Pick up rental", day, "20:00", { itineraryOnly: true })),
  );
  const seen = await rpc(0, "read_link", await rpc(owner, "change_view_link", id, "create"));
  const marked = decodeSharedTrip(seen).trip.activities.filter((a) => a.itineraryOnly);
  expect(marked.map((a) => a.name)).toEqual(["Pick up rental"]);
  expect(seen.activities.filter((a) => "itineraryOnly" in a)).toHaveLength(1);
});

const oldRides = [
  { name: "Train to Arashiyama", address: "Kyoto Station" },
  { name: "Tram to the gardens", address: "Arashiyama" },
];

/** A trip as format 2 saved it: plans listed their visits, and regions and flight times were separate. */
function secondFormat(trip: Trip) {
  const regions = regionNames(trip).map((name) => ({ ...newRow(trip, "region-" + name), name }));
  const flight = trip.activities.find((a) => a.subcategory === "Flight")?.id;
  return {
    ...trip,
    schemaVersion: 2,
    regions,
    activities: trip.activities.map(({ region, ...a }) => ({
      ...a,
      regionId: region ? "region-" + region : null,
    })),
    visits: trip.visits.map(({ pathId: _, ...v }) =>
      v.plan.kind === "activity" && v.plan.activityId === flight
        ? { ...v, flightTime: v.bookings[0]?.ticketTime ?? v.time }
        : v,
    ),
    splits: trip.splits.map((s) => ({
      ...s,
      paths: s.paths.map((p) => ({
        ...p,
        visitIds: trip.visits.filter((v) => v.pathId === p.id).map((v) => v.id),
      })),
    })),
  };
}

/** The sample as it was saved while a ride was an activity of its own, and activities had categories. */
function earlierFormat() {
  const trip = copyTrip(sampleTrip);
  const rides = trip.visits.filter((v) => v.route);
  rides.forEach((ride, i) => {
    const id = "old-ride-" + i;
    delete ride.route;
    delete ride.time.start.localZone;
    ride.plan = { kind: "activity", activityId: id };
    const mode = { kind: "transport" as const, subcategory: "Train", notes: "", website: "" };
    trip.activities.push({ ...newRow(trip, id), ...mode, ...oldRides[i]! });
  });
  trip.journeys = [];
  trip.activities = trip.activities.filter((a) => a.name !== "Train");
  trip.activities[0]!.subcategory = "Heritage";
  return {
    trip,
    saved: {
      ...secondFormat(trip),
      categories: [],
      blocks: [],
      activities: secondFormat(trip).activities.map((a) => ({ ...a, categoryIds: [] })),
    },
  };
}

test("a trip in the earlier format keeps its plans, and its rides become journeys", async () => {
  const old = await database("_flat_functions");
  const { trip, saved } = earlierFormat();
  await old.rpc(1, "save_trip", saved, null);
  for (const step of old.steps) await step.apply();
  const [{ trip: after, revision, access }] = await old.rpc(1, "load_trips");
  const read = decodeTrip(after);
  expect(read).toEqual(after);
  expect(revision).toBe(2);
  expect(access.selfId).toBe("member-" + uid(1));

  const rides = trip.visits.filter((v) => v.plan.kind === "activity" && v.plan.activityId.startsWith("old-"));
  const train = read.activities.filter((a) => a.kind === "transport");
  expect(train).toMatchObject([{ name: "Train", subcategory: "Train" }]);
  expect(read.journeys.map((j) => j.legs)).toEqual(expect.arrayContaining(rides.map((v) => [{ id: v.id }])));
  expect(read.journeys).toHaveLength(rides.length);
  const moved = rides.map((v) => read.visits.find((r) => r.id === v.id)!);
  expect(moved.map((v) => v.route)).toEqual([
    { from: "Kyoto Station", to: "Arashiyama" },
    { from: "Arashiyama", to: "the gardens" },
  ]);
  expect(moved.map((v) => [v.time.start.instant, v.time.end])).toEqual(
    rides.map((v) => [v.time.start.instant, v.time.end]),
  );

  const others = (t: Trip) => t.visits.filter((v) => !rides.some((r) => r.id === v.id));
  const byId = <T extends { id: string }>(rows: T[]) => rows.toSorted((a, b) => a.id.localeCompare(b.id));
  expect(byId(others(read))).toEqual(byId(others(trip)));
  for (const list of ["dayIdeas", "stays"] as const)
    expect(byId<{ id: string }>(read[list])).toEqual(byId<{ id: string }>(trip[list]));
  expect(byId(read.activities.filter((a) => a.kind !== "transport"))).toEqual(
    byId(
      trip.activities
        .filter((a) => a.kind !== "transport")
        .map((a) => (a.subcategory === "Heritage" ? { ...a, subcategory: "Sightseeing" } : a)),
    ),
  );
  await old.close();
});

test("a trip in format 2 keeps its separate plans, regions and flight times", async () => {
  const old = await database("_trip_format_3");
  const day = "2027-04-07";
  const mode = { ...newRow(sampleTrip), kind: "transport" as const, name: "Flight", subcategory: "Flight" };
  const flight = {
    id: newId(),
    mode,
    route: { from: "KIX", to: "HND" },
    date: day,
    arrivalDate: day,
    departureZone: sampleTrip.timeZone,
    arrivalZone: sampleTrip.timeZone,
    time: makeRange(day, "19:00", "20:00", sampleTrip.timeZone),
    booked: true,
  };
  const trip = copyTrip(saveJourney(apart, undefined, [flight]));
  expect(trip.visits.some((v) => v.pathId)).toBe(true);
  const saved = structuredClone(secondFormat(trip));
  for (const v of saved.visits) if ("flightTime" in v) delete v.bookings[0]!.ticketTime;
  await old.rpc(1, "save_trip", saved, null);
  for (const step of old.steps) await step.apply();
  const [{ trip: after }] = await old.rpc(1, "load_trips");
  const byId = (rows: Trip["visits" | "activities"]) => rows.toSorted((a, b) => (a.id < b.id ? -1 : 1));
  const read = decodeTrip(after);
  expect(read).toEqual(after);
  expect(byId(read.visits)).toEqual(byId(trip.visits));
  expect(byId(read.activities)).toEqual(byId(trip.activities));
  expect(read.splits.map((s) => s.paths.map((p) => p.id))).toEqual(
    trip.splits.map((s) => s.paths.map((p) => p.id)),
  );
  await expect(old.rpc(1, "save_trip", { ...saved, id: newId() }, null)).rejects.toThrow(/Reload the page/);
  await old.close();
});

test("an app from before a new trip format has to reload, and a huge trip is refused", async () => {
  const { id } = await shared();
  const { trip, revision } = await row(owner, id);
  const post = async (next: object) => {
    const headers = { Authorization: "Bearer " + session(owner).access_token };
    const body = JSON.stringify({ trip: next, base: trip, revision });
    const answer = await POST(
      new Request("http://test.example/api/trips", { method: "POST", headers, body }),
    );
    return [answer.status, (await answer.json()).error];
  };
  const older = { ...trip, schemaVersion: 2 };
  expect(await post(older)).toEqual([400, expect.stringMatching(/Reload the page/)]);
  await expect(rpc(owner, "save_trip", older, revision)).rejects.toThrow(/Reload the page/);
  const [first, ...others] = trip.visits;
  const huge = { ...trip, visits: [{ ...first!, notes: "long ".repeat(500_000) }, ...others] };
  expect(await post(huge)).toEqual([400, expect.stringMatching(/too large/)]);
  await expect(rpc(owner, "save_trip", huge, revision)).rejects.toThrow(/too large/);
  expect((await row(owner, id)).revision).toBe(revision);
});

test("the database refuses a trip whose records don't fit together", async () => {
  const { id } = await shared(copyTrip(allApart("Maya")));
  const { trip, revision } = await row(owner, id);
  const [split] = trip.splits;
  const [stay] = trip.stays;
  const [journey] = trip.journeys;
  const first = trip.visits.find((v) => v.plan.kind === "activity" && !v.holds && !v.parentId && !v.route)!;
  const visit = (change: object) => ({
    visits: trip.visits.map((v) => (v.id === first.id ? { ...v, ...change } : v)),
  });
  const wrong: [string, object][] = [
    ["no title", { title: " " }],
    ["dates the wrong way around", { startDate: trip.endDate, endDate: trip.startDate }],
    ["a missing list", { nightOverrides: undefined }],
    ["another trip's record", { travelers: [{ ...trip.travelers[0], tripId: "other" }] }],
    ["the same ID twice", { visits: [...trip.visits, trip.visits[0]] }],
    ["an unknown plan", visit({ pathId: "nobody" })],
    ["an unknown activity", visit({ plan: { kind: "activity", activityId: "nobody" } })],
    ["no activity", visit({ plan: { kind: "activity" } })],
    ["a visit that ends first", visit({ time: { start: first.time.end, end: first.time.start } })],
    ["a visit without times", visit({ time: undefined })],
    ["a booking for something else", visit({ bookings: [{ activityId: "nobody" }] })],
    ["attendance without a split", visit({ attendance: { include: [], exclude: [] } })],
    ["one path", { splits: [{ ...split, paths: split.paths.slice(0, 1) }] }],
    ["overlapping splits", { splits: [split, { ...split, id: newId(), paths: [] }] }],
    [
      "one person on two paths",
      {
        splits: [
          { ...split, paths: split.paths.map((p) => ({ ...p, travelerIds: [trip.travelers[0].id] })) },
        ],
      },
    ],
    [
      "a path for nobody, and somebody without one",
      { splits: [{ ...split, paths: split.paths.map((p, i) => (i ? { ...p, travelerIds: [] } : p)) }] },
    ],
    ["a stay outside the trip", { stays: [{ ...stay, checkOut: "2028-01-01" }] }],
    ["a stay that isn't in a hotel", { stays: [{ ...stay, activityId: trip.activities[0].id }] }],
    ["an unknown guest", { stays: [{ ...stay, travelerIds: ["nobody"] }] }],
    ["a stay for nobody", { stays: [{ ...stay, travelerIds: [] }] }],
    ["an unknown night", { nightOverrides: [{ ...newRow(trip), day: trip.startDate, status: "Other" }] }],
    ["an empty journey", { journeys: [{ ...journey, legs: [] }] }],
    ["an unknown leg", { journeys: [{ ...journey, legs: [{ id: "nobody" }] }] }],
    [
      "an unknown passenger",
      { journeys: [{ ...journey, legs: [{ ...journey.legs[0], travelerIds: ["nobody"] }] }] },
    ],
    ["transport outside a journey", { journeys: [] }],
  ];
  for (const [name, change] of wrong) {
    const request = JSON.parse(JSON.stringify({ ...trip, ...change }));
    await expect(rpc(owner, "save_trip", request, revision), name).rejects.toThrow();
  }
  expect(await row(owner, id)).toMatchObject({ revision, trip });
});

test("the database refuses what the app would not open", async () => {
  const { id } = await shared();
  const { trip, revision } = await row(owner, id);
  const activity = trip.activities.find((a) => a.kind === "activity")!;
  const plain = trip.visits.find((v) => v.plan.kind === "activity" && !v.holds && !v.parentId && !v.route)!;
  const ride = trip.visits.find((v) => v.route)!;
  const [stay] = trip.stays;
  const change = <T extends { id: string }>(rows: T[], { id }: T, values: object) =>
    rows.map((r) => (r.id === id ? { ...r, ...values } : r));
  const visit = (values: object, target = plain) => ({ visits: change(trip.visits, target, values) });
  const saved = (values: object) => ({ activities: change(trip.activities, activity, values) });
  const years = (time: typeof plain.time, zone = time.start.zone) => ({
    start: { instant: time.start.instant.replace("2027", "2029"), zone },
    end: { instant: time.end.instant.replace("2027", "2029"), zone },
  });
  const zone = (name: string) => visit({ time: { ...plain.time, end: { ...plain.time.end, zone: name } } });
  const booking = { activityId: stay.activityId };
  const wrong: [string, object][] = [
    ["an activity without a name", saved({ name: " " })],
    ["an unknown kind", saved({ kind: "party" })],
    ["a negative duration", saved({ suggestedDuration: -5 })],
    ["a region without a name", saved({ region: " " })],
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
    ["an unknown home time zone", { timeZone: "Mars/Base" }],
    ["an empty home time zone", { timeZone: "" }],
    ["no home time zone", { timeZone: undefined }],
    ["a visit in an unknown time zone", zone("Mars/Base")],
    ["a time zone that only the database knows", zone("ABC3")],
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
    ["a route on an ordinary visit", visit({ route: { from: "A", to: "B" } })],
    ["transport without a route", visit({ route: undefined }, ride)],
    ["a landing after the trip", visit({ time: { ...ride.time, end: years(ride.time).end } }, ride)],
    ["two bookings for one hotel", { stays: change(trip.stays, stay, { bookings: [booking, booking] }) }],
  ];
  for (const [name, values] of wrong) {
    const request = JSON.parse(JSON.stringify({ ...trip, ...values }));
    expect(() => validateTrip(request), name).toThrow();
    await expect(rpc(owner, "save_trip", request, revision), name).rejects.toThrow();
  }
  expect(await row(owner, id)).toMatchObject({ revision, trip });
});

test("the database takes every time zone the app offers", async () => {
  const { id } = await shared();
  const { trip, revision } = await row(owner, id);
  const plain = trip.visits.find((v) => v.plan.kind === "activity" && !v.holds && !v.parentId && !v.route)!;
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
  await rpc(owner, "save_trip", next, revision);
  expect((await row(owner, id)).trip.visits).toHaveLength(next.visits.length);
});
