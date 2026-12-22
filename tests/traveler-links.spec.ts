import { test, expect, type Page, type Locator } from "@playwright/test";
import { copyTrip, row } from "./app";
import { database, email, login, rpc, uid } from "./cloudFixture";
import { sampleTrip } from "../lib/sampleTrip";
import { addTravelers, deleteTraveler, planSeparately } from "../lib/planning";
import { decodeTrip, itineraryNames, makeRange, newRow, type Trip } from "../lib/model";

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
test(
  "upgrades only valid legacy membership without touching traveler assignments",
  { tag: "@rules" },
  async () => {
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
  },
);

test(
  "first claim wins and failed switches, unlinking, revocation and reclaiming are trip scoped",
  { tag: "@rules" },
  async () => {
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
  },
);

test(
  "ordinary saves cannot rewrite links, remove travelers or restore a retired ID",
  { tag: "@rules" },
  async () => {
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
  },
);

const button = (p: Page | Locator, name: string) => p.getByRole("button", { name, exact: true });
const group = (p: Page, name: string) => p.getByRole("group", { name, exact: true });
const manage = (p: Page) => button(p, "Manage travelers").click();
const viewer = (p: Page) => p.getByLabel("Viewing itinerary");
const join = (p: Page) => p.getByRole("dialog", { name: "Which traveler are you?" });

test.describe("local account sessions", () => {
  test("saves a single name and preferred name, retaining drafts on failure and keeping trip data unchanged", async ({
    page: p,
  }) => {
    const t = await setup(fixture([]), 5);
    await login(p, 5, t.id);
    await button(p, "Got it").click();
    await expect(p.locator(".joined-trip")).toHaveCount(0);
    const before = await row(5, t.id);
    await button(p, "Account settings").click();
    const first = p.getByLabel("First name"),
      last = p.getByLabel("Last name"),
      preferred = p.getByLabel("Preferred display name");
    await expect(first).toHaveValue("Alex");
    await expect(last).toHaveValue("Morgan");
    await first.fill("   ");
    await expect(button(p, "Save name")).toBeDisabled();
    await first.fill("Noa");
    await last.clear();
    await preferred.fill("Nori");
    await p.route(
      "**/rpc/itinit_save_name",
      (r) => r.fulfill({ status: 500, json: { code: "XX000", message: "connection slots are reserved" } }),
      { times: 1 },
    );
    await button(p, "Save name").click();
    const alert = p.getByRole("dialog").getByRole("alert");
    await expect(alert).toHaveText("Something went wrong. Please try again.");
    await rpc(5, "save_name", "Newer", "Morgan", "Sam", 0);
    await button(p, "Save name").click();
    await expect(alert).toContainText("Newer Morgan (shown as Sam)");
    await expect(preferred).toHaveValue("Nori");
    await button(p, "Save name").click();
    await expect(viewer(p).locator("option:checked")).toHaveText("Nori (you)");
    await p.reload();
    await expect(viewer(p).locator("option:checked")).toHaveText("Nori (you)");
    await expect(p.locator(".joined-trip")).toHaveCount(0);
    await button(p, "Account settings").click();
    await expect(last).toHaveValue("");
    await preferred.clear();
    await button(p, "Save name").click();
    await expect(viewer(p).locator("option:checked")).toHaveText("Noa (you)");
    await expect(rpc(5, "save_name", "Stale", "", "", 0)).rejects.toThrow(/changed/);
    const after = await row(5, t.id);
    expect(after.trip).toEqual(before.trip);
    expect(after.access).toEqual(before.access);
    expect(await rpc(1, "account_name")).toMatchObject({ name: "Kai", last: "" });
    await expect(rpc(0, "save_name", "Other", "", "", 0)).rejects.toThrow(/permission/);
    await rpc(5, "save_name", "Alex", "Morgan", "", 3);
  });

  test("creator starts linked, then an invited planner can opt out and reopen without losing access", async ({
    page: p,
  }) => {
    const t = await setup(fixture([]), 2);
    await login(p, 2, t.id);
    await expect(p.locator(".joined-trip")).toContainText("John");
    await expect(p.locator(".joined-trip")).toContainText("bookings");
    const before = await row(2, t.id);
    await button(p, "I’m just helping plan").click();
    await button(p, "Cancel").click();
    expect((await row(2, t.id)).access).toEqual(before.access);
    await button(p, "I’m just helping plan").click();
    await button(p, "Help plan only").click();
    await expect(p.getByRole("dialog")).toHaveCount(0);
    await p.reload();
    await expect(p.locator(".save-state")).toHaveText("Saved");
    await expect(p.locator(".joined-trip")).toHaveCount(0);
    await expect(join(p)).toHaveCount(0);
    const after = await row(2, t.id);
    expect(after.trip).toEqual(before.trip);
    expect(after.role).toBe("editor");
    expect(after.access).toMatchObject({ selfId: null, prompt: false });
    await manage(p);
    await expect(button(p, "Link an account")).toHaveCount(0);
    await expect(button(group(p, "John"), "This is me")).toBeVisible();
    await p.keyboard.press("Escape");
    await button(p, t.title + " · My trips").click();
    await button(p, "Create trip").click();
    await p.getByLabel("Trip name").fill("Two nights");
    await p.getByLabel("Destination", { exact: true }).fill("Kyoto");
    await p.getByLabel("Start date").fill("2027-02-05");
    await p.getByLabel("End date").fill("2027-02-07");
    await p.getByLabel("Destination time zone").fill("Asia/Tokyo");
    await button(p, "Create trip").click();
    await expect(p.getByRole("heading", { name: "Two nights" })).toBeVisible();
    await manage(p);
    await expect(group(p, "John")).toContainText("Your account");
  });

  test("owner reviews both sides, cancels and retries a correction, then keeps the plans and permissions", async ({
    page: p,
    request,
  }) => {
    const t = await setup(fixture(), 2, 3, 4);
    await row(2, t.id);
    await row(3, t.id);
    await rpc(2, "change_traveler", t.id, 1, "claim", "John");
    const before = await rpc(3, "change_traveler", t.id, 2, "claim", "Johnny");
    const assign = (actor: number, n: number) =>
      request.patch("/api/trips", {
        headers: { Authorization: "Bearer fictional-" + actor },
        data: { id: t.id, revision: 3, change: { action: "assign", account: uid(n), id: "Johnny" } },
      });
    expect((await assign(2, 3)).status()).toBe(403);
    expect((await assign(1, 4)).status()).toBe(403);
    await login(p, 1, t.id);
    await manage(p);
    const choose = async () => {
      await button(p, "Link an account").click();
      const d = p.getByRole("dialog");
      await d.getByRole("combobox", { name: "Traveler", exact: true }).selectOption("Johnny");
      const member = d.getByRole("combobox", { name: "Trip member" });
      await expect(member.locator("option")).toHaveCount(4);
      await member.selectOption(uid(2));
      const review = d.locator(".link-review");
      for (const text of [email(2), email(3), "Johnny", "John"]) await expect(review).toContainText(text);
    };
    await choose();
    await button(p, "Cancel").click();
    expect((await row(3, t.id)).access.selfId).toBe("Johnny");
    await choose();
    await p.route("**/api/trips", (r) => r.fulfill({ status: 500, json: { error: "Not saved" } }), {
      times: 1,
    });
    await button(p, "Confirm changes").press("Enter");
    await expect(p.getByRole("dialog").getByRole("alert")).toHaveText("Not saved");
    await expect(button(p, "Confirm changes")).toBeFocused();
    const selector = p.getByRole("dialog").getByRole("combobox", { name: "Trip member" });
    await selector.selectOption(uid(1));
    await expect(p.getByRole("dialog").getByRole("alert")).toHaveCount(0);
    await selector.selectOption(uid(2));
    expect((await row(2, t.id)).access.selfId).toBe("John");
    expect((await row(3, t.id)).access.selfId).toBe("Johnny");
    await button(p, "Confirm changes").click();
    await expect(p.getByRole("dialog")).toHaveCount(0);
    await expect(button(p, "Undo")).toBeDisabled();
    expect((await row(2, t.id)).access.selfId).toBe("Johnny");
    expect((await row(3, t.id)).access.selfId).toBeNull();
    expect((await row(3, t.id)).trip).toEqual(before.trip);
    await manage(p);
    await button(p, "Link an account").click();
    await p.getByRole("dialog").locator("select").first().selectOption("Amy");
    await p.getByRole("dialog").locator("select").last().selectOption(uid(3));
    await rpc(2, "change_traveler", t.id, 4, "unlink", "Johnny");
    await button(p, "Link account").click();
    await expect(p.getByRole("dialog").getByRole("alert")).toContainText("changed");
    expect((await row(3, t.id)).access.selfId).toBeNull();
    expect((await row(2, t.id)).access.selfId).toBeNull();
  });

  test("suggests an unlinked name, defers, views, claims, cancels and switches without moving a plan", async ({
    page: p,
  }) => {
    const t = await setup(fixture(), 2);
    const before = await row(2, t.id);
    await login(p, 2, t.id);
    await expect(join(p)).toBeVisible();
    await expect(join(p).locator(".traveler-choices button").first()).toContainText("JohnSuggested");
    await expect(join(p)).not.toContainText("Kai");
    expect(before.access.selfId).toBeNull();
    await button(p, "Decide later").click();
    await expect(join(p)).toHaveCount(0);
    await p.reload();
    await viewer(p).selectOption("Johnny");
    expect((await row(2, t.id)).access.selfId).toBeNull();
    await viewer(p).selectOption({ label: "Manage travelers…" });
    await button(group(p, "John"), "This is me").click();
    await expect(viewer(p)).toHaveValue("John");
    await viewer(p).selectOption("Amy");
    await manage(p);
    await expect(button(group(p, "Kai"), "Unlink account")).toHaveCount(0);
    await expect(button(group(p, "John"), "Delete traveler")).toHaveCount(0);
    await button(group(p, "Johnny"), "This is me").click();
    await button(p, "Cancel").click();
    expect((await row(2, t.id)).access.selfId).toBe("John");
    await button(group(p, "Johnny"), "This is me").click();
    await button(p, "Switch to Johnny").click();
    await expect(viewer(p)).toHaveValue("Johnny");
    await expect(button(p, "Undo")).toBeDisabled();
    const after = await row(2, t.id);
    expect(after.trip).toEqual(before.trip);
    expect(after.access.selfId).toBe("Johnny");
    await manage(p);
    await button(group(p, "Johnny"), "Unlink account").click();
    await button(p.getByRole("dialog"), "Unlink account").click();
    await expect(p.getByRole("dialog")).toHaveCount(0);
    expect((await row(2, t.id)).access.selfId).toBeNull();
  });

  test("refreshes a competing switch without releasing the current link", async ({ page: p }) => {
    const t = await setup(fixture(), 2, 3);
    await login(p, 2, t.id);
    await join(p).locator(".traveler-choices button").first().click();
    await expect(viewer(p)).toHaveValue("John");
    await manage(p);
    await button(group(p, "Johnny"), "This is me").click();
    await row(3, t.id);
    await rpc(3, "change_traveler", t.id, 2, "claim", "Johnny");
    await button(p, "Switch to Johnny").click();
    await expect(p.getByRole("dialog").getByRole("alert")).toContainText("changed");
    await expect(group(p, "Johnny")).toContainText("Account linked");
    await expect(group(p, "John")).toContainText("Your account");
    expect((await row(2, t.id)).access.selfId).toBe("John");
  });

  test("a new traveler joins once and keeps their name through a failed save", async ({ page: p }) => {
    const t = await setup(fixture(), 2);
    await login(p, 2, t.id);
    await button(p, "I’m a new traveler").click();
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
    const after = await row(2, t.id);
    expect(after.trip.travelers.filter((a: { name: string }) => a.name === "River")).toHaveLength(1);
    expect(after.access.selfId).toBe(after.trip.travelers.at(-1).id);
  });

  test("a helper can delete an unlinked traveler, while a solo owner can still manage people", async ({
    page: p,
  }) => {
    const t = await setup(fixture(["Amy"]), 2);
    await login(p, 2, t.id);
    await button(p, "I’m just helping plan").click();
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
    const result = await row(2, t.id);
    expect(result.trip.travelers).toHaveLength(1);
    expect(result.access.selfId).toBeNull();
    expect(result.role).toBe("editor");
    await login(p, 1, t.id);
    await manage(p);
    await expect(group(p, "Kai")).toContainText("Your account");
  });

  test("auto-joins with no available profiles and keeps public groups anonymous through revocation", async ({
    page: p,
  }) => {
    const solo = await setup(fixture([]), 2);
    await login(p, 2, solo.id);
    await expect(p.locator(".save-state")).toHaveText("Saved");
    await expect(join(p)).toHaveCount(0);
    await manage(p);
    await expect(group(p, "John")).toContainText("Your account");
    expect((await row(2, solo.id)).trip.travelers).toHaveLength(2);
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
    // Set up first. A route added just before the save can miss it, and the server then saves it.
    await p.route("**/api/trips", (route) => route.fulfill({ status: 503, json: { error: "Save failed" } }), {
      times: 1,
    });
    await login(p, 2, t.id);
    await expect(join(p)).toBeVisible();
    await p.keyboard.press("Escape");
    await expect(join(p)).toHaveCount(0);
    await p.reload();
    await expect(p.locator(".save-state")).toHaveText("Saved");
    await expect(join(p)).toHaveCount(0);
    await button(p, "Retry saving choice").click();
    await expect(button(p, "Retry saving choice")).toHaveCount(0);
    expect((await row(2, t.id)).access).toMatchObject({ prompt: false, selfId: null });
    await manage(p);
    await button(group(p, "John"), "This is me").click();
    await expect(viewer(p)).toHaveValue("John");
  });

  test("owners can unlink or revoke an editor, and a linked name cannot be created twice", async ({
    page: p,
  }) => {
    const t = await setup(fixture(), 2, 3);
    await row(3, t.id);
    await rpc(3, "change_traveler", t.id, 1, "claim", "John");
    await login(p, 2, t.id);
    await button(p, "I’m a new traveler").click();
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
    const editor = await row(3, t.id);
    expect(editor.access.selfId).toBeNull();
    expect(editor.role).toBe("editor");
    await rpc(3, "change_traveler", t.id, editor.revision, "claim", "John");
    await p.reload();
    await expect(p.locator(".save-state")).toHaveText("Saved");
    await button(p, "Share trip").click();
    await button(p, "Remove " + email(3)).click();
    await expect(p.getByText(/Editor access removed/)).toBeVisible();
    await p.keyboard.press("Escape");
    await manage(p);
    await expect(button(group(p, "John"), "This is me")).toBeVisible();
    expect(await row(3, t.id)).toBeUndefined();
  });

  test("API rejects unauthorized, stale, malformed and unconfirmed changes and merges unrelated editor work", async ({
    request,
  }) => {
    const t = await setup(fixture(), 2);
    const base = await row(2, t.id);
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

test(
  "creator, retries and concurrent identical names stay distinct with a split and confirmed stays",
  { tag: "@rules" },
  async () => {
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
  },
);

test(
  "migration keeps prior dismissals, deliberate unlinks and active associations unchanged",
  { tag: "@rules" },
  async () => {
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
      const migrated = (await old.rpc(2, "load_trips")).find((r: { trip: Trip }) => r.trip.id === linked.id);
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
  },
);

test(
  "owner correction is atomic and limited to accepted accounts and this trip",
  { tag: "@rules" },
  async () => {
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
  },
);

test(
  "uses a saved preference for new links, keeps a legacy roster, and rejects blank names",
  { tag: "@rules" },
  async () => {
    await expect(rpc(4, "save_name", " \t ", "", "", "0")).rejects.toThrow(/only name/);
    await rpc(4, "save_name", "Alex", "Morgan", "Lex", 0);
    const trip = await setup(fixture([]), 4);
    const joined = await row(4, trip.id);
    const guest = joined.trip.travelers[1];
    expect(guest).toMatchObject({ id: joined.access.selfId, name: "Lex" });
    const { id, title, destination, timeZone, startDate, endDate } = trip;
    const old = decodeTrip({
      id,
      title,
      destination,
      timeZone,
      startDate,
      endDate,
      items: [],
      travelers: [guest],
    });
    expect(old.travelers).toEqual([guest]);
    const owned = await rpc(4, "save_trip", copyTrip(sampleTrip), null);
    expect(owned.trip.travelers).toMatchObject([{ id: owned.access.selfId, name: "Lex" }]);
  },
);
