import { afterAll, beforeAll, expect, test } from "vitest";
import { POST } from "../../app/api/trips/route";
import type { z } from "zod";
import { type changedTrip } from "../../lib/cloud/trips";
import {
  decodeTrip,
  makeRange,
  newRow,
  type TimedVisit,
  type Trip,
  TRIP_FORMAT,
  type TravelerId,
  asId,
  newId,
} from "../../lib/model";
import {
  addTravelers,
  changedRecords,
  changeOf,
  deleteTraveler,
  planSeparately,
  withChange,
} from "../../lib/planning";
import { sampleTrip } from "../../lib/sampleTrip";
import { database, invite, row, rpc, session, uid } from "../cloudFixture";
import { everyDetail } from "../everyDetail";
import { copyTrip, lisbon } from "../trips";
import { idFor, traveler } from "../ids";
import { createTrip, saveTrip, assignTraveler, changeTraveler, type Action } from "../saving";

const [owner, editor, stranger, collector, leaver] = [31, 32, 33, 34, 35];
type News = z.infer<typeof changedTrip>;
let db: Awaited<ReturnType<typeof database>>;
beforeAll(async () => {
  db = await database();
});
afterAll(() => db.close());

async function shared() {
  const trip = copyTrip(sampleTrip);
  await createTrip(owner, trip);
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

test("the server saves only what changed, and answers with the news when others changed the same", async () => {
  const { trip, revision } = await shared();
  const next = { ...trip, title: "Kyoto again" };
  expect((await send(stranger, trip, next, revision)).status).toBe(403);
  expect((await send(owner, trip, next, revision, { schemaVersion: TRIP_FORMAT - 1 })).body.error).toMatch(
    /Reload the page/,
  );
  const wrong = { ...trip, visits: trip.visits.map((visit) => ({ ...visit, parentId: idFor("nobody") })) };
  expect((await send(owner, trip, wrong, revision)).status).toBe(400);
  expect((await row(owner, trip.id)).revision).toBe(revision);

  const saved = await send(owner, trip, next, revision);
  expect(saved.status).toBe(200);
  expect(withChange(trip, saved.body.change)).toEqual(next);
  expect((await send(editor, trip, { ...trip, title: "Osaka" }, revision)).body).toMatchObject({
    saved: false,
    change: { details: { title: "Kyoto again" } },
  });
  expect((await send(editor, trip, { ...trip, destination: "Japan" }, revision)).status).toBe(200);
  expect((await row(owner, trip.id)).trip).toEqual({ ...next, destination: "Japan" });
});

const note = (trip: Trip, i: number, notes: string): Trip => ({
  ...trip,
  activities: trip.activities.map((a, n) => (n === i ? { ...a, notes, revision: a.revision + 1 } : a)),
});
const change = (n: number, base: Trip, next: Trip, revision: number, exact = false) =>
  rpc(n, "save_change", base.id, revision, changeOf({ base, next }), exact);
const idsIn = ({ change }: News) =>
  Object.values(change.records).flatMap(({ saved, removed }) => [...saved.map((row) => row.id), ...removed]);

test("a friend gets only what changed since their version, also what was removed", async () => {
  const { trip, revision } = await shared();
  const one = note(trip, 0, "First");
  expect((await change(owner, trip, one, revision)).saved).toBe(true);
  const idea = one.dayIdeas[0]!;
  const two = { ...one, dayIdeas: one.dayIdeas.filter((row) => row !== idea) };
  await change(owner, one, two, revision + 1);

  const answer = async (known: number) =>
    (await rpc(editor, "load_trips", { [trip.id]: known })).at(-1) as unknown as News;
  const news = await answer(revision);
  expect(news.change.records).toEqual({
    activities: { saved: [expect.objectContaining({ id: trip.activities[0]!.id })], removed: [] },
    dayIdeas: { saved: [], removed: [idea.id] },
  });
  expect(withChange(trip, news.change)).toEqual((await row(owner, trip.id)).trip);
  expect(idsIn(await answer(revision + 1))).toEqual([idea.id]);

  const { trip: latest, revision: at } = await row(owner, trip.id);
  await saveTrip(owner, { ...latest, title: "Whole" }, at);
  const whole = await answer(at);
  expect(whole.change).toEqual({ details: expect.objectContaining({ title: "Whole" }), records: {} });
});

test("joining, linking and deleting a traveler bring friends only the travelers and their groups", async () => {
  const base = copyTrip(sampleTrip);
  const people = ["Sam", "Amy"].map((name) => traveler(base, name));
  const separatePlans = planSeparately(addTravelers(base, people), {
    time: makeRange(base.startDate, "10:00", "14:00", base.timeZone),
    joining: [idFor("Amy")],
    forId: idFor("Amy"),
    guests: [],
    choices: {},
    action: "fresh",
    keepBookings: true,
  });
  await createTrip(leaver, separatePlans);
  let before = await row(leaver, base.id);
  const since = async (n: number) =>
    ((await rpc(n, "load_trips", { [base.id]: before.revision })) as unknown as News[]).find(
      (answer) => answer.id === base.id,
    )!;
  async function news(ids: string[]) {
    const answer = await since(leaver);
    const after = await row(leaver, base.id);
    expect(idsIn(answer).toSorted()).toEqual(ids.toSorted());
    expect(withChange(before.trip, answer.change)).toEqual(after.trip);
    expect(answer).toMatchObject({ revision: after.revision, access: after.access, members: after.members });
    before = after;
  }
  const change = (n: number, action: Action, id: TravelerId, more = {}) =>
    changeTraveler(n, base.id, before.revision, action, id, more);
  const group = separatePlans.separatePlans[0]!.id;

  await invite(leaver, base.id, editor);
  await change(editor, "claim", idFor("Sam"));
  await news([]);
  await assignTraveler(leaver, base.id, before.revision, idFor("Amy"), uid(editor));
  await news([]);
  await change(leaver, "unlink", idFor("Amy"));
  await news([]);
  const without = deleteTraveler(before.trip, idFor("Sam"), true, []);
  await change(leaver, "delete", idFor("Sam"), { next: without, confirm: true });
  await news([idFor("Sam"), ...changedRecords(before.trip.separatePlans, without.separatePlans)]);
  await change(editor, "claim", idFor("Amy"));
  await news([]);
  await invite(leaver, base.id, stranger);
  await news([(await row(leaver, base.id)).trip.travelers.at(-1)!.id, group]);
  await rpc(leaver, "delete_account", { [base.id]: uid(editor) });
  expect(await since(editor)).toMatchObject({ role: "owner", change: { records: {} } });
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
  const full = copyTrip(everyDetail());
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
  await createTrip(owner, empty);
  const start = await row(owner, full.id);
  const next = { ...full, travelers: start.trip.travelers };
  for (const separatePlans of next.separatePlans)
    for (const traveler of next.travelers)
      if (!separatePlans.paths.some((path) => path.travelerIds.includes(traveler.id)))
        separatePlans.paths[0]!.travelerIds.push(traveler.id);
  const added = await change(owner, start.trip, next, start.revision);
  expect(added.saved).toBe(true);
  const saved = await row(owner, full.id);
  expect(decodeTrip(withChange(start.trip, added.change))).toEqual(saved.trip);
  const whole = copyTrip(next);
  expect((await createTrip(owner, whole)).trip).toEqual(copyTrip(saved.trip, asId(whole.id)));
  const removed = await change(owner, saved.trip, { ...empty, travelers: next.travelers }, saved.revision);
  expect(removed.saved).toBe(true);
  expect((await row(owner, full.id)).trip).toEqual({ ...empty, travelers: next.travelers });
});

test("a change is refused without access, with unknown lists, and when the trip gets too large", async () => {
  const { trip, revision } = await shared();
  for (const n of [0, stranger])
    await expect(change(n, trip, note(trip, 0, "No"), revision)).rejects.toThrow();
  const raw = (body: object) => rpc(owner, "save_change", trip.id, revision, body, false);
  await expect(
    raw({ records: { secrets: { saved: [{ id: newId(), tripId: trip.id }], removed: [] } } }),
  ).rejects.toThrow("Invalid");
  await expect(raw({ details: { ownerId: "me" } })).rejects.toThrow("Invalid");
  const traveler = trip.travelers[0]!;
  await expect(raw({ records: { travelers: { saved: [], removed: [traveler.id] } } })).rejects.toThrow(
    "Manage travelers",
  );
  const elsewhere = { ...trip.activities[0]!, tripId: idFor("other") };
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
  for (const trip of trips) await createTrip(collector, trip);
  await expect(createTrip(collector, lisbon("One more"))).rejects.toThrow("already have 100 trips");
  await createTrip(collector, trips[0]);
  await expect(createTrip(stranger, trips[0])).rejects.toThrow("Trip changed");
  await rpc(collector, "delete_trip", trips[0]!.id);
  await createTrip(collector, lisbon("One more"));
});

test("only the trips to open come whole, and a question can be about one trip", async () => {
  const [first, second] = [copyTrip(sampleTrip), { ...copyTrip(sampleTrip), title: "Porto" }];
  const reader = 36;
  await createTrip(reader, first);
  await createTrip(reader, second);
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
  await createTrip(1, trip, db.rpc);
  await db.rpc(1, "set_activity_interest", trip.id, a, true);
  await db.signals();
  expect(await db.rpc(1, "set_activity_interest", trip.id, b, true)).toMatchObject([{ activityId: b }]);
  expect(await db.signals()).toMatchObject([{ event: "interest", payload: { trip: trip.id, activity: b } }]);
  expect(await db.rpc(1, "activity_interests", trip.id, [a])).toMatchObject([{ activityId: a }]);
  expect(await db.rpc(1, "activity_interests", trip.id)).toHaveLength(2);
  expect(await db.rpc(1, "set_activity_interest", trip.id, b, false)).toEqual([]);
  await db.close();
});
