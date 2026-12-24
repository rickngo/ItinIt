import { expect, test } from "vitest";
import { copyTrip } from "../trips";
import { database, email, uid } from "../cloudFixture";
import { sampleTrip } from "../../lib/sampleTrip";
import type { Trip } from "../../lib/model";

test("a save reads one trip, and only for its members", async () => {
  const db = await database();
  await db.upgrade();
  const trip = copyTrip(sampleTrip);
  await db.rpc(1, "save_trip", trip, null);
  await db.rpc(1, "save_trip", copyTrip(sampleTrip), null);
  const load = (n: number) => db.rpc(n, "load_trip", trip.id);
  expect(await load(1)).toEqual(
    (await db.rpc(1, "load_trips")).find((r: { trip: Trip }) => r.trip.id === trip.id),
  );
  await db.rpc(1, "invite_editor", trip.id, email(2));
  expect(await load(2)).toBeNull();
  await db.rpc(2, "load_trips");
  expect(await load(2)).toMatchObject({ role: "editor", trip: { id: trip.id } });
  await db.rpc(1, "remove_editor", trip.id, email(2));
  expect(await load(2)).toBeNull();
  await expect(load(0)).rejects.toThrow(/permission denied/);
});

test("only the owner has the invite link, and joining works like an emailed invitation", async () => {
  const db = await database();
  await db.upgrade();
  // Everyone on it is linked, so somebody who joins becomes a new traveler.
  const trip = copyTrip(sampleTrip);
  await db.rpc(1, "save_trip", copyTrip(sampleTrip), null);
  await db.rpc(1, "save_trip", trip, null);
  const change = (n: number, to: string) => db.rpc(n, "change_invite_link", trip.id, to);
  expect(await db.rpc(1, "invite_link", trip.id)).toBeNull();
  const token = await change(1, "create");
  expect(token).toMatch(/^[a-f0-9]{64}$/);
  expect(await change(1, "create")).toBe(token);
  await expect(change(1, "other")).rejects.toThrow("Unknown change");

  expect(await db.rpc(0, "invitation", token)).toEqual({ title: trip.title, trip: null });
  expect(await db.rpc(1, "invitation", token)).toEqual({ title: trip.title, trip: trip.id });
  for (const wrong of ["", null, "0".repeat(64)]) {
    expect(await db.rpc(0, "invitation", wrong)).toBeNull();
    await expect(db.rpc(2, "join_trip", wrong)).rejects.toThrow("no longer works");
  }
  await expect(db.rpc(0, "join_trip", token)).rejects.toThrow(/permission denied/);

  // The owner, a repeated click and an emailed invitation each leave one editor.
  await db.rpc(1, "invite_editor", trip.id, email(3));
  for (const n of [1, 2, 2, 3]) expect(await db.rpc(n, "join_trip", token)).toBe(trip.id);
  for (const n of [2, 3]) {
    const [joined] = await db.rpc(n, "load_trips");
    expect(joined).toMatchObject({ role: "editor", automatic: true, trip: { id: trip.id } });
    expect(await db.rpc(n, "join_trip", token)).toBe(trip.id);
  }
  expect(await db.rpc(1, "list_editors", trip.id)).toEqual([
    { email: email(2), accepted: true },
    { email: email(3), accepted: true },
  ]);
  expect((await db.rpc(1, "load_trip", trip.id))!.trip.travelers).toHaveLength(3);
  expect(JSON.stringify(await db.rpc(2, "load_trips"))).not.toContain(token);
  for (const n of [0, 2, 4]) {
    await expect(change(n, "reset")).rejects.toThrow();
    await expect(db.rpc(n, "invite_link", trip.id)).rejects.toThrow();
  }

  // Replacing or stopping the link keeps the people who joined.
  const second = await change(1, "reset");
  expect(second).not.toBe(token);
  await expect(db.rpc(4, "join_trip", token)).rejects.toThrow("no longer works");
  expect(await change(1, "off")).toBeNull();
  await expect(db.rpc(4, "join_trip", second)).rejects.toThrow("no longer works");
  expect(await db.rpc(2, "load_trips")).toHaveLength(1);
  await db.rpc(1, "remove_editor", trip.id, email(2));
  expect(await db.rpc(2, "load_trips")).toEqual([]);
  await db.close();
});

test("signals reach current members only, and carry no plans", async () => {
  const db = await database();
  await db.upgrade();
  const trip = copyTrip(sampleTrip);
  await db.rpc(1, "save_trip", trip, null);
  await db.rpc(1, "invite_editor", trip.id, email(2));
  await db.rpc(2, "load_trips");
  await db.signals();
  const topics = async () => (await db.signals()).map((s) => s.topic).sort();
  const everyone = [1, 2].map((n) => "itinit:" + uid(n));
  const current = async () => (await db.rpc(1, "load_trips"))[0];

  const { trip: joined, revision } = await current();
  await db.rpc(1, "save_trip", { ...joined, title: "Renamed" }, revision);
  const sent = await db.signals();
  expect(sent.map((s) => s.topic).sort()).toEqual(everyone);
  expect(sent[0].payload).toEqual({ trip: trip.id, revision: revision + 1 });
  await db.rpc(2, "set_activity_interest", trip.id, joined.activities[0].id, true);
  expect(await topics()).toEqual(everyone);

  expect(await db.canListen(1, "itinit:" + uid(1))).toBe(true);
  expect(await db.canListen(3, "itinit:" + uid(1))).toBe(false);
  expect(await db.canListen(0, "itinit:" + uid(1))).toBe(false);

  // Removal is the last thing a former member hears.
  await db.rpc(1, "remove_editor", trip.id, email(2));
  expect(new Set(await topics())).toEqual(new Set(everyone));
  const latest = await current();
  await db.rpc(1, "save_trip", { ...latest.trip, title: "Private again" }, latest.revision);
  expect(await topics()).toEqual(everyone.slice(0, 1));

  await expect(db.rpc(2, "view_link", trip.id)).rejects.toThrow();
  await expect(db.rpc(2, "reset_link", trip.id)).rejects.toThrow();
  await expect(db.rpc(2, "delete_trip", trip.id)).rejects.toThrow();
  await expect(db.rpc(0, "delete_trip", trip.id)).rejects.toThrow();
  await db.rpc(1, "delete_trip", trip.id);
  expect(await topics()).toEqual(everyone.slice(0, 1));
  await db.close();
});
