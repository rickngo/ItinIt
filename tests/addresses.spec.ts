import { expect, type Page } from "@playwright/test";
import { sampleTrip } from "../lib/sampleTrip";
import { account, copyTrip, line, newActivity, open, signIn, test, tripId, visitNotes } from "./app";
import { fixtureUrl, rpc } from "./cloudFixture";
import { createTrip } from "./saving";

const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name, exact: true });
const section = (page: Page, name: string) =>
  page.getByRole("navigation", { name: "Trip sections" }).getByRole("button", { name });
const current = (page: Page, name: string) =>
  expect(section(page, name)).toHaveAttribute("aria-current", "page");
const heading = (page: Page, name: string) => page.getByRole("heading", { level: 1, name });
const at = (page: Page, rest = "", id = tripId(page)) => expect(page).toHaveURL("/trips/" + id + rest);

/** The app asks for everything at the start, and once more when the live connection stands. */
function askedTwice(page: Page) {
  return Promise.all(
    ["load_trips", "activity_interests", "photos"].map((name) => {
      let left = 2;
      return page.waitForEvent(
        "requestfinished",
        (request) => request.url().endsWith("/itinit_" + name) && --left === 0,
      );
    }),
  );
}

test("each section keeps its address through a refresh, Back and Forward, and loads nothing", async ({
  page,
}) => {
  const settled = askedTwice(page);
  await open(page);
  await at(page);
  await expect(button(page, "Edit trip")).toBeEnabled();
  await settled;
  const asked: string[] = [];
  // The browser looks at the tab's icon again by itself.
  page.on("request", (request) => request.url().includes("/icon.svg") || asked.push(request.url()));
  await section(page, "Activities").click();
  await at(page, "/activities");
  await expect(page).toHaveTitle("Kyoto in Spring · Activities · ItinIt");
  await section(page, "Stays").click();
  await current(page, "Stays");
  expect(asked).toEqual([]);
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

test("Back and Forward after a refresh keep the page as it is", async ({ page }) => {
  await open(page);
  await section(page, "Activities").click();
  await current(page, "Activities");
  await page.reload();
  await section(page, "Stays").click();
  await current(page, "Stays");
  const loaded: string[] = [];
  page.on("request", (request) => {
    if (request.isNavigationRequest() || request.url().includes("_rsc")) loaded.push(request.url());
  });
  for (const name of ["Activities", "Itinerary"]) {
    await page.goBack();
    await current(page, name);
  }
  await page.goForward();
  await current(page, "Activities");
  await section(page, "Transport").click();
  await current(page, "Transport");
  await at(page, "/transport");
  await page.waitForLoadState("networkidle");
  expect(loaded).toEqual([]);
});

test("the plain address opens the last trip, and Back returns to the one before unless it is gone", async ({
  page,
}) => {
  await open(page);
  await expect(heading(page, "Kyoto in Spring")).toBeVisible();
  const trip = { ...copyTrip(sampleTrip), title: "Lisbon" };
  await createTrip(account(page), trip);
  const kyoto = async () => {
    await button(page, /My trips/).click();
    await page.getByRole("dialog").getByRole("button", { name: "Kyoto in Spring" }).click();
    await at(page);
  };
  await page.goto("/trips/" + trip.id + "/stays");
  await expect(heading(page, "Lisbon")).toBeVisible();
  await current(page, "Stays");
  await page.goto("/");
  await at(page, "", trip.id);
  await kyoto();
  await page.goBack();
  await expect(heading(page, "Lisbon")).toBeVisible();
  await at(page, "", trip.id);

  await kyoto();
  await rpc(account(page), "delete_trip", trip.id);
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await button(page, /My trips/).click();
  await expect(page.getByRole("dialog").getByText("Lisbon")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await page.goBack();
  await expect(page.getByText("no longer shared with you")).toBeVisible();
  await at(page);
});

test("Back after a refresh opens a trip that isn’t loaded yet, and stays when that fails", async ({
  page,
}) => {
  await open(page);
  const kyoto = tripId(page);
  const lisbon = { ...copyTrip(sampleTrip), title: "Lisbon" };
  await createTrip(account(page), lisbon);
  await page.reload();
  await section(page, "Stays").click();
  await button(page, /My trips/).click();
  await page.getByRole("dialog").getByRole("button", { name: "Lisbon" }).click();
  await expect(heading(page, "Lisbon")).toBeVisible();
  await page.reload();
  await expect(heading(page, "Lisbon")).toBeVisible();
  await page.goBack();
  await expect(heading(page, "Kyoto in Spring")).toBeVisible();
  await at(page, "/stays", kyoto);
  await current(page, "Stays");

  await page.goForward();
  await expect(heading(page, "Lisbon")).toBeVisible();
  await page.reload();
  await expect(heading(page, "Lisbon")).toBeVisible();
  await expect(button(page, "Edit trip")).toBeEnabled();
  await page.route("**/itinit_load_trips", (route) => route.abort());
  await page.goBack();
  await expect(page.getByText("Couldn’t open that trip.")).toBeVisible();
  await expect(heading(page, "Lisbon")).toBeVisible();
  await at(page, "", lisbon.id);
});

test("Back keeps unsaved work and never reaches behind a form", async ({ page }) => {
  await open(page);
  await section(page, "Activities").click();
  await section(page, "Itinerary").click();
  await page.locator(".ag-event-title").filter({ hasText: "Morning coffee" }).click();
  await line(page, "Notes").click();
  const notes = page.getByLabel(visitNotes);
  await notes.fill("By the window");
  await page.goBack();
  await expect(notes).toHaveValue("By the window");
  await page.keyboard.press("Escape");
  await newActivity(page, sampleTrip.startDate);
  await page.locator(".visit-panel:visible").getByLabel("Name").fill("Lantern shop");
  await page.goBack();
  await current(page, "Activities");
  await button(page, "Resume").click();
  await expect(page.locator(".visit-panel:visible").getByLabel("Name")).toHaveValue("Lantern shop");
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

test("signing in returns to the address that was opened", async ({ page }) => {
  const n = account(page);
  const trip = copyTrip(sampleTrip);
  await createTrip(n, trip);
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

test("browsers are told not to show the app inside another site", async ({ request }) => {
  for (const path of ["/", "/share/" + "0".repeat(64)]) {
    const headers = (await request.get(path)).headers();
    expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(headers["x-content-type-options"]).toBe("nosniff");
  }
});

test("a sent link shows ItinIt’s picture and nothing about the trip", async ({ request }) => {
  for (const path of [
    "/",
    "/trips/" + "0".repeat(8),
    "/invite/" + "0".repeat(64),
    "/share/" + "0".repeat(64),
  ]) {
    const page = await (await request.get(path)).text();
    const shown = (name: string) =>
      new RegExp(`<meta property="og:${name}" content="([^"]*)"`).exec(page)?.[1];
    expect(shown("title"), path).toBe("ItinIt");
    expect(shown("url"), path).toBeUndefined();
    const picture = await request.get(new URL(shown("image")!).pathname);
    expect(picture.headers()["content-type"], path).toBe("image/png");
  }
  const home = await (await request.get("/")).text();
  const icon = /<link rel="apple-touch-icon" href="([^"]*)"/.exec(home)![1]!;
  expect((await request.get(icon)).ok()).toBe(true);
});

test("a wrong address says so and leads back to the trips", async ({ page }) => {
  await open(page);
  expect((await page.goto("/nowhere"))!.status()).toBe(404);
  await expect(heading(page, "This page doesn’t exist")).toBeVisible();
  await page.getByRole("link", { name: "Open my trips" }).click();
  await expect(heading(page, "Kyoto in Spring")).toBeVisible();
});
