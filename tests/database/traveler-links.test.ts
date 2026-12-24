import { expect, test } from "vitest";
import { copyTrip } from "../trips";
import { database, email, rpc, row, uid } from "../cloudFixture";
import { sampleTrip } from "../../lib/sampleTrip";
import { addTravelers, deleteTraveler, planSeparately } from "../../lib/planning";
import { itineraryNames, makeRange, newRow, type Trip } from "../../lib/model";

const owner = "member-" + uid(1);
function fixture(names = ["Johnny", "John", "Amy"]) {
  const trip = copyTrip(sampleTrip);
  return addTravelers(trip, [
    { ...newRow(trip, owner), name: "Kai" },
    ...names.map((name) => ({ ...newRow(trip, name), name })),
  ]);
}
async function setup(t: Trip, ...editors: number[]) {
  await rpc(1, "save_trip", t, null);
  for (const n of editors) await rpc(1, "invite_editor", t.id, email(n));
  return t;
}
test("upgrades only valid legacy membership without touching traveler assignments", async () => {
  const old = await database();
  try {
    const trip = fixture([]);
    const members = [2, 3].map((n) => ({ ...newRow(trip, "member-" + uid(n)), name: "Guest " + n }));
    trip.travelers.push(...members);
    trip.stays[0].travelerIds = members.map((t) => t.id);
    await old.rpc(1, "save_trip", trip, null);
    await old.rpc(1, "invite_editor", trip.id, email(2));
    const before = (await old.rpc(2, "load_trips"))[0];
    await old.upgrade();
    const after = (await old.rpc(2, "load_trips"))[0];
    expect(after.trip).toEqual(before.trip);
    expect(after.access).toEqual({
      linkedIds: [owner, members[0].id],
      selfId: members[0].id,
      prompt: false,
    });
    expect((await old.rpc(1, "load_trips"))[0].access.selfId).toBe(owner);
  } finally {
    await old.close();
  }
});

test("first claim wins and failed switches, unlinking, revocation and reclaiming are trip scoped", async () => {
  const trip = await setup(fixture(), 2, 3);
  const other = await setup(fixture(), 2);
  const change = (n: number, rev: number, action: string, id: string, from?: string) =>
    rpc(n, "change_traveler", trip.id, rev, action, id, from ?? null);
  await row(2, trip.id);
  await row(3, trip.id);
  const results = await Promise.allSettled([change(2, 1, "claim", "John"), change(3, 1, "claim", "John")]);
  expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  const winner = results[0].status === "fulfilled" ? 2 : 3,
    loser = 5 - winner;
  await change(loser, 2, "claim", "Johnny");
  await expect(change(winner, 3, "switch", "Johnny", "John")).rejects.toThrow(/changed/);
  await expect(change(winner, 3, "claim", "Amy")).rejects.toThrow(/changed/);
  await expect(change(winner, 3, "unlink", "Johnny")).rejects.toThrow(/owner/);
  await expect(change(loser, 3, "unlink", owner)).rejects.toThrow(/owner/);
  await expect(change(4, 3, "claim", "Amy")).rejects.toThrow(/access/);
  await expect(change(0, 3, "claim", "Amy")).rejects.toThrow(/permission denied/);
  expect((await row(winner, trip.id)).access.selfId).toBe("John");
  expect((await row(loser, trip.id)).access.selfId).toBe("Johnny");
  await change(1, 3, "unlink", "Johnny");
  const switched = await change(winner, 4, "switch", "Johnny", "John");
  expect(switched.access).toMatchObject({ selfId: "Johnny", prompt: false });
  expect(switched.role).toBe("editor");
  await change(winner, 5, "unlink", "Johnny");
  await change(loser, 6, "claim", "Johnny");
  await rpc(2, "change_traveler", other.id, 1, "claim", "John");
  await rpc(1, "remove_editor", trip.id, email(loser));
  expect(await row(loser, trip.id)).toBeUndefined();
  await expect(change(loser, 8, "claim", "Amy")).rejects.toThrow(/access/);
  expect((await row(1, trip.id)).access.linkedIds).toEqual([owner]);
  expect((await change(winner, 8, "claim", "Johnny")).trip).toEqual(switched.trip);
  expect((await row(2, other.id)).access.selfId).toBe("John");
});

test("ordinary saves cannot rewrite links, remove travelers or restore a retired ID", async () => {
  const t = await setup(fixture(), 2);
  const { trip } = await row(2, t.id);
  const next = deleteTraveler(trip, "John", true, [owner]);
  await expect(rpc(2, "save_trip", next, 1)).rejects.toThrow(/Manage travelers/);
  await expect(rpc(1, "change_traveler", t.id, 1, "delete", owner, null, next, true)).rejects.toThrow(
    /Unlink/,
  );
  await expect(rpc(2, "change_traveler", t.id, 1, "delete", "John", null, next, false)).rejects.toThrow(
    /bookings/,
  );
  await rpc(2, "change_traveler", t.id, 1, "delete", "John", null, next, true);
  await expect(rpc(1, "save_trip", trip, 2)).rejects.toThrow(/Manage travelers/);
  const saved = await rpc(2, "save_trip", { ...next, access: { selfId: "Amy" } }, 2);
  expect(saved.access.selfId).toBeNull();
  expect(saved.access.linkedIds).toEqual([owner]);
});

test("creator, retries and concurrent identical names stay distinct with a split and confirmed stays", async () => {
  const empty = copyTrip(sampleTrip);
  const created = await rpc(1, "save_trip", empty, null);
  expect(created.trip.travelers).toMatchObject([{ id: created.access.selfId, name: "Kai" }]);
  const t = await setup(
    planSeparately(fixture(["Amy"]), {
      time: makeRange(empty.startDate, "10:00", "14:00", empty.timeZone),
      joining: ["Amy"],
      forId: "Amy",
      guests: [],
      choices: {},
      action: "fresh",
      keepBookings: true,
    }),
    2,
    3,
    4,
    5,
  );
  await row(2, t.id);
  const before = await rpc(2, "change_traveler", t.id, 1, "claim", "Amy");
  await Promise.all([row(3, t.id), row(3, t.id), row(4, t.id), row(5, t.id)]);
  const current = await row(3, t.id);
  expect(current.trip.travelers.map((r: { name: string }) => r.name)).toEqual([
    "Kai",
    "Amy",
    "Alex",
    "Alex M.",
    "Alex M. 2",
  ]);
  expect(current.revision).toBe(5);
  expect([...itineraryNames(current.trip, current.labels).values()]).toEqual([
    "Kai",
    "John",
    "Alex M.",
    "Alex M. 2",
    "Alex M. 3",
  ]);
  expect(current.access.selfId).toBe(current.trip.travelers[2].id);
  expect(current.access.prompt).toBe(false);
  expect(current.members).toBeUndefined();
  expect(current.trip.splits[0].paths[0].travelerIds).toEqual([
    owner,
    ...current.trip.travelers.slice(2).map((r: { id: string }) => r.id),
  ]);
  expect(current.trip.stays).toEqual(before.trip.stays);
  expect(current.trip.visits).toEqual(before.trip.visits);
  expect((await row(1, t.id)).members).toHaveLength(5);
  const token = await rpc(1, "enable_link", t.id);
  expect(JSON.stringify(await rpc(0, "read_link", token))).not.toMatch(
    /@example|Alex|Kai|labels|members|automatic|Park|preferred|selfId|account_id/,
  );
});

test("migration keeps prior dismissals, deliberate unlinks and active associations unchanged", async () => {
  const old = await database();
  try {
    await old.linksOnly();
    const t = fixture([]);
    await old.rpc(1, "save_trip", t, null);
    for (const n of [2, 3]) {
      await old.rpc(1, "invite_editor", t.id, email(n));
      await old.rpc(n, "load_trips");
    }
    await old.rpc(1, "change_traveler", t.id, 1, "unlink", owner);
    const before = (await old.rpc(1, "load_trips"))[0];
    const linked = fixture(["Amy"]);
    await old.rpc(1, "save_trip", linked, null);
    await old.rpc(1, "invite_editor", linked.id, email(2));
    await old.rpc(2, "load_trips");
    const claimed = await old.rpc(2, "change_traveler", linked.id, 1, "claim", "Amy");
    await old.joining();
    const migrated = (await old.rpc(2, "load_trips")).find((r) => r.trip.id === linked.id)!;
    expect(migrated.trip).toEqual(claimed.trip);
    expect(migrated.access).toEqual(claimed.access);
    expect(migrated.revision).toEqual(claimed.revision);
    for (const n of [1, 2, 3]) {
      const after = (await old.rpc(n, "load_trips"))[0];
      expect(after.trip).toEqual(before.trip);
      expect(after.access).toEqual({ prompt: false, linkedIds: [], selfId: null });
    }
  } finally {
    await old.close();
  }
});

test("owner correction is atomic and limited to accepted accounts and this trip", async () => {
  const t = await setup(fixture(), 2, 3, 4);
  const other = await setup(fixture(), 2);
  await row(2, t.id);
  await row(3, t.id);
  await rpc(2, "change_traveler", t.id, 1, "claim", "John");
  const before = await rpc(3, "change_traveler", t.id, 2, "claim", "Johnny");
  const link = (actor: number, account: number, revision = 3) =>
    rpc(actor, "assign_traveler", t.id, revision, "Johnny", uid(account));
  await expect(link(2, 2)).rejects.toThrow(/owner/);
  await expect(link(0, 2)).rejects.toThrow(/permission/);
  await expect(link(1, 4)).rejects.toThrow(/current trip/);
  await expect(link(1, 5)).rejects.toThrow(/current trip/);
  await expect(link(1, 2, 1)).rejects.toThrow(/latest/);
  expect((await row(2, t.id)).access.selfId).toBe("John");
  expect((await row(3, t.id)).access.selfId).toBe("Johnny");
  const linked = await link(1, 2);
  expect(linked.trip).toEqual(before.trip);
  expect(linked.access.linkedIds).toEqual(["Johnny", owner]);
  expect((await row(3, t.id)).access).toMatchObject({ selfId: null, prompt: false });
  expect((await row(2, t.id)).access.selfId).toBe("Johnny");
  expect((await row(2, other.id)).access.selfId).toBeNull();
  await rpc(1, "remove_editor", t.id, email(3));
  await expect(link(1, 3, 4)).rejects.toThrow(/current trip/);
  expect((await row(2, t.id)).access.selfId).toBe("Johnny");
});

test("uses a saved preference for new links and rejects blank names", async () => {
  await expect(rpc(4, "save_name", " \t ", "", "", "0")).rejects.toThrow(/only name/);
  await rpc(4, "save_name", "Alex", "Morgan", "Lex", 0);
  const trip = await setup(fixture([]), 4);
  const joined = await row(4, trip.id);
  const guest = joined.trip.travelers[1];
  expect(guest).toMatchObject({ id: joined.access.selfId, name: "Lex" });
  const owned = await rpc(4, "save_trip", copyTrip(sampleTrip), null);
  expect(owned.trip.travelers).toMatchObject([{ id: owned.access.selfId, name: "Lex" }]);
});
