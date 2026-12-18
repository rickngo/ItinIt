import { test, expect, type Page, type Locator } from "@playwright/test";
import { database, email, login, uid } from "./cloudFixture";
import { sampleTrip } from "../lib/seed";
import { addTravelers, cloudCopy, deleteTraveler, planSeparately } from "../lib/planning";
import { makeRange, newRow, type Trip } from "../lib/model";

const owner = "member-" + uid(1);
function fixture(names = ["Johnny", "John", "Amy"]) {
  const trip = cloudCopy(sampleTrip, { id: uid(1), name: "Kai" });
  return addTravelers(trip, [
    { ...newRow(trip, owner), name: "Kai" },
    ...names.map((name) => ({ ...newRow(trip, name), name })),
  ]);
}
type DB = Awaited<ReturnType<typeof database>>;
let db: DB;
const rpc = (n: number, method: Parameters<DB["rpc"]>[1], ...args: unknown[]) => db.rpc(n, method, ...args);
async function row(n: number, t: Trip) {
  return (await rpc(n, "load_trips")).find((r: { trip: Trip }) => r.trip.id === t.id);
}
async function setup(t: Trip, ...editors: number[]) {
  await rpc(1, "save_trip", t, null);
  for (const n of editors) await rpc(1, "invite_editor", t.id, email(n));
  return t;
}
test.beforeAll(async () => {
  db = await database();
  await db.upgrade();
});
test.afterAll(async () => {
  await db?.close();
});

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
    expect(after.access).toEqual({ linkedIds: [owner, members[0].id], selfId: members[0].id, prompt: false });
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
  await row(2, trip);
  await row(3, trip);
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
  expect((await row(winner, trip)).access.selfId).toBe("John");
  expect((await row(loser, trip)).access.selfId).toBe("Johnny");
  await change(1, 3, "unlink", "Johnny");
  const switched = await change(winner, 4, "switch", "Johnny", "John");
  expect(switched.access).toMatchObject({ selfId: "Johnny", prompt: false });
  expect(switched.role).toBe("editor");
  await change(winner, 5, "unlink", "Johnny");
  await change(loser, 6, "claim", "Johnny");
  await rpc(2, "change_traveler", other.id, 1, "claim", "John");
  await rpc(1, "remove_editor", trip.id, email(loser));
  expect(await row(loser, trip)).toBeUndefined();
  await expect(change(loser, 8, "claim", "Amy")).rejects.toThrow(/access/);
  expect((await row(1, trip)).access.linkedIds).toEqual([owner]);
  expect((await change(winner, 8, "claim", "Johnny")).trip).toEqual(switched.trip);
  expect((await row(2, other)).access.selfId).toBe("John");
});

test("ordinary saves cannot rewrite links, remove travelers or restore a retired ID", async () => {
  const t = await setup(fixture(), 2);
  const { trip } = await row(2, t);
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

const button = (p: Page | Locator, name: string) => p.getByRole("button", { name, exact: true });
const group = (p: Page, name: string) => p.getByRole("group", { name, exact: true });
const manage = (p: Page) => button(p, "Manage travelers").click();
const viewer = (p: Page) => p.getByLabel("Viewing itinerary");
const join = (p: Page) => p.getByRole("dialog", { name: "Which traveler are you?" });

test.describe("local account sessions", () => {
  test.skip(
    !!process.env.PLAYWRIGHT_BASE_URL && !process.env.ITINIT_TEST_CLOUD,
    "Requires the loopback Supabase test server.",
  );
  test.beforeAll(async () => db.listen());
  test("suggests an unlinked name, defers, views, claims, cancels and switches without moving a plan", async ({
    page: p,
  }) => {
    const t = await setup(fixture(), 2);
    const before = await row(2, t);
    await login(p, 2, t.id);
    await expect(join(p)).toBeVisible();
    await expect(join(p).locator(".traveler-choices button").first()).toContainText("JohnSuggested");
    await expect(join(p)).not.toContainText("Kai");
    expect(before.access.selfId).toBeNull();
    await button(p, "Decide later").click();
    await expect(join(p)).toHaveCount(0);
    await p.reload();
    await viewer(p).selectOption("Johnny");
    expect((await row(2, t)).access.selfId).toBeNull();
    await viewer(p).selectOption({ label: "Manage travelers…" });
    await button(group(p, "John"), "This is me").click();
    await expect(viewer(p)).toHaveValue("John");
    await viewer(p).selectOption("Amy");
    await manage(p);
    await expect(button(group(p, "Kai"), "Unlink account")).toHaveCount(0);
    await expect(button(group(p, "John"), "Delete traveler")).toHaveCount(0);
    await button(group(p, "Johnny"), "This is me").click();
    await button(p, "Cancel").click();
    expect((await row(2, t)).access.selfId).toBe("John");
    await button(group(p, "Johnny"), "This is me").click();
    await button(p, "Switch to Johnny").click();
    await expect(viewer(p)).toHaveValue("Johnny");
    await expect(button(p, "Undo")).toBeDisabled();
    const after = await row(2, t);
    expect(after.trip).toEqual(before.trip);
    expect(after.access.selfId).toBe("Johnny");
    await manage(p);
    await button(group(p, "Johnny"), "Unlink account").click();
    await button(p.getByRole("dialog"), "Unlink account").click();
    await expect(p.getByRole("dialog")).toHaveCount(0);
    expect((await row(2, t)).access.selfId).toBeNull();
  });

  test("refreshes a competing switch without releasing the current link", async ({ page: p }) => {
    const t = await setup(fixture(), 2, 3);
    await login(p, 2, t.id);
    await join(p).locator(".traveler-choices button").first().click();
    await expect(viewer(p)).toHaveValue("John");
    await manage(p);
    await button(group(p, "Johnny"), "This is me").click();
    await row(3, t);
    await rpc(3, "change_traveler", t.id, 2, "claim", "Johnny");
    await button(p, "Switch to Johnny").click();
    await expect(p.getByRole("dialog").getByRole("alert")).toContainText("changed");
    await expect(group(p, "Johnny")).toContainText("Account linked");
    await expect(group(p, "John")).toContainText("Your account");
    expect((await row(2, t)).access.selfId).toBe("John");
  });

  test("a new traveler joins once and keeps their name through a failed save", async ({ page: p }) => {
    const t = await setup(fixture(), 2);
    await login(p, 2, t.id);
    await button(p, "I'm a new traveler").click();
    await p.getByLabel("Your name").fill("River");
    await p.route("**/api/trips", (route) => route.fulfill({ status: 500, json: { error: "Save failed" } }), {
      times: 1,
    });
    await button(p, "Join trip").click();
    await button(p, "Confirm attendance").click();
    await expect(p.getByRole("dialog").getByRole("alert")).toContainText("Save failed");
    await expect(p.getByLabel("Your name")).toHaveValue("River");
    await button(p, "Join trip").click();
    await button(p, "Confirm attendance").click();
    await expect(viewer(p).locator("option:checked")).toHaveText("River (you)");
    await p.reload();
    await expect(viewer(p).locator("option:checked")).toHaveText("River (you)");
    const after = await row(2, t);
    expect(after.trip.travelers.filter((a: { name: string }) => a.name === "River")).toHaveLength(1);
    expect(after.access.selfId).toBe(after.trip.travelers.at(-1).id);
  });

  test("a helper can delete an unlinked traveler, while a solo owner can still manage people", async ({
    page: p,
  }) => {
    const t = await setup(fixture(["Amy"]), 2);
    await login(p, 2, t.id);
    await button(p, "I'm just helping plan").click();
    await expect(join(p)).toHaveCount(0);
    await p.reload();
    await manage(p);
    await button(group(p, "Amy"), "Delete traveler").click();
    await expect(button(p, "Delete permanently")).toBeDisabled();
    await p.getByLabel("Delete despite confirmed bookings").check();
    await button(p, "Delete permanently").click();
    await expect(p.getByRole("dialog")).toHaveCount(0);
    await expect(viewer(p)).toHaveCount(0);
    await expect(button(p, "Undo")).toBeDisabled();
    const result = await row(2, t);
    expect(result.trip.travelers).toHaveLength(1);
    expect(result.access.selfId).toBeNull();
    expect(result.role).toBe("editor");
    await login(p, 1, t.id);
    await manage(p);
    await expect(group(p, "Kai")).toContainText("Your account");
  });

  test("skips joining with no available profiles and keeps public groups anonymous through revocation", async ({
    page: p,
  }) => {
    const solo = await setup(fixture([]), 2);
    await login(p, 2, solo.id);
    await p.getByText("Saved to cloud").waitFor();
    await expect(join(p)).toHaveCount(0);
    await manage(p);
    await expect(button(p, "I'm a new traveler")).toBeVisible();
    const t = fixture();
    const split = planSeparately(t, {
      time: makeRange(t.startDate, "10:00", "14:00", t.timeZone),
      joining: ["Amy"],
      forId: "Amy",
      guests: [],
      choices: {},
      action: "fresh",
      keepBookings: true,
    });
    await setup(split);
    const token = await rpc(1, "enable_link", t.id);
    const publicTrip = await rpc(0, "read_link", token);
    expect(JSON.stringify(publicTrip)).not.toMatch(
      /Kai|Johnny|Amy|member-|selfId|linkedIds|traveler|reference|account_id|ticketTime|attendance/,
    );
    for (const record of [...publicTrip.stays, ...publicTrip.visits]) expect(record.bookings).toEqual([]);
    await p.setViewportSize({ width: 390, height: 844 });
    const res = await p.goto("/share/" + token);
    expect(res?.status()).toBe(200);
    await expect(button(p, "Manage travelers")).toHaveCount(0);
    const selector = p.getByLabel("View plan on " + t.startDate);
    await selector.selectOption({ label: "Group B" });
    await expect(p.getByText("Morning coffee", { exact: true })).toHaveCount(1);
    await expect(p.getByText("Kiyomizu-dera", { exact: true })).toHaveCount(0);
    await selector.selectOption({ label: "Group A" });
    await expect(p.getByText("Kiyomizu-dera", { exact: true })).toHaveCount(1);
    await rpc(1, "revoke_link", t.id);
    expect((await p.reload())?.status()).toBe(404);
  });

  test("allows deferral during a save failure and lets the editor retry without a repeated prompt", async ({
    page: p,
  }) => {
    const t = await setup(fixture(), 2);
    await login(p, 2, t.id);
    await expect(join(p)).toBeVisible();
    await p.route("**/api/trips", (route) => route.fulfill({ status: 503, json: { error: "Save failed" } }), {
      times: 1,
    });
    await p.keyboard.press("Escape");
    await expect(join(p)).toHaveCount(0);
    await p.reload();
    await p.getByText("Saved to cloud").waitFor();
    await expect(join(p)).toHaveCount(0);
    await button(p, "Retry saving choice").click();
    await expect(button(p, "Retry saving choice")).toHaveCount(0);
    expect((await row(2, t)).access).toMatchObject({ prompt: false, selfId: null });
    await manage(p);
    await button(group(p, "John"), "This is me").click();
    await expect(viewer(p)).toHaveValue("John");
  });

  test("owners can unlink or revoke an editor, and a linked name cannot be created twice", async ({
    page: p,
  }) => {
    const t = await setup(fixture(), 2, 3);
    await row(3, t);
    await rpc(3, "change_traveler", t.id, 1, "claim", "John");
    await login(p, 2, t.id);
    await button(p, "I'm a new traveler").click();
    await p.getByLabel("Your name").fill("John");
    await expect(p.getByRole("dialog").getByRole("alert")).toContainText("linked");
    await expect(button(p, "Join trip")).toBeDisabled();
    await button(p, "Cancel").click();
    await button(p, "Decide later").click();
    await expect(join(p)).toHaveCount(0);
    await login(p, 1, t.id);
    await manage(p);
    await button(group(p, "John"), "Unlink account").click();
    await button(p.getByRole("dialog"), "Unlink account").click();
    await expect(p.getByRole("dialog")).toHaveCount(0);
    const editor = await row(3, t);
    expect(editor.access.selfId).toBeNull();
    expect(editor.role).toBe("editor");
    await rpc(3, "change_traveler", t.id, editor.revision, "claim", "John");
    await p.reload();
    await p.getByText("Saved to cloud").waitFor();
    await button(p, "Share trip").click();
    await button(p, "Remove " + email(3)).click();
    await expect(p.getByText(/Editor access removed/)).toBeVisible();
    await p.keyboard.press("Escape");
    await manage(p);
    await expect(button(group(p, "John"), "This is me")).toBeVisible();
    expect(await row(3, t)).toBeUndefined();
  });

  test("API rejects unauthorized, stale, malformed and unconfirmed changes and merges unrelated editor work", async ({
    request,
  }) => {
    const t = await setup(fixture(), 2);
    const base = await row(2, t);
    const headers = (n: number) => ({ Authorization: "Bearer fictional-" + n });
    const patch = (n: number, change: unknown, revision = base.revision) =>
      request.patch("/api/trips", {
        headers: headers(n),
        data: { id: t.id, revision, change },
      });
    const remove = { action: "delete", id: "John", confirmBookings: false };
    expect((await request.patch("/api/trips", { data: {} })).status()).toBe(401);
    expect((await patch(4, remove)).status()).toBe(403);
    expect((await patch(2, { ...remove, confirmBookings: "true" })).status()).toBe(400);
    expect((await patch(2, remove)).status()).toBe(400);
    expect((await patch(2, { ...remove, id: owner, confirmBookings: true })).status()).toBe(403);
    expect((await patch(2, { action: "claim", id: "John" })).status()).toBe(200);
    expect((await patch(1, { ...remove, confirmBookings: true })).status()).toBe(409);
    const save = (n: number, trip: Trip) =>
      request.post("/api/trips", {
        headers: headers(n),
        data: { base: base.trip, trip, revision: base.revision },
      });
    expect((await save(1, { ...base.trip, title: "Kyoto by rail" })).status()).toBe(200);
    const modified = structuredClone(base.trip);
    modified.activities[0].notes = "Meet at the gate";
    const saved = await save(2, modified);
    expect(saved.status()).toBe(200);
    const after = await saved.json();
    expect(after.trip.title).toBe("Kyoto by rail");
    expect(after.access.selfId).toBe("John");
    expect(after.role).toBe("editor");
    expect((await save(1, { ...base.trip, title: "Competing title" })).status()).toBe(409);
    expect((await save(2, deleteTraveler(base.trip, "John", true, []))).status()).toBe(409);
    await rpc(1, "remove_editor", t.id, email(2));
    expect((await save(2, modified)).status()).toBe(403);
    expect((await patch(2, { action: "claim", id: "Amy" })).status()).toBe(403);
  });
});
