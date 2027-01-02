import { afterAll, beforeAll, expect, test } from "vitest";
import { PATCH, POST } from "../../app/api/trips/route";
import { decodeSharedTrip, newRow, type Trip, TRIP_FORMAT } from "../../lib/model";
import { addTravelers, applyItem, foreseeEdit, mergeEdit, moveItem, changeOf } from "../../lib/planning";
import { sampleTrip } from "../../lib/sampleTrip";
import { damage, database, email, invite, row, rpc, session, uid } from "../cloudFixture";
import { editableItems, copyTrip, plan } from "../trips";
import { idFor, traveler } from "../ids";
import { createTrip, saveTrip } from "../saving";

const [owner, editor, stranger] = [21, 22, 23];
let db: Awaited<ReturnType<typeof database>>;
beforeAll(async () => {
  db = await database();
});
afterAll(() => db.close());

async function shared(trip = copyTrip(sampleTrip)) {
  await createTrip(owner, trip);
  await invite(owner, trip.id, editor);
  await row(editor, trip.id);
  return trip;
}

async function send(n: number, body: object) {
  const response = await POST(
    new Request("http://itinit.test/api/trips", {
      method: "POST",
      headers: n ? { Authorization: "Bearer " + session(n).access_token } : {},
      body: JSON.stringify(body),
    }),
  );
  return { status: response.status, body: await response.json() };
}
const save = (n: number, base: Trip, next: Trip, revision: number) =>
  send(n, {
    id: base.id,
    schemaVersion: TRIP_FORMAT,
    revision,
    change: changeOf({ base, next: mergeEdit(base, next, base) }),
  });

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
    () => ["save_change", id, revision, { details: { title: "Taken" }, records: {} }, true],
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
  expect(saved.body.change.details.title).toBe("Renamed");
  expect(await row(owner, two.id)).toEqual(before);
});

test("a view link shows the plan and nothing private", async () => {
  const trip = copyTrip(sampleTrip);
  const secret = "SECRET";
  const [coffee, pottery] = [trip.visits[0], trip.visits.find((v) => v.bookings.length)!];
  coffee.notes = secret;
  pottery.bookings[0].reference = secret;
  trip.activities.forEach((a) => (a.notes = secret));
  trip.travelers = [{ ...newRow(trip, idFor("guest")), name: secret }];
  const [stay] = trip.stays;
  const [chosen] = stay.options;
  const other = {
    ...trip.activities.find((a) => a.id === chosen.activityId)!,
    ...newRow(trip),
    name: secret,
  };
  trip.activities.push(other);
  stay.notes = secret;
  stay.bookings = [];
  stay.primaryActivityId = null;
  const quote = {
    currency: "EUR",
    basis: "total",
    amount: 4242,
    fees: "included",
    dates: { checkIn: stay.checkIn, checkOut: stay.checkOut },
  } as const;
  stay.options = [{ ...chosen, quote }, { activityId: other.id }];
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
  const item = (title: string) => editableItems(trip).find((i) => i.title === title)!;
  const mine = applyItem(trip, { ...item("Morning coffee"), notes: "By the window" });
  const theirs = moveItem(trip, item("Tea and wagashi").id, { date: "2027-04-08", time: "15:00" });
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
  expect(clash).toMatchObject({ status: 200, body: { saved: false, since: revision } });
  await expect(saveTrip(editor, { ...trip, title: "Old" }, revision)).rejects.toThrow();
  expect((await row(owner, id)).revision).toBe(revision + 2);
});

test("the server refuses a save without an account, access or a valid trip", async () => {
  const { id } = await shared();
  const { trip, revision } = await row(owner, id);
  const renamed = { ...trip, title: "Renamed" };
  expect((await save(0, trip, renamed, revision)).status).toBe(401);
  expect((await save(stranger, trip, renamed, revision)).status).toBe(403);
  expect((await send(owner, { revision, next: renamed })).status).toBe(400);
  const twice = {
    details: {},
    records: { visits: { saved: [trip.visits[0], trip.visits[0]], removed: [] } },
  };
  const broken = { id, schemaVersion: TRIP_FORMAT, revision, change: twice };
  expect((await send(owner, broken)).status).toBe(400);
  expect((await row(owner, id)).trip).toEqual(trip);
});

test("the server refuses a traveler change without access, a confirmed booking or the latest trip", async () => {
  const people = ["Sam", "Amy"];
  const plain = copyTrip(sampleTrip);
  const { id } = await shared(
    addTravelers(
      plain,
      people.map((name) => traveler(plain, name)),
    ),
  );
  const { revision } = await row(owner, id);
  const change = async (n: number, change: object, at = revision, more = {}) => {
    const response = await PATCH(
      new Request("http://itinit.test/api/trips", {
        method: "PATCH",
        headers: n ? { Authorization: "Bearer " + session(n).access_token } : {},
        body: JSON.stringify({ id, schemaVersion: TRIP_FORMAT, revision: at, change, ...more }),
      }),
    );
    return response.status;
  };
  const remove = { action: "delete", id: idFor("Sam"), confirmBookings: false };
  expect(await change(0, remove)).toBe(401);
  expect(await change(stranger, remove)).toBe(403);
  expect(await change(editor, { ...remove, confirmBookings: "true" })).toBe(400);
  expect(await change(editor, remove)).toBe(400);
  expect(await change(editor, { action: "assign", id: idFor("Sam"), account: uid(owner) })).toBe(403);
  expect(await change(editor, { action: "claim", id: idFor("Sam") })).toBe(200);
  expect(await change(owner, { ...remove, confirmBookings: true })).toBe(409);
  const latest = await row(owner, id);
  expect(await change(owner, { ...remove, confirmBookings: true }, latest.revision)).toBe(400);
  expect((await row(owner, id)).trip.travelers).toHaveLength(latest.trip.travelers.length);
  const old = { schemaVersion: TRIP_FORMAT - 1 };
  expect(await change(editor, { action: "dismiss" }, latest.revision, old)).toBe(400);
});

test("links between people and travelers can change on a damaged trip", async () => {
  const { id } = await shared();
  await damage(id);
  const { revision } = (await rpc(owner, "load_trip", id))!;
  const response = await PATCH(
    new Request("http://itinit.test/api/trips", {
      method: "PATCH",
      headers: { Authorization: "Bearer " + session(editor).access_token },
      body: JSON.stringify({ id, schemaVersion: TRIP_FORMAT, revision, change: { action: "dismiss" } }),
    }),
  );
  expect(response.status).toBe(200);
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
    await expect(saveTrip(owner, wrong, revision)).rejects.toThrow();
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

test("a view link leaves out stay prices and cancellation policies", async () => {
  const trip = copyTrip(sampleTrip);
  const place = trip.activities.find((a) => a.kind === "stay")!;
  place.nightlyPrice = { amount: 240, currency: "JPY", fees: "extra" };
  place.cancellationPolicy = "Free until 48h before";
  const { id } = await shared(trip);
  const seen = await rpc(0, "read_link", await rpc(owner, "change_view_link", id, "create"));
  const text = JSON.stringify(seen);
  expect(text).not.toContain("nightlyPrice");
  expect(text).not.toContain("cancellationPolicy");
  expect(text).not.toContain("Free until 48h before");
  expect(text).not.toContain("240");
});

test("an app from before a new trip format has to reload, and a huge trip is refused", async () => {
  const { id } = await shared();
  const { trip, revision } = await row(owner, id);
  const refused = (error: RegExp) => ({ status: 400, body: { error: expect.stringMatching(error) } });
  const older = { ...trip, schemaVersion: 2 };
  expect(await send(owner, { trip: older })).toEqual(refused(/Reload the page/));
  await expect(createTrip(owner, older as unknown as Trip)).rejects.toThrow(/Reload the page/);
  const [first, ...others] = trip.visits;
  const huge = { ...trip, visits: [{ ...first!, notes: "long ".repeat(500_000) }, ...others] };
  expect(await save(owner, trip, huge, revision)).toEqual(refused(/too large/));
  expect(await send(owner, { trip: copyTrip(huge) })).toEqual(refused(/too large/));
  await expect(saveTrip(owner, huge, revision)).rejects.toThrow(/too large/);
  expect((await row(owner, id)).revision).toBe(revision);
});
