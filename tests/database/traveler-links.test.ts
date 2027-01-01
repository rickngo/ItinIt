import { expect, test } from "vitest";
import { copyTrip } from "../trips";
import { invite, row, rpc, uid } from "../cloudFixture";
import { sampleTrip } from "../../lib/sampleTrip";
import { addTravelers, deleteTraveler, planSeparately } from "../../lib/planning";
import { itineraryNames, makeRange, type Trip, type TravelerId } from "../../lib/model";
import { idFor, traveler, me } from "../ids";
import { createTrip, saveTrip, assignTraveler, changeTraveler, type Action } from "../saving";

function fixture(names = ["Johnny", "John", "Amy"]) {
  const trip = copyTrip(sampleTrip);
  return addTravelers(trip, [traveler(trip, "Kai", me), ...names.map((name) => traveler(trip, name))]);
}
async function setup(t: Trip, ...editors: number[]) {
  await createTrip(1, t);
  for (const n of editors) await invite(1, t.id, n);
  return t;
}
test("first claim wins and failed switches, unlinking, revocation and reclaiming are trip scoped", async () => {
  const trip = await setup(fixture(), 2, 3);
  const other = await setup(fixture(), 2);
  const change = (n: number, rev: number, action: Action, id: TravelerId, from?: TravelerId) =>
    changeTraveler(n, trip.id, rev, action, id, { from });
  await row(2, trip.id);
  await row(3, trip.id);
  const results = await Promise.allSettled([
    change(2, 1, "claim", idFor("John")),
    change(3, 1, "claim", idFor("John")),
  ]);
  expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  const winner = results[0].status === "fulfilled" ? 2 : 3,
    loser = 5 - winner;
  await change(loser, 2, "claim", idFor("Johnny"));
  await expect(change(winner, 3, "switch", idFor("Johnny"), idFor("John"))).rejects.toThrow(/changed/);
  await expect(change(winner, 3, "claim", idFor("Amy"))).rejects.toThrow(/changed/);
  await expect(change(winner, 3, "unlink", idFor("Johnny"))).rejects.toThrow(/owner/);
  await expect(change(loser, 3, "unlink", me)).rejects.toThrow(/owner/);
  await expect(change(4, 3, "claim", idFor("Amy"))).rejects.toThrow(/access/);
  await expect(change(0, 3, "claim", idFor("Amy"))).rejects.toThrow(/permission denied/);
  expect((await row(winner, trip.id)).access.selfId).toBe(idFor("John"));
  expect((await row(loser, trip.id)).access.selfId).toBe(idFor("Johnny"));
  await change(1, 3, "unlink", idFor("Johnny"));
  const switched = await change(winner, 4, "switch", idFor("Johnny"), idFor("John"));
  expect(switched.access).toMatchObject({ selfId: idFor("Johnny"), prompt: false });
  expect(switched.role).toBe("editor");
  await change(winner, 5, "unlink", idFor("Johnny"));
  await change(loser, 6, "claim", idFor("Johnny"));
  await changeTraveler(2, other.id, 1, "claim", idFor("John"));
  await rpc(1, "remove_editor", trip.id, uid(loser));
  expect(await row(loser, trip.id)).toBeUndefined();
  await expect(change(loser, 8, "claim", idFor("Amy"))).rejects.toThrow(/access/);
  expect((await row(1, trip.id)).access.linkedIds).toEqual([me]);
  expect((await change(winner, 8, "claim", idFor("Johnny"))).trip).toEqual(switched.trip);
  expect((await row(2, other.id)).access.selfId).toBe(idFor("John"));
});

test("ordinary saves cannot rewrite links, remove travelers or restore a retired ID", async () => {
  const t = await setup(fixture(), 2);
  const { trip } = await row(2, t.id);
  const next = deleteTraveler(trip, idFor("John"), true, [me]);
  await expect(saveTrip(2, next, 1)).rejects.toThrow(/Manage travelers/);
  await expect(changeTraveler(1, t.id, 1, "delete", me, { next, confirm: true })).rejects.toThrow(/Unlink/);
  await expect(changeTraveler(2, t.id, 1, "delete", idFor("John"), { next, confirm: false })).rejects.toThrow(
    /bookings/,
  );
  await changeTraveler(2, t.id, 1, "delete", idFor("John"), { next, confirm: true });
  await expect(saveTrip(1, trip, 2)).rejects.toThrow(/Manage travelers/);
  const claimed = { ...next, title: "Kyoto again", access: { selfId: idFor("Amy") } };
  const saved = await saveTrip(2, claimed, 2);
  expect(saved.access.selfId).toBeNull();
  expect(saved.access.linkedIds).toEqual([me]);
});

test("creator, retries and concurrent identical names stay distinct with separate plans and confirmed stays", async () => {
  const empty = copyTrip(sampleTrip);
  const created = await createTrip(1, empty);
  expect(created.trip.travelers).toMatchObject([{ id: created.access.selfId, name: "Kai" }]);
  const t = await setup(
    planSeparately(fixture(["Amy"]), {
      time: makeRange(empty.startDate, "10:00", "14:00", empty.timeZone),
      joining: [idFor("Amy")],
      forId: idFor("Amy"),
      guests: [],
      choices: {},
      action: "fresh",
      keepBookings: true,
    }),
    2,
  );
  await row(2, t.id);
  const before = await changeTraveler(2, t.id, 1, "claim", idFor("Amy"));
  const token = await rpc(1, "change_invite_link", t.id, "create");
  await Promise.all([3, 3, 4, 5].map((n) => rpc(n, "join_trip", token)));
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
  expect(current.trip.separatePlans[0].paths[0].travelerIds).toEqual([
    me,
    ...current.trip.travelers.slice(2).map((r: { id: string }) => r.id),
  ]);
  expect(current.trip.stays).toEqual(before.trip.stays);
  expect(current.trip.visits).toEqual(before.trip.visits);
  expect((await row(1, t.id)).members).toHaveLength(5);
  const view = await rpc(1, "change_view_link", t.id, "create");
  expect(JSON.stringify(await rpc(0, "read_link", view))).not.toMatch(
    /@example|Alex|Kai|labels|members|automatic|Park|preferred|selfId|account_id/,
  );
});

test("owner correction is atomic and limited to accepted accounts and this trip", async () => {
  const t = await setup(fixture(), 2, 3);
  const other = await setup(fixture(), 2);
  await row(2, t.id);
  await row(3, t.id);
  await changeTraveler(2, t.id, 1, "claim", idFor("John"));
  const before = await changeTraveler(3, t.id, 2, "claim", idFor("Johnny"));
  const link = (actor: number, account: number, revision = 3) =>
    assignTraveler(actor, t.id, revision, idFor("Johnny"), uid(account));
  await expect(link(2, 2)).rejects.toThrow(/owner/);
  await expect(link(0, 2)).rejects.toThrow(/permission/);
  await expect(link(1, 4)).rejects.toThrow(/current trip/);
  await expect(link(1, 5)).rejects.toThrow(/current trip/);
  await expect(link(1, 2, 1)).rejects.toThrow(/latest/);
  expect((await row(2, t.id)).access.selfId).toBe(idFor("John"));
  expect((await row(3, t.id)).access.selfId).toBe(idFor("Johnny"));
  const linked = await link(1, 2);
  expect(linked.trip).toEqual(before.trip);
  expect(linked.access.linkedIds.toSorted()).toEqual([idFor("Johnny"), me].sort());
  expect((await row(3, t.id)).access).toMatchObject({ selfId: null, prompt: false });
  expect((await row(2, t.id)).access.selfId).toBe(idFor("Johnny"));
  expect((await row(2, other.id)).access.selfId).toBeNull();
  await rpc(1, "remove_editor", t.id, uid(3));
  await expect(link(1, 3, 4)).rejects.toThrow(/current trip/);
  expect((await row(2, t.id)).access.selfId).toBe(idFor("Johnny"));
});

test("uses a saved preference for new links and rejects blank names", async () => {
  await expect(rpc(4, "save_name", " \t ", "", "", "0")).rejects.toThrow(/only name/);
  await rpc(4, "save_name", "Alex", "Morgan", "Lex", 0);
  const trip = await setup(fixture([]), 4);
  const joined = await row(4, trip.id);
  const guest = joined.trip.travelers[1];
  expect(guest).toMatchObject({ id: joined.access.selfId, name: "Lex" });
  const owned = await createTrip(4, copyTrip(sampleTrip));
  expect(owned.trip.travelers).toMatchObject([{ id: owned.access.selfId, name: "Lex" }]);
});
