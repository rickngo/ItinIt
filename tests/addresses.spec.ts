import { expect, type Page } from "@playwright/test";
import { placeAt } from "../lib/address";
import { sampleTrip } from "../lib/sampleTrip";
import { account, copyTrip, open, signIn, test, tripId } from "./app";
import { email, fixtureUrl, rpc } from "./cloudFixture";

const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name, exact: true });
const section = (page: Page, name: string) =>
  page.getByRole("navigation", { name: "Trip sections" }).getByRole("button", { name });
const current = (page: Page, name: string) =>
  expect(section(page, name)).toHaveAttribute("aria-current", "page");
const heading = (page: Page, name: string) => page.getByRole("heading", { level: 1, name });
const at = (page: Page, rest = "", id = tripId(page)) => expect(page).toHaveURL("/trips/" + id + rest);

/** A second trip for the same person. */
async function another(page: Page, title: string) {
  const trip = { ...copyTrip(sampleTrip), title };
  await rpc(account(page), "save_trip", trip, null);
  return trip.id;
}

test("an address names a trip and one of its sections", { tag: "@rules" }, () => {
  expect(placeAt("/trips/a%2Fb/stays")).toEqual({ trip: "a/b", section: "hotel" });
  expect(placeAt("/trips/x/")).toEqual({ trip: "x", section: "agenda" });
  for (const path of ["/", "/trips/", "/trips/x/money", "/trips/%E0/stays", "/share/x"])
    expect(placeAt(path)).toBeUndefined();
});

test("each section keeps its address through a refresh, Back and Forward", async ({ page }) => {
  await open(page);
  await at(page);
  await section(page, "Activities").click();
  await at(page, "/activities");
  await expect(page).toHaveTitle("Kyoto in Spring · Activities · ItinIt");
  await section(page, "Stays").click();
  await at(page, "/stays");
  await page.reload();
  await current(page, "Stays");
  await page.goBack();
  await current(page, "Activities");
  await page.goBack();
  await current(page, "Itinerary");
  await page.goForward();
  await current(page, "Activities");
  await at(page, "/activities");
  await page.goto("/trips/" + tripId(page) + "/transport");
  await current(page, "Transport");
});

test("changing sections loads nothing", async ({ page }) => {
  await open(page);
  await expect(button(page, "Edit trip")).toBeVisible();
  await page.waitForLoadState("networkidle");
  const asked: string[] = [];
  // The browser looks at the tab's icon again by itself.
  page.on("request", (request) => request.url().includes("/icon.svg") || asked.push(request.url()));
  for (const name of ["Activities", "Stays", "Transport", "Itinerary"]) {
    await section(page, name).click();
    await current(page, name);
  }
  await page.goBack();
  await current(page, "Transport");
  expect(asked).toEqual([]);
});

test("the plain address opens the last trip, and Back returns to the one before", async ({ page }) => {
  await open(page);
  await expect(heading(page, "Kyoto in Spring")).toBeVisible();
  const id = await another(page, "Lisbon");
  await page.goto("/trips/" + id + "/stays");
  await expect(heading(page, "Lisbon")).toBeVisible();
  await current(page, "Stays");
  await page.goto("/");
  await at(page, "", id);
  await button(page, /My trips/).click();
  await page.getByRole("dialog").getByRole("button", { name: "Kyoto in Spring" }).click();
  await at(page);
  await page.goBack();
  await expect(heading(page, "Lisbon")).toBeVisible();
  await at(page, "", id);
});

test("Back keeps unsaved work and never reaches behind a form", async ({ page }) => {
  await open(page);
  await section(page, "Activities").click();
  await section(page, "Itinerary").click();
  await page.locator(".ag-event-title").filter({ hasText: "Morning coffee" }).click();
  await page.locator(".visit-panel:visible").getByLabel("Visit notes").fill("By the window");
  await page.goBack();
  await current(page, "Activities");
  await button(page, "Resume").click();
  await expect(page.locator(".visit-panel:visible").getByLabel("Visit notes")).toHaveValue("By the window");
  await page.locator(".visit-panel:visible").getByRole("button", { name: "Cancel" }).click();

  await section(page, "Stays").click();
  await button(page, "Edit trip").click();
  const form = page.getByRole("dialog", { name: "Edit trip" });
  await form.getByLabel("Trip name").fill("Kyoto again");
  await page.goBack();
  await expect(form.getByLabel("Trip name")).toHaveValue("Kyoto again");
  await at(page, "/stays");
  await form.getByRole("button", { name: "Close" }).click();
  await button(page, /My trips/).click();
  await page.goBack();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await current(page, "Stays");
});

test("a trip that isn't shared says so, and opens as soon as it is", async ({ page }) => {
  await open(page);
  await expect(button(page, "Edit trip")).toBeVisible();
  const owner = account(page) + 500_000;
  const trip = { ...copyTrip(sampleTrip), title: "Olive’s trip" };
  await rpc(owner, "save_trip", trip, null);
  await page.goto("/trips/" + trip.id + "/stays");
  await expect(heading(page, "You can’t open this trip")).toBeVisible();
  await expect(page.getByText(email(account(page)))).toBeVisible();
  await expect(page.getByText("Olive’s trip")).toHaveCount(0);
  await button(page, "Open my trips").click();
  await at(page);
  await page.goto("/trips/" + trip.id + "/stays");
  await expect(heading(page, "You can’t open this trip")).toBeVisible();
  await rpc(owner, "invite_editor", trip.id, email(account(page)));
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(heading(page, "Olive’s trip")).toBeVisible();
  await at(page, "/stays", trip.id);
});

test("Back passes over a trip that was deleted", async ({ page }) => {
  await open(page);
  await expect(button(page, "Edit trip")).toBeVisible();
  const id = await another(page, "Lisbon");
  await page.goto("/trips/" + id);
  await button(page, /My trips/).click();
  await page.getByRole("dialog").getByRole("button", { name: "Kyoto in Spring" }).click();
  await rpc(account(page), "delete_trip", id);
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await button(page, /My trips/).click();
  await expect(page.getByRole("dialog").getByText("Lisbon")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await page.goBack();
  await expect(page.getByText("no longer shared with you")).toBeVisible();
  await at(page);
});

test("signing in returns to the address that was opened", async ({ page }) => {
  const n = account(page);
  const trip = copyTrip(sampleTrip);
  await rpc(n, "save_trip", trip, null);
  // Google is out of reach here, so it "returns" to the plain address with a session.
  await page.route(fixtureUrl + "/auth/v1/authorize**", (route) => route.abort());
  await page.goto("/trips/" + trip.id + "/stays");
  const leaving = page.waitForRequest(fixtureUrl + "/auth/v1/authorize**");
  await button(page, "Continue with Google").click();
  expect(new URL((await leaving).url()).searchParams.get("redirect_to")).toMatch(/3100\/$/);
  await signIn(page);
  await at(page, "/stays", trip.id);
  await current(page, "Stays");
  await page.goto("/");
  await at(page, "", trip.id);
});

test("signing out leaves the trip's address", async ({ page }) => {
  await open(page);
  await section(page, "Stays").click();
  await button(page, "Account settings").click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(button(page, "Continue with Google")).toBeVisible();
  await expect(page).toHaveURL("/");
});

test.describe("offline", () => {
  test.use({ serviceWorkers: "allow" });
  test("a trip's address opens the copy without a connection", async ({ page, context }) => {
    await open(page);
    await section(page, "Stays").click();
    await expect
      .poll(() =>
        page.evaluate(async () => {
          const cache = await caches.open("itinit-shell-1");
          return !!(await cache.match("/")) && (await cache.keys()).length > 3;
        }),
      )
      .toBe(true);
    await page.waitForTimeout(500);
    await context.setOffline(true);
    await page.reload();
    await expect(page.getByText(/Read-only copy from/)).toBeVisible();
    await context.setOffline(false);
    await current(page, "Stays");
  });
});
