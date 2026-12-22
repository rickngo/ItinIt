import { test as base, expect, type Browser, type Page } from "@playwright/test";
import { account, copyTrip, loseSignals, open, read, row, signIn, tripId, write } from "./app";
import { database, email, fixtureUrl, login, rpc, session, uid } from "./cloudFixture";
import { sampleTrip } from "../lib/sampleTrip";
import { applyItem } from "../lib/planning";
import { agendaItems, type Trip } from "../lib/model";

const button = (p: Page, name: string | RegExp) => p.getByRole("button", { name, exact: true });
const visit = (p: Page, name: string) =>
  p.locator(".ag-scroll").getByRole("button", { name: new RegExp("^" + name + ",") });
const heading = (p: Page, name: string) => p.getByRole("heading", { level: 1, name });
const status = (p: Page) => p.locator(".save-state");
const notes = (p: Page) => p.locator(".visit-panel:visible").getByLabel("Visit notes");

let next = 0;
const person = () => 500_000 + base.info().workerIndex * 1000 + ++next;

// The second person plans in a separate browser, as a friend would.
const test = base.extend<{ friend: Page }>({
  friend: async ({ browser }: { browser: Browser }, use) => {
    const context = await browser.newContext({ serviceWorkers: "block" });
    await use(await context.newPage());
    await context.close();
  },
});

async function invite(owner: Page, friend: Page, n = person()) {
  await rpc(account(owner), "invite_editor", tripId(owner), email(n));
  await login(friend, n, tripId(owner));
  await expect(heading(friend, "Kyoto in Spring")).toBeVisible();
  const dismiss = friend.getByRole("button", { name: "Decide later" });
  await dismiss.click({ timeout: 1000 }).catch(() => {});
  await expect(status(friend)).toHaveText("Saved");
  return n;
}

const find = (trip: Trip, title: string) =>
  agendaItems(trip).find((i) => i.title === title && i.kind === "visit")!;
const edited = (trip: Trip, title: string, change: object) =>
  applyItem(trip, { ...find(trip, title), ...change });
const renamed = (trip: Trip, from: string, to: string): Trip => ({
  ...trip,
  activities: trip.activities.map((a) => (a.name === from ? { ...a, name: to } : a)),
});

test.describe("starting", () => {
  test("a visitor sees only the sign-in screen, and a new account starts empty", async ({ page, friend }) => {
    await friend.goto("/");
    await expect(button(friend, "Continue with Google")).toBeVisible();
    await expect(friend.getByText(/Kyoto/)).toHaveCount(0);

    await signIn(page);
    await expect(heading(page, "No trips yet")).toBeVisible();
    await expect(page.getByText(email(account(page)))).toBeVisible();
    await button(page, "Create trip").click();
    const form = page.getByRole("dialog", { name: "Create a trip" });
    await form.getByLabel("Trip name").fill("Lisbon weekend");
    await form.getByLabel("Destination", { exact: true }).fill("Lisbon");
    await form.getByLabel("Start date").fill("2027-05-01");
    await form.getByLabel("End date").fill("2027-05-03");
    await form.locator("footer .primary").click();
    await expect(heading(page, "Lisbon weekend")).toBeVisible();
    await page.reload();
    await expect(heading(page, "Lisbon weekend")).toBeVisible();
    expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => /trips/.test(k)))).toEqual([]);
  });

  test("beta fills in a separate sample trip each time", async ({ page }) => {
    await signIn(page);
    for (let i = 0; i < 2; i++) {
      if (i) await button(page, /My trips/).click();
      await button(page, "Create trip").click();
      await button(page, "Use sample trip").click();
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await expect(visit(page, "Morning coffee")).toBeVisible();
    }
    expect(await rpc(account(page), "load_trips")).toHaveLength(2);
    await button(page, "Edit trip").click();
    await expect(button(page, "Use sample trip")).toHaveCount(0);
  });

  test("an invitation reaches somebody waiting on the empty page", async ({ page, friend }) => {
    await open(page);
    await signIn(friend);
    await expect(heading(friend, "No trips yet")).toBeVisible();
    await rpc(account(page), "invite_editor", tripId(page), email(account(friend)));
    await friend.evaluate(() => window.dispatchEvent(new Event("focus")));
    await button(friend, "Open Kyoto in Spring").click();
    await expect(heading(friend, "Kyoto in Spring")).toBeVisible();
  });

  test("an invitation during planning is announced without moving the calendar", async ({ page, friend }) => {
    await open(page);
    await open(friend, { ...sampleTrip, title: "Lisbon weekend" });
    const calendar = friend.locator(".ag-scroll");
    await expect(visit(friend, "Morning coffee")).toBeVisible();
    const before = await calendar.boundingBox();
    await rpc(account(page), "invite_editor", tripId(page), email(account(friend)));
    await friend.evaluate(() => window.dispatchEvent(new Event("focus")));
    await expect(friend.getByText("“Kyoto in Spring” is now in My trips")).toBeVisible();
    expect(await calendar.boundingBox()).toEqual(before);
  });

  test("a failed load says so and can be retried", async ({ page }) => {
    await page.route(
      "**/rpc/itinit_load_trips",
      (route) => route.fulfill({ status: 500, json: { message: "Down" } }),
      { times: 1 },
    );
    await open(page);
    await expect(heading(page, "Your trips didn’t load")).toBeVisible();
    await button(page, "Try again").click();
    await expect(heading(page, "Kyoto in Spring")).toBeVisible();
  });
});

test.describe("sharing", () => {
  test("gives the owner a message to pass on and shows who has joined", async ({ page, friend, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await open(page);
    const n = person();
    await button(page, "Share trip").click();
    const share = page.getByRole("dialog", { name: "Share trip" });
    await share.getByLabel("Editor email address").fill(email(n));
    await share.getByRole("button", { name: "Invite" }).click();
    const invited = share.getByRole("group", { name: email(n) });
    await expect(invited).toContainText("Invited, not joined yet");
    await share.getByRole("button", { name: "Copy message" }).click();
    await expect(share.getByText("Message copied.")).toBeVisible();
    const message = await page.evaluate(() => navigator.clipboard.readText());
    expect(message).toContain("Kyoto in Spring");
    expect(message).toContain("Sign in with Google as " + email(n));
    expect(message).toContain(new URL(page.url()).origin);
    await login(friend, n, tripId(page));
    await expect(heading(friend, "Kyoto in Spring")).toBeVisible();
    await expect(invited).toContainText("Joined");
    await expect(share.getByRole("button", { name: "Copy message" })).toHaveCount(0);
  });

  test("keeps one lasting link until it is reset or turned off", async ({ page, friend }) => {
    await open(page);
    await button(page, "Share trip").click();
    const link = page.getByLabel("View link", { exact: true });
    await button(page, "Create link").click();
    const first = await link.inputValue();
    await page.reload();
    await button(page, "Share trip").click();
    await expect(link).toHaveValue(first);
    await friend.goto(first);
    await expect(heading(friend, "Kyoto in Spring")).toBeVisible();

    await button(page, "Reset link…").click();
    await button(page, "Reset link").click();
    await expect(page.getByText("New link created.")).toBeVisible();
    const second = await link.inputValue();
    expect(second).not.toBe(first);
    expect((await friend.goto(first))!.status()).toBe(404);
    expect((await friend.goto(second))!.status()).toBe(200);
    await button(page, "Turn off").click();
    await expect(button(page, "Create link")).toBeVisible();
    expect((await friend.goto(second))!.status()).toBe(404);
  });

  test("names everyone who loses access before a trip is deleted", async ({ page, friend }) => {
    await open(page);
    const n = await invite(page, friend);
    await rpc(account(page), "invite_editor", tripId(page), "late@example.test");
    await rpc(account(page), "enable_link", tripId(page));
    await button(page, "Edit trip").click();
    await button(page, "Delete trip").click();
    const confirm = page.getByRole("dialog", { name: "Delete trip?" });
    await expect(confirm.getByRole("listitem")).toHaveCount(3);
    await expect(confirm).toContainText(email(n));
    await expect(confirm).toContainText("late@example.test (invited)");
    await expect(confirm).toContainText("Anyone with the view link");
    await expect(confirm.getByRole("button", { name: "Cancel" })).toBeFocused();
    await confirm.getByRole("button", { name: "Delete permanently" }).click();
    await expect(heading(page, "No trips yet")).toBeVisible();
    await expect(heading(friend, "No trips yet")).toBeVisible();
    expect(await row(account(page), tripId(page))).toBeUndefined();
  });

  test("an editor can leave but not delete, and the plans stay", async ({ page, friend }) => {
    await open(page);
    const n = await invite(page, friend);
    const before = await read(page);
    await button(friend, "Edit trip").click();
    await expect(button(friend, "Delete trip")).toHaveCount(0);
    await button(friend, "Leave trip").click();
    await friend
      .getByRole("dialog", { name: "Leave trip?" })
      .getByRole("button", { name: "Leave trip" })
      .click();
    await expect(heading(friend, "No trips yet")).toBeVisible();
    expect((await read(page)).travelers).toEqual(before.travelers);
    await expect(rpc(n, "delete_trip", tripId(page))).rejects.toThrow();
    await expect(rpc(n, "leave_trip", tripId(page))).rejects.toThrow();
  });
});

test.describe("live changes", () => {
  test("two people see each other's changes without reloading", async ({ page, friend }) => {
    await open(page);
    await invite(page, friend);
    const coffee = (p: Page, time: string) =>
      p.locator(".ag-scroll").getByRole("button", { name: new RegExp("^Morning coffee,.*" + time) });
    for (const [from, to, start, time] of [
      [page, friend, "07:30", "7:30"],
      [friend, page, "06:30", "6:30"],
    ] as const) {
      await visit(from, "Morning coffee").press("Enter");
      await from.locator(".visit-panel:visible").getByLabel("Start time").fill(start);
      await button(from, "Save changes").click();
      await expect(coffee(from, time)).toBeVisible();
      await expect(coffee(to, time)).toBeVisible();
    }
  });

  test("a friend's change waits while a trip form is open, and a draft keeps its text", async ({ page }) => {
    await open(page);
    await visit(page, "Morning coffee").press("Enter");
    await notes(page).fill("My coffee");
    await write(page, renamed(await read(page), "Bamboo grove walk", "Bamboo at dawn"));
    // Nothing on the agenda is in use, so the other visit updates beside the draft.
    await expect(visit(page, "Bamboo at dawn")).toBeVisible();
    await expect(notes(page)).toHaveValue("My coffee");
    await button(page, "Save changes").click();
    await expect(status(page)).toHaveText("Saved");
    const both = await read(page);
    expect(find(both, "Morning coffee").notes).toBe("My coffee");
    expect(find(both, "Bamboo at dawn")).toBeTruthy();

    await button(page, "Edit trip").click();
    await write(page, { ...(await read(page)), title: "Kyoto together" });
    await page.waitForTimeout(700);
    await expect(heading(page, "Kyoto in Spring")).toHaveCount(1);
    await page.keyboard.press("Escape");
    await expect(heading(page, "Kyoto together")).toBeVisible();
  });

  test("a change to the same field asks which to keep, with the draft kept", async ({ page }) => {
    await open(page);
    await visit(page, "Morning coffee").press("Enter");
    await notes(page).fill("My coffee");
    const heard = page.waitForResponse("**/rpc/itinit_load_trips");
    await write(page, edited(await read(page), "Morning coffee", { notes: "Their coffee" }));
    await heard;
    await button(page, "Save changes").click();
    await expect(page.getByRole("dialog", { name: "Someone else changed this too" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(notes(page)).toHaveValue("My coffee");
    expect(find(await read(page), "Morning coffee").notes).toBe("Their coffee");
  });

  test("a drag is not redrawn under the pointer", async ({ page }) => {
    await open(page);
    const box = (await visit(page, "Morning coffee").boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + 8);
    await page.mouse.down();
    await write(page, renamed(await read(page), "Bamboo grove walk", "Bamboo at dawn"));
    await page.waitForTimeout(700);
    await expect(visit(page, "Bamboo at dawn")).toHaveCount(0);
    await page.mouse.up();
    await expect(visit(page, "Bamboo at dawn")).toBeVisible();
  });

  test("an open panel without changes follows the plan", async ({ page }) => {
    await open(page);
    await visit(page, "Morning coffee").press("Enter");
    await expect(notes(page)).toBeVisible();
    await page.evaluate(() => (document.activeElement as HTMLElement).blur());
    await write(page, edited(await read(page), "Morning coffee", { notes: "Their coffee" }));
    await expect(notes(page)).toHaveValue("Their coffee");
  });

  test("returning to the page catches up after a lost signal", async ({ page }) => {
    await loseSignals(page);
    await open(page);
    await expect(visit(page, "Morning coffee")).toBeVisible();
    await write(page, renamed(await read(page), "Morning coffee", "Their coffee"));
    await page.waitForTimeout(500);
    await expect(visit(page, "Their coffee")).toHaveCount(0);
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await expect(visit(page, "Their coffee")).toBeVisible();
  });

  test("losing access keeps a draft readable until it is discarded", async ({ page, friend }) => {
    await open(page);
    const n = await invite(page, friend);
    await visit(friend, "Morning coffee").press("Enter");
    await notes(friend).fill("Copy me first");
    await rpc(account(page), "remove_editor", tripId(page), email(n));
    await expect(friend.getByText(/no longer have access to this trip/)).toBeVisible();
    await expect(notes(friend)).toHaveValue("Copy me first");
    expect(await friend.evaluate(() => localStorage.getItem("itinit.offline.v1"))).not.toBeNull();
    await friend.locator(".visit-panel:visible").getByRole("button", { name: "Cancel" }).click();
    await friend
      .getByRole("button", { name: /^Discard/ })
      .click({ timeout: 1500 })
      .catch(() => {});
    await expect(heading(friend, "No trips yet")).toBeVisible();
    expect(await friend.evaluate(() => localStorage.getItem("itinit.offline.v1"))).toBeNull();
  });
});

test("a save reads one trip, and only for its members", { tag: "@rules" }, async () => {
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

test("signals reach current members only, and carry no plans", { tag: "@rules" }, async () => {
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

test.describe("offline", () => {
  test.use({ serviceWorkers: "allow" });

  async function ready(page: Page) {
    await open(page);
    await expect(visit(page, "Morning coffee")).toBeVisible();
    // The page and its scripts are kept in the background.
    await expect
      .poll(() =>
        page.evaluate(async () => {
          const cache = await caches.open("itinit-shell-1");
          return !!(await cache.match("/")) && (await cache.keys()).length > 3;
        }),
      )
      .toBe(true);
    await page.waitForTimeout(500);
  }

  test("reads the last trip without a connection and returns to planning with one", async ({
    page,
    context,
  }) => {
    await ready(page);
    await context.setOffline(true);
    await expect(status(page)).toHaveText("Offline");
    await page.reload();
    await expect(page.getByText(/Read-only copy from/)).toBeVisible();
    await expect(heading(page, "Kyoto in Spring")).toBeVisible();
    for (const name of [/^New/, /^Add/, "Edit trip", "Share trip"])
      await expect(page.getByRole("button", { name })).toHaveCount(0);
    await visit(page, "Morning coffee").click();
    await expect(page.getByRole("dialog", { name: "Morning coffee" })).toContainText("When");
    await expect(page.getByRole("dialog").getByRole("textbox")).toHaveCount(0);
    await page.keyboard.press("Escape");
    await context.setOffline(false);
    await expect(button(page, "Edit trip")).toBeVisible();
  });

  test("opens the copy when the server can't be reached, and keeps nothing after signing out", async ({
    page,
    context,
  }) => {
    await ready(page);
    await context.route(fixtureUrl + "/**", (route) => route.abort());
    await page.reload();
    await expect(page.getByText(/Read-only copy from/)).toBeVisible();
    await context.unroute(fixtureUrl + "/**");
    await page.reload();
    await button(page, "Account settings").click();
    // Signing out reloads the page.
    const reloaded = page.waitForEvent("load");
    await page.getByRole("button", { name: "Sign out" }).click();
    await reloaded;
    await expect(button(page, "Continue with Google")).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem("itinit.offline.v1"))).toBeNull();
    await context.setOffline(true);
    await page.reload();
    await expect(page.getByText(/Kyoto/)).toHaveCount(0);
  });

  test("keeps no trips in the page cache", async ({ page }) => {
    await ready(page);
    const kept = await page.evaluate(async () => {
      const cache = await caches.open("itinit-shell-1");
      const texts = await Promise.all((await cache.matchAll()).map((r) => r.text()));
      return texts.join("");
    });
    expect(kept).not.toContain(session(account(page)).user.email);
    expect(kept).not.toContain("Bamboo grove walk");
  });
});
