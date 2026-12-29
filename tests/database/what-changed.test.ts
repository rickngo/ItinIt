import { afterAll, beforeAll, expect, test } from "vitest";
import { POST } from "../../app/api/trips/route";
import type { z } from "zod";
import { decodeTrip, makeRange, newRow, type TimedVisit, type Trip, TRIP_FORMAT } from "../../lib/model";
import {
  addTravelers,
  changedRecords,
  changeOf,
  deleteTraveler,
  planSeparately,
  type tripNews,
  withNews,
} from "../../lib/planning";
import { sampleTrip } from "../../lib/sampleTrip";
import { database, invite, row, rpc, session, uid } from "../cloudFixture";
import { everyDetail } from "../everyDetail";
import { copyTrip, lisbon } from "../trips";

const [owner, editor, stranger, collector, leaver] = [31, 32, 33, 34, 35];
type News = z.infer<typeof tripNews>;
let db: Awaited<ReturnType<typeof database>>;
beforeAll(async () => {
  db = await database();
});
afterAll(() => db.close());

async function shared() {
  const trip = copyTrip(sampleTrip);
  await rpc(owner, "save_trip", trip, null);
  await invite(owner, trip.id, editor);
  return row(owner, trip.id);
}

async function send(n: number, base: Trip, next: Trip, revision: number, more = {}) {
  const change = changeOf({ base, next });
  const response = await POST(
    new Request("http://itinit.test/api/trips", {
      method: "POST",
      headers: { Authorization: "Bearer " + session(n).access_token },
      body: JSON.stringify({ id: base.id, schemaVersion: TRIP_FORMAT, revision, change, ...more }),
    }),
  );
  return { status: response.status, body: await response.json() };
}

test("a trip in the version that the page has comes back without its plans, and an unknown one whole", async () => {
  const { trip, revision } = await shared();
  const ask = async (known: object) =>
    (await rpc(editor, "load_trips", known)).find(
      (found) => (found.trip?.id ?? (found as unknown as { id: string }).id) === trip.id,
    )!;
  const same = await ask({ [trip.id]: revision });
  const { trip: whole, ...member } = await ask({});
  expect(whole).toEqual(trip);
  expect(same).toEqual({ ...member, id: trip.id });
  expect((await ask({ [trip.id]: 0 })).trip).toEqual(trip);
  expect(await rpc(stranger, "load_trips", { [trip.id]: revision })).toEqual([]);
});

test("a photo that the page has isn’t sent again, and a new one is", async () => {
  await shared();
  const photo = (letter: string) => "data:image/jpeg;base64," + letter.repeat(8);
  await rpc(owner, "save_photo", photo("A"));
  const first = await rpc(editor, "photos", {});
  expect(Object.values(first.photos)).toEqual([photo("A")]);
  const again = await rpc(editor, "photos", first.versions);
  expect(again).toEqual({ ...first, photos: {} });
  await rpc(owner, "save_photo", photo("B"));
  expect(Object.values((await rpc(editor, "photos", first.versions)).photos)).toEqual([photo("B")]);
  expect(await rpc(stranger, "photos", {})).toMatchObject({ photos: {}, versions: {} });
});

test("the server saves only what changed, and asks for the whole edit when others changed the same", async () => {
  const { trip, revision } = await shared();
  const next = { ...trip, title: "Kyoto again" };
  expect((await send(stranger, trip, next, revision)).status).toBe(403);
  expect((await send(owner, trip, next, revision, { schemaVersion: TRIP_FORMAT - 1 })).body.error).toMatch(
    /Reload the page/,
  );
  const wrong = { ...trip, visits: trip.visits.map((visit) => ({ ...visit, parentId: "nobody" })) };
  expect((await send(owner, trip, wrong, revision)).status).toBe(400);
  expect((await row(owner, trip.id)).revision).toBe(revision);

  const saved = await send(owner, trip, next, revision);
  expect(saved.status).toBe(200);
  expect(withNews(trip, saved.body)).toEqual(next);
  expect((await send(editor, trip, { ...trip, title: "Osaka" }, revision)).status).toBe(412);
  expect((await send(editor, trip, { ...trip, destination: "Japan" }, revision)).status).toBe(200);
  expect((await row(owner, trip.id)).trip).toEqual({ ...next, destination: "Japan" });
});

const note = (trip: Trip, i: number, notes: string): Trip => ({
  ...trip,
  activities: trip.activities.map((a, n) => (n === i ? { ...a, notes, revision: a.revision + 1 } : a)),
});
const change = (n: number, base: Trip, next: Trip, revision: number, exact = false) =>
  rpc(n, "save_change", base.id, revision, changeOf({ base, next }), exact) as Promise<
    Partial<z.infer<typeof tripNews>> & { saved: boolean }
  >;

test("a friend gets only what changed since their version, also what was removed", async () => {
  const { trip, revision } = await shared();
  const one = note(trip, 0, "First");
  expect((await change(owner, trip, one, revision)).saved).toBe(true);
  const idea = one.dayIdeas[0]!;
  const two = { ...one, dayIdeas: one.dayIdeas.filter((row) => row !== idea) };
  await change(owner, one, two, revision + 1);

  const answer = async (known: number) =>
    (await rpc(editor, "load_trips", { [trip.id]: known })).at(-1) as unknown as z.infer<typeof tripNews>;
  const news = await answer(revision);
  expect(news.changed.sort()).toEqual([trip.activities[0]!.id, idea.id].sort());
  expect(news.news.activities).toHaveLength(1);
  expect(news.news.visits).toEqual([]);
  expect(withNews(trip, news)).toEqual((await row(owner, trip.id)).trip);
  expect((await answer(revision + 1)).changed).toEqual([idea.id]);

  const { trip: latest, revision: at } = await row(owner, trip.id);
  await rpc(owner, "save_trip", { ...latest, title: "Whole" }, at);
  const whole = await answer(at);
  expect(whole.changed).toEqual([]);
  expect(whole.news.title).toBe("Whole");
});

test("joining, linking and deleting a traveler bring friends only the travelers and their groups", async () => {
  const base = copyTrip(sampleTrip);
  const people = ["Sam", "Amy"].map((name) => ({ ...newRow(base, name), name }));
  const separatePlans = planSeparately(addTravelers(base, people), {
    time: makeRange(base.startDate, "10:00", "14:00", base.timeZone),
    joining: ["Amy"],
    forId: "Amy",
    guests: [],
    choices: {},
    action: "fresh",
    keepBookings: true,
  });
  await rpc(leaver, "save_trip", separatePlans, null);
  let before = await row(leaver, base.id);
  const since = async (n: number) =>
    ((await rpc(n, "load_trips", { [base.id]: before.revision })) as unknown as News[]).find(
      (answer) => answer.news?.id === base.id,
    )!;
  async function news(ids: string[]) {
    const answer = await since(leaver);
    const after = await row(leaver, base.id);
    expect(answer.changed.toSorted()).toEqual(ids.toSorted());
    expect(withNews(before.trip, answer)).toEqual(after.trip);
    expect(answer).toMatchObject({ revision: after.revision, access: after.access, members: after.members });
    before = after;
  }
  const change = (n: number, action: string, id: string, ...more: unknown[]) =>
    rpc(n, "change_traveler", base.id, before.revision, action, id, null, ...more);
  const group = separatePlans.separatePlans[0]!.id;

  await invite(leaver, base.id, editor);
  await change(editor, "claim", "Sam");
  await news([]);
  await rpc(leaver, "assign_traveler", base.id, before.revision, "Amy", uid(editor));
  await news([]);
  await change(leaver, "unlink", "Amy");
  await news([]);
  await change(leaver, "delete", "Sam", deleteTraveler(before.trip, "Sam", true, []), true);
  await news([
    "Sam",
    ...changedRecords(before.trip.separatePlans, deleteTraveler(before.trip, "Sam", true, []).separatePlans),
  ]);
  await change(editor, "claim", "Amy");
  await news([]);
  await invite(leaver, base.id, stranger);
  await news([(await row(leaver, base.id)).trip.travelers.at(-1)!.id, group]);
  await rpc(leaver, "delete_account", { [base.id]: uid(editor) });
  expect(await since(editor)).toMatchObject({ role: "owner", changed: [] });
});

test("changes to different things are both saved, and dependent ones are not", async () => {
  const { trip, revision } = await shared();
  const visits = trip.visits.filter((v) => !v.parentId && !v.holds && !v.pathId);
  const [first, second] = visits as [TimedVisit, TimedVisit];
  const timed = (visit: TimedVisit, time: TimedVisit["time"], notes = "Moved") => ({
    ...trip,
    visits: trip.visits.map((v) => (v.id === visit.id ? { ...v, time, notes, revision: v.revision + 1 } : v)),
  });
  expect((await change(owner, trip, timed(first, first.time), revision)).saved).toBe(true);
  const late = async (next: Trip, exact = false) => (await change(editor, trip, next, revision, exact)).saved;
  expect(await late(timed(first, first.time, "Mine"))).toBe(false);
  expect(await late(timed(second, first.time))).toBe(false);
  const roster = addTravelers(trip, [{ ...newRow(trip), name: "Robin" }]);
  expect(await late(roster)).toBe(false);
  expect(await late({ ...trip, startDate: "2027-04-04" })).toBe(false);
  expect(await late(note(trip, 0, "Reviewed"), true)).toBe(false);
  const gone = { ...trip, activities: trip.activities.filter((a) => a.id !== trip.activities[0]!.id) };
  expect(await late(gone)).toBe(false);
  expect(await late(timed(second, second.time))).toBe(true);
  expect(await late(note(trip, 0, "Fine"))).toBe(true);
  const saved = (await row(owner, trip.id)).trip;
  expect(saved.visits.filter((v) => v.notes === "Moved")).toHaveLength(2);
});

test("a change of every kind saves the same trip as the whole trip does", async () => {
  const full = copyTrip(everyDetail("Sam"));
  const empty = {
    ...full,
    activities: [],
    modes: [],
    dayIdeas: [],
    visits: [],
    stays: [],
    transport: [],
    nightOverrides: [],
    separatePlans: [],
  } as Trip;
  await rpc(owner, "save_trip", empty, null);
  const start = await row(owner, full.id);
  const next = { ...full, travelers: start.trip.travelers };
  for (const separatePlans of next.separatePlans)
    for (const traveler of next.travelers)
      if (!separatePlans.paths.some((path) => path.travelerIds.includes(traveler.id)))
        separatePlans.paths[0]!.travelerIds.push(traveler.id);
  const added = await change(owner, start.trip, next, start.revision);
  expect(added.saved).toBe(true);
  const saved = await row(owner, full.id);
  expect(decodeTrip(withNews(start.trip, added as z.infer<typeof tripNews>))).toEqual(saved.trip);
  await rpc(owner, "save_trip", next, saved.revision);
  expect((await row(owner, full.id)).trip).toEqual(saved.trip);
  const removed = await change(
    owner,
    saved.trip,
    { ...empty, travelers: next.travelers },
    saved.revision + 1,
  );
  expect(removed.saved).toBe(true);
  expect((await row(owner, full.id)).trip).toEqual({ ...empty, travelers: next.travelers });
});

test("a change is refused without access, with unknown lists, and when the trip gets too large", async () => {
  const { trip, revision } = await shared();
  for (const n of [0, stranger])
    await expect(change(n, trip, note(trip, 0, "No"), revision)).rejects.toThrow();
  const raw = (body: object) => rpc(owner, "save_change", trip.id, revision, body, false);
  await expect(raw({ records: { secrets: { saved: [{ id: "a" }], removed: [] } } })).rejects.toThrow(
    "Invalid",
  );
  await expect(raw({ details: { ownerId: "me" } })).rejects.toThrow("Invalid");
  const traveler = trip.travelers[0]!;
  await expect(raw({ records: { travelers: { saved: [], removed: [traveler.id] } } })).rejects.toThrow(
    "Manage travelers",
  );
  const elsewhere = { ...trip.activities[0]!, tripId: "other" };
  await expect(raw({ records: { activities: { saved: [elsewhere], removed: [] } } })).rejects.toThrow(
    "identity",
  );
  let current = trip;
  for (const i of [0, 1]) {
    const next = note(current, i, "long ".repeat(180_000));
    expect((await change(owner, current, next, revision + i)).saved).toBe(true);
    current = next;
  }
  await expect(
    change(owner, current, note(current, 2, "long ".repeat(60_000)), revision + 2),
  ).rejects.toThrow("too large");
  expect((await row(owner, trip.id)).revision).toBe(revision + 2);
});

test("an account can own 100 trips, and one that already arrived can still be sent again", async () => {
  const trips = Array.from({ length: 100 }, (_, i) => lisbon("Trip " + i, 1));
  for (const trip of trips) await rpc(collector, "save_trip", trip, null);
  await expect(rpc(collector, "save_trip", lisbon("One more"), null)).rejects.toThrow(
    "already have 100 trips",
  );
  await expect(rpc(collector, "save_trip", trips[0], null)).rejects.toThrow("Trip changed");
  await rpc(collector, "delete_trip", trips[0]!.id);
  await rpc(collector, "save_trip", lisbon("One more"), null);
});

test("many people changing different things of one trip at once are all saved", async () => {
  const { trip, revision } = await shared();
  const edits = trip.activities.slice(0, 8).map((activity, i) => ({
    ...trip,
    activities: trip.activities.map((a) => (a === activity ? { ...a, notes: "Note " + i } : a)),
  }));
  const whole = (next: Trip, i: number) =>
    POST(
      new Request("http://itinit.test/api/trips", {
        method: "POST",
        headers: { Authorization: "Bearer " + session(i % 2 ? owner : editor).access_token },
        body: JSON.stringify({ trip: next, base: trip, revision }),
      }),
    );
  const answers = await Promise.all(edits.map(whole));
  expect(answers.map((answer) => answer.status)).toEqual(edits.map(() => 200));
  const saved = (await row(owner, trip.id)).trip.activities.map((a) => a.notes);
  expect(edits.every((_, i) => saved.includes("Note " + i))).toBe(true);
});

test("only the trips to open come whole, and a question can be about one trip", async () => {
  const [first, second] = [copyTrip(sampleTrip), { ...copyTrip(sampleTrip), title: "Porto" }];
  const reader = 36;
  await rpc(reader, "save_trip", first, null);
  await rpc(reader, "save_trip", second, null);
  const unopened = (await rpc(reader, "load_trips", {}, [first.id])) as unknown[];
  expect(unopened[0]).toEqual(await row(reader, first.id));
  const { id, title, destination, startDate, endDate } = second;
  expect(unopened[1]).toMatchObject({ unopened: true, role: "owner", revision: 1 });
  expect((unopened[1] as { trip: unknown }).trip).toEqual({ id, title, destination, startDate, endDate });
  const one = await rpc(reader, "load_trips", { [first.id]: 1 }, [], [second.id]);
  expect(one).toHaveLength(1);
  expect(one[0]!.trip.title).toBe("Porto");
  expect(await rpc(stranger, "load_trips", {}, [first.id], [first.id])).toEqual([]);
  const old = await rpc(reader, "load_trips");
  expect(old.map((c) => c.trip.activities.length)).toEqual([first, second].map((t) => t.activities.length));
});

test("a heart answers with that activity only, and the signal names it", async () => {
  const db = await database();
  const trip = copyTrip(sampleTrip);
  const [a, b] = trip.activities.map((activity) => activity.id);
  await db.rpc(1, "save_trip", trip, null);
  await db.rpc(1, "set_activity_interest", trip.id, a, true);
  await db.signals();
  expect(await db.rpc(1, "set_activity_interest", trip.id, b, true, true)).toMatchObject([{ activityId: b }]);
  expect(await db.signals()).toMatchObject([{ event: "interest", payload: { trip: trip.id, activity: b } }]);
  expect(await db.rpc(1, "activity_interests", trip.id, [a])).toMatchObject([{ activityId: a }]);
  expect(await db.rpc(1, "activity_interests", trip.id)).toHaveLength(2);
  expect(await db.rpc(1, "set_activity_interest", trip.id, b, false)).toMatchObject([{ activityId: a }]);
  await db.close();
});
