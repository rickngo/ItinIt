import { afterAll, beforeAll, expect, test } from "vitest";
import { POST } from "../../app/api/trips/route";
import { TRIP_FORMAT, type Trip } from "../../lib/model";
import { changeOf } from "../../lib/planning";
import { sampleTrip } from "../../lib/sampleTrip";
import { database, invite, row, rpc, session } from "../cloudFixture";
import { copyTrip, lisbon } from "../trips";

const [owner, editor, stranger, collector] = [31, 32, 33, 34];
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

test("a trip in the version that the page has comes back without its plans, and a newer one whole", async () => {
  const { trip, revision } = await shared();
  const ask = async (known: object) =>
    (await rpc(editor, "load_trips", known)).find(
      (found) => (found.trip?.id ?? (found as unknown as { id: string }).id) === trip.id,
    )!;
  const same = await ask({ [trip.id]: revision });
  const { trip: whole, ...member } = await ask({});
  expect(whole).toEqual(trip);
  expect(same).toEqual({ ...member, id: trip.id });
  expect((await ask({ [trip.id]: revision - 1 })).trip).toEqual(trip);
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

test("the server saves only what changed, and asks for the whole edit when the trip is newer", async () => {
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
  expect(saved.body.trip).toEqual(next);
  expect((await send(editor, trip, { ...trip, destination: "Japan" }, revision)).status).toBe(412);
  expect((await row(owner, trip.id)).trip).toEqual(next);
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
