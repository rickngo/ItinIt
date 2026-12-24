import { test, expect, type Page, type Locator } from "@playwright/test";
import { copyTrip, row, viewer, viewAs } from "./app";
import { email, login, rpc, uid } from "./cloudFixture";
import { sampleTrip } from "../lib/sampleTrip";
import { addTravelers, deleteTraveler, planSeparately } from "../lib/planning";
import { makeRange, newRow, type Trip } from "../lib/model";

// These tests share accounts 1 to 5, whose names some of them change.
test.describe.configure({ mode: "default" });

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

const button = (p: Page | Locator, name: string) => p.getByRole("button", { name, exact: true });
const group = (p: Page, name: string) => p.getByRole("group", { name, exact: true });
const manage = (p: Page) => button(p, "Manage travelers").click();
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
    await button(p, "Profile").click();
    const first = p.getByLabel("First name"),
      last = p.getByLabel("Last name"),
      preferred = p.getByLabel("Preferred display name");
    await expect(first).toHaveValue("Alex");
    await expect(last).toHaveValue("Morgan");
    await first.fill("   ");
    await expect(button(p, "Save changes")).toBeDisabled();
    await first.fill("Noa");
    await last.clear();
    await preferred.fill("Nori");
    await p.route(
      "**/rpc/itinit_save_name",
      (r) => r.fulfill({ status: 500, json: { code: "XX000", message: "connection slots are reserved" } }),
      { times: 1 },
    );
    await button(p, "Save changes").click();
    const alert = p.getByRole("dialog").getByRole("alert");
    await expect(alert).toHaveText("Something went wrong. Please try again.");
    await rpc(5, "save_name", "Newer", "Morgan", "Sam", 0);
    await button(p, "Save changes").click();
    await expect(alert).toContainText("Newer Morgan (shown as Sam)");
    await expect(preferred).toHaveValue("Nori");
    await button(p, "Save changes").click();
    await expect(viewer(p)).toHaveText("Nori");
    await p.reload();
    await expect(viewer(p)).toHaveText("Nori");
    await expect(p.locator(".joined-trip")).toHaveCount(0);
    await button(p, "Profile").click();
    await expect(last).toHaveValue("");
    await preferred.clear();
    await button(p, "Save changes").click();
    await expect(viewer(p)).toHaveText("Noa");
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
    await viewAs(p, "Johnny");
    expect((await row(2, t.id)).access.selfId).toBeNull();
    await manage(p);
    await button(group(p, "John"), "This is me").click();
    await expect(viewer(p)).toHaveText("John");
    await viewAs(p, "Amy");
    await manage(p);
    await expect(button(group(p, "Kai"), "Unlink account")).toHaveCount(0);
    await expect(button(group(p, "John"), "Delete traveler")).toHaveCount(0);
    await button(group(p, "Johnny"), "This is me").click();
    await button(p, "Cancel").click();
    expect((await row(2, t.id)).access.selfId).toBe("John");
    await button(group(p, "Johnny"), "This is me").click();
    await button(p, "Switch to Johnny").click();
    // The account's own name, told apart from the traveler John.
    await expect(viewer(p)).toHaveText("John P.");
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
    await expect(viewer(p)).toHaveText("John");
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
    await expect(viewer(p)).toHaveText("River");
    await p.reload();
    await expect(viewer(p)).toHaveText("River");
    const after = await row(2, t.id);
    expect(after.trip.travelers.filter((a) => a.name === "River")).toHaveLength(1);
    expect(after.access.selfId).toBe(after.trip.travelers.at(-1)!.id);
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
    await expect(viewer(p)).toHaveText("John");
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
