import { expect, type Page } from "@playwright/test";
import { homeRoute } from "../components/transport/journeyDraft";
import { sampleTrip } from "../lib/sampleTrip";
import { account, chooseLook, copyTrip, loseSignals, open, signIn, test, tripId, viewer } from "./app";
import { database, email, login, rpc, uid } from "./cloudFixture";

const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name, exact: true });
const profile = (page: Page) => page.getByRole("dialog", { name: "Profile" });
const heading = (page: Page, name: string) => page.getByRole("heading", { level: 1, name });

test("the look of the app follows a person to another device", async ({ page, browser }) => {
  await open(page);
  await chooseLook(page, { theme: "Rosewood", mode: "Dark" });
  await expect.poll(() => rpc(account(page), "account_settings")).toMatchObject({ dark: true });
  const other = await browser.newContext({ serviceWorkers: "block" });
  const device = await other.newPage();
  await login(device, account(page), tripId(page));
  await expect(device.locator("html")).toHaveAttribute("data-design", "rosewood");
  await expect(device.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(button(device, "Profile")).toBeVisible();
  // It is kept there too, for the moments before the account loads.
  expect(await device.evaluate(() => localStorage.getItem("itinit.design"))).toBe("rosewood");
  await other.close();
});

test("the last of several quick choices is the one that is kept", async ({ page }) => {
  await open(page);
  await button(page, "Profile").click();
  for (const mode of ["Dark", "Light", "Dark", "Light", "Dark"]) await button(page, mode).click();
  await expect(button(page, "Dark")).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => rpc(account(page), "account_settings")).toMatchObject({ dark: true });
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});

test("the home airport starts new flights", async ({ page }) => {
  await open(page);
  await button(page, "Profile").click();
  await profile(page).getByLabel("Home airport").fill("yv");
  await button(page, "Save changes").click();
  await expect(profile(page).getByRole("alert")).toContainText("three-letter airport code");
  await profile(page).getByLabel("Home airport").fill("yvr");
  await button(page, "Save changes").click();
  await expect(profile(page)).toHaveCount(0);
  await page.reload();

  await button(page, "Add transport").click();
  const form = page.getByRole("dialog", { name: "Add transport" });
  const mode = form.getByLabel("Transport mode");
  await mode.selectOption({ label: "Flight" });
  await expect(form.getByLabel("From airport")).toHaveValue("YVR");
  await expect(form.getByLabel("Departure time zone")).toHaveValue("America/Vancouver");
  // Changing the mode again takes the suggestion back, but never something typed.
  await mode.selectOption({ label: "Train" });
  await expect(form.getByLabel("From", { exact: true })).toHaveValue("");
  await form.getByLabel("From", { exact: true }).fill("Kyoto");
  await mode.selectOption({ label: "Flight" });
  await expect(form.getByLabel("From airport")).toHaveValue("Kyoto");
});

test("a second flight goes home", { tag: "@rules" }, () => {
  const trip = copyTrip(sampleTrip);
  expect(homeRoute(trip)).toEqual({ from: "", to: "" });
  expect(homeRoute(trip, "YEG")).toEqual({ from: "YEG", to: "" });
  const flight = { id: "f", tripId: trip.id, revision: 1, name: "Flight", subcategory: "Flight" };
  trip.activities.push({ ...flight, kind: "transport", regionId: null });
  const leg = (id: string, from: string, to: string) => ({
    id,
    pending: { activityId: "f", route: { from, to }, date: "2027-04-05", arrivalDate: "2027-04-05" },
  });
  const journeys = (...legs: object[]) =>
    ({ ...trip, journeys: [{ id: "j", tripId: trip.id, revision: 1, legs }] }) as unknown as typeof trip;
  expect(homeRoute(journeys(leg("a", "YEG", "HND")), "YEG")).toEqual({ from: "", to: "YEG" });
  expect(homeRoute(journeys(leg("a", "YEG", "HND"), leg("b", "HND", "YEG")), "YEG")).toEqual({
    from: "",
    to: "",
  });
});

test("deleting an account hands shared trips over and erases the rest", { tag: "@rules" }, async () => {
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

test("choosing who takes over a trip, then deleting the account", async ({ page, browser }) => {
  await loseSignals(page);
  await open(page);
  await expect(button(page, "Edit trip")).toBeVisible();
  const owner = account(page);
  await rpc(owner, "save_trip", { ...copyTrip(sampleTrip), title: "Only mine" }, null);
  const [first, second] = [owner + 600_000, owner + 700_000];
  for (const n of [first, second]) {
    await rpc(owner, "invite_editor", tripId(page), email(n));
    await rpc(n, "load_trips");
  }
  await page.reload();
  await button(page, "Profile").click();
  await button(page, "Delete account").click();
  const dialog = page.getByRole("dialog", { name: "Delete account?" });
  await expect(dialog.getByRole("listitem")).toHaveText(["Only mine"]);
  await dialog.getByLabel("New owner of Kyoto in Spring").selectOption(uid(second));

  // The chosen person leaves just before.
  await rpc(second, "leave_trip", tripId(page));
  await button(page, "Delete permanently").click();
  await expect(dialog.getByRole("alert")).toContainText("joined or left");
  await expect(dialog.getByLabel("New owner of Kyoto in Spring")).toHaveValue(uid(first));
  await button(page, "Delete permanently").click();
  await expect(button(page, "Continue with Google")).toBeVisible();
  await expect(page).toHaveURL("/");
  expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => /itinit|^sb-/.test(k)))).toEqual(
    [],
  );

  const context = await browser.newContext({ serviceWorkers: "block" });
  const friend = await context.newPage();
  await login(friend, first, tripId(page));
  await expect(heading(friend, "Kyoto in Spring")).toBeVisible();
  await expect(button(friend, "Share trip")).toBeVisible();
  await context.close();
});

test("someone without trips can open their profile", async ({ page }) => {
  await signIn(page);
  await button(page, "Profile").click();
  await profile(page).getByLabel("Preferred display name").fill("Sam");
  await button(page, "Save changes").click();
  await expect(profile(page)).toHaveCount(0);
  await expect.poll(async () => (await rpc(account(page), "account_name")).name).toBe("Sam");
});

/** A picture with a blue middle and red ends, as a file somebody would choose. */
async function picture(page: Page, middle = "#0000ff") {
  const url = await page.evaluate((middle) => {
    const canvas = document.createElement("canvas");
    canvas.width = 900;
    canvas.height = 300;
    const context = canvas.getContext("2d")!;
    context.fillStyle = "#ff0000";
    context.fillRect(0, 0, 900, 300);
    context.fillStyle = middle;
    context.fillRect(300, 0, 300, 300);
    return canvas.toDataURL("image/png");
  }, middle);
  return { name: "me.png", mimeType: "image/png", buffer: Buffer.from(url.split(",")[1]!, "base64") };
}

test("a profile photo is cropped, kept and shown to friends", async ({ page, browser }) => {
  await open(page);
  const header = button(page, "Profile");
  await expect(header).toHaveText("A");
  const friend = account(page) + 600_000;
  await rpc(account(page), "invite_editor", tripId(page), email(friend));
  await rpc(friend, "load_trips");
  const context = await browser.newContext({
    serviceWorkers: "block",
    viewport: { width: 1440, height: 900 },
  });
  const other = await context.newPage();
  await login(other, friend, tripId(page));
  await expect(button(other, "Profile")).toBeVisible();

  await header.click();
  const before = await profile(page).boundingBox();
  const file = profile(page).locator("input[type=file]");
  await file.setInputFiles({ name: "notes.png", mimeType: "image/png", buffer: Buffer.from("no picture") });
  await expect(profile(page).getByRole("alert")).toContainText("couldn’t be opened");
  await file.setInputFiles(await picture(page));
  await expect(button(page, "Change photo")).toBeVisible();
  await expect(profile(page).getByRole("alert")).toHaveCount(0);
  // The added Remove button moves nothing.
  expect(await profile(page).boundingBox()).toEqual(before);
  // Nothing is kept until it is saved.
  await profile(page).getByRole("button", { name: "Cancel" }).click();
  await expect(header.locator("img")).toHaveCount(0);

  await header.click();
  await file.setInputFiles(await picture(page));
  await button(page, "Save changes").click();
  await expect(profile(page)).toHaveCount(0);
  const shown = header.locator("img");
  await expect(shown).toBeVisible();
  const look = await shown.evaluate((img: HTMLImageElement) => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 192;
    const context = canvas.getContext("2d")!;
    context.drawImage(img, 0, 0);
    return {
      size: [img.naturalWidth, img.naturalHeight],
      corner: [...context.getImageData(4, 4, 1, 1).data],
    };
  });
  expect(look.size).toEqual([192, 192]);
  expect(look.corner[2]).toBeGreaterThan(200);
  expect(look.corner[0]).toBeLessThan(60);

  // The friend's open page hears about it.
  await viewer(other).click();
  await expect(other.locator(".pill-choices:visible img")).toHaveCount(1);
  await other.keyboard.press("Escape");
  await button(other, "Manage travelers").click();
  await expect(other.locator(".traveler-row img")).toHaveCount(1);
  await expect(button(other, "Profile").locator("img")).toHaveCount(0);

  await page.reload();
  await expect(shown).toBeVisible();
  await header.click();
  await button(page, "Remove photo").click();
  await expect(button(page, "Add photo")).toBeFocused();
  await button(page, "Save changes").click();
  await expect(header).toHaveText("A");
  await expect(other.locator(".traveler-row img")).toHaveCount(0);
  await context.close();
});

test("only people on a shared trip can load a photo", { tag: "@rules" }, async () => {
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
