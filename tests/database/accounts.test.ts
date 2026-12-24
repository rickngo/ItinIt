import { expect, test } from "vitest";
import { sampleTrip } from "../../lib/sampleTrip";
import { copyTrip } from "../trips";
import { database, email, uid } from "../cloudFixture";

test("deleting an account hands shared trips over and erases the rest", async () => {
  const db = await database();
  await db.upgrade();
  const [shared, alone, joined] = [1, 2, 3].map(() => copyTrip(sampleTrip));
  await db.rpc(1, "save_trip", shared!, null);
  await db.rpc(1, "save_trip", alone!, null);
  await db.rpc(3, "save_trip", joined!, null);
  for (const n of [2, 3]) await db.rpc(1, "invite_editor", shared!.id, email(n));
  await db.rpc(1, "invite_editor", alone!.id, email(4));
  await db.rpc(3, "invite_editor", joined!.id, email(1));
  for (const n of [1, 2, 3]) await db.rpc(n, "load_trips");
  await db.rpc(1, "save_settings", { homeAirport: "YEG" });
  const link = await db.rpc(1, "enable_link", shared!.id);
  const find = async (n: number, id: string) => (await db.rpc(n, "load_trips")).find((r) => r.trip.id === id);
  const before = (await find(2, shared!.id))!;
  const mine = before.access.selfId;
  expect(mine).toBeTruthy();
  await db.signals();

  for (const heirs of [null, {}, { [shared!.id]: uid(4) }, { [shared!.id]: uid(1) }])
    await expect(db.rpc(1, "delete_account", heirs)).rejects.toThrow(/joined or left/);
  await expect(db.rpc(0, "delete_account", {})).rejects.toThrow(/permission denied/);
  expect(await find(1, alone!.id)).toBeTruthy();

  await db.rpc(1, "delete_account", { [shared!.id]: uid(2) });
  const after = (await find(2, shared!.id))!;
  expect(after.role).toBe("owner");
  expect(after.trip.visits).toEqual(before.trip.visits);
  expect(after.trip.travelers).toEqual(before.trip.travelers);
  expect(after.access.selfId).toBe(mine);
  expect(after.access.linkedIds).not.toContain("member-" + uid(1));
  expect(after.members!.map((m) => m.id)).toEqual([2, 3].map(uid));
  expect(await db.rpc(2, "list_editors", shared!.id)).toEqual([{ email: email(3), accepted: true }]);
  expect(await db.rpc(2, "view_link", shared!.id)).toBe(link);
  expect((await find(3, shared!.id))!.role).toBe("editor");
  // The trip they had only joined stays with its owner.
  expect((await find(3, joined!.id))!.members!.map((m) => m.id)).toEqual([uid(3)]);
  expect(await db.rpc(4, "load_trips")).toEqual([]);
  expect(await db.rpc(1, "load_trips")).toEqual([]);
  expect(await db.rpc(1, "account_settings")).toEqual({});
  expect(new Set((await db.signals()).map((s) => s.topic))).toContain("itinit:" + uid(2));
  await db.close();
});

test("only people on a shared trip can load a photo", async () => {
  const db = await database();
  await db.upgrade();
  const trip = copyTrip(sampleTrip);
  await db.rpc(1, "save_trip", trip, null);
  await db.rpc(1, "invite_editor", trip.id, email(2));
  // Signed in on the site, but not on this trip.
  await db.rpc(3, "save_trip", copyTrip(sampleTrip), null);
  await db.rpc(2, "load_trips");
  await db.signals();
  const photo = "data:image/jpeg;base64,/9j/4AAQ";
  await db.rpc(1, "save_photo", photo);
  expect((await db.signals()).map((s) => [s.topic, s.event]).sort()).toEqual([
    ["itinit:" + uid(1), "photo"],
    ["itinit:" + uid(2), "photo"],
  ]);
  const seen = await db.rpc(2, "photos");
  expect(seen.photos).toEqual({ [uid(1)]: photo });
  expect(Object.values(seen.travelers[trip.id]!)).toEqual([uid(1)]);
  expect(await db.rpc(3, "photos")).toEqual({ photos: {}, travelers: {} });
  await expect(db.rpc(0, "photos")).rejects.toThrow(/permission denied/);
  await expect(db.rpc(0, "save_photo", photo)).rejects.toThrow(/permission denied/);
  const link = await db.rpc(1, "enable_link", trip.id);
  expect(JSON.stringify(await db.rpc(0, "read_link", link.split("/").pop()))).not.toContain("data:image");

  for (const wrong of [
    "https://example.test/me.jpg",
    "data:image/svg+xml;base64,AAAA",
    photo + "A".repeat(60_000),
  ])
    await expect(db.rpc(1, "save_photo", wrong)).rejects.toThrow("Choose another photo");
  // Someone who left no longer sees the others, and the photo goes with its account.
  await db.rpc(2, "leave_trip", trip.id);
  expect((await db.rpc(2, "photos")).photos).toEqual({});
  await db.rpc(1, "save_photo", null);
  expect(await db.rpc(1, "photos")).toEqual({ photos: {}, travelers: {} });
  await db.rpc(1, "save_photo", photo);
  await db.rpc(1, "delete_account", {});
  expect((await db.rpc(1, "photos")).photos).toEqual({});
  await db.close();
});
