import { expect, test } from "vitest";
import { newId } from "../../lib/model";
import { sampleTrip } from "../../lib/sampleTrip";
import { copyTrip } from "../trips";
import { database, uid } from "../cloudFixture";
import { createTrip } from "../saving";

const screenshot = "data:image/jpeg;base64,/9j/4AAQ";

async function start() {
  const db = await database();
  const send = (n: number, changes: Record<string, unknown> = {}) => {
    const report = { id: newId(), message: "It jumped back", trip: null, section: "agenda", ...changes };
    return db.rpc(
      n,
      "send_feedback",
      report.id,
      report.message,
      report.trip,
      report.section,
      "91d63bc",
      "Chrome",
      changes.screenshot,
    );
  };
  return { db, send };
}

test("the database says who sent feedback, when, and about which of their trips", async () => {
  const { db, send } = await start();
  const trip = copyTrip(sampleTrip);
  await createTrip(1, trip, db.rpc);
  await send(1, { trip: trip.id, screenshot });
  await send(2, { trip: trip.id, section: "stay" });
  const [mine, stranger] = await db.feedback();
  expect(mine).toMatchObject({ account_id: uid(1), trip_id: trip.id, section: "agenda", screenshot });
  expect(Math.abs(Date.now() - +mine!.sent_at)).toBeLessThan(60_000);
  expect(stranger).toMatchObject({ account_id: uid(2), trip_id: null, screenshot: null });
  await db.rpc(1, "delete_account", {});
  expect((await db.feedback()).map((f) => f.account_id)).toEqual([uid(2)]);
  await db.close();
});

test("feedback that arrived without its answer is kept once", async () => {
  const { db, send } = await start();
  const id = newId();
  await send(1, { id });
  await send(1, { id });
  expect(await db.feedback()).toHaveLength(1);
  await expect(send(2, { id })).rejects.toThrow();
  await db.close();
});

test("feedback needs an account, words and a real picture, and stops at 100 a day", async () => {
  const { db, send } = await start();
  await expect(send(0)).rejects.toThrow(/permission denied/);
  for (const message of ["", " \n", "a".repeat(5001)])
    await expect(send(1, { message })).rejects.toThrow("Write up to 5,000 characters");
  for (const wrong of [
    "https://example.test/a.jpg",
    "data:image/svg+xml;base64,AAAA",
    screenshot + "A".repeat(300_000),
  ])
    await expect(send(1, { screenshot: wrong })).rejects.toThrow(/violates check constraint/);
  await expect(send(1, { section: "elsewhere" })).rejects.toThrow(/violates check constraint/);
  for (let i = 0; i < 100; i++) await send(1);
  await expect(send(1)).rejects.toThrow("Try again tomorrow");
  await send(2);
  await db.close();
});

test("nobody can read feedback through the app", async () => {
  const { db } = await start();
  expect((await db.functions()).map((f) => f.name).filter((name) => /feedback/.test(name))).toEqual([
    "itinit_send_feedback",
  ]);
  expect(await db.openTables()).toEqual([]);
  await db.close();
});

test("feedback starts as new, and its picture goes once it is dealt with", async () => {
  const { db, send } = await start();
  await send(1, { screenshot });
  const [sent] = await db.feedback();
  expect(sent).toMatchObject({ status: "new", comment: null });
  await db.settleFeedback("planned", "Seen");
  expect((await db.feedback())[0]).toMatchObject({ status: "planned", screenshot });
  await db.settleFeedback("fixed", "91d63bc");
  const [fixed] = await db.feedback();
  expect(fixed).toMatchObject({ status: "fixed", comment: "91d63bc", screenshot: null });
  expect(+fixed!.changed_at).toBeGreaterThan(+sent!.changed_at);
  await expect(db.settleFeedback("done", "")).rejects.toThrow(/violates check constraint/);
  await db.close();
});
