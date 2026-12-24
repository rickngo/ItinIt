import { type Browser, expect, type Page } from "@playwright/test";
import { account, open, read, signIn, test as base, tripId, viewAs } from "./app";
import { email, fixtureUrl, login, rpc } from "./cloudFixture";
import { lisbon, plan } from "./trips";

// The second person plans in a separate browser, as a friend would.
const test = base.extend<{ friend: Page }>({
  friend: async ({ browser }: { browser: Browser }, use) => {
    const context = await browser.newContext({ serviceWorkers: "block" });
    await use(await context.newPage());
    await context.close();
  },
});
const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name, exact: true });
const visit = (page: Page, name: string) =>
  page.locator(".ag-scroll").getByRole("button", { name: new RegExp("^" + name + ",") });
const heading = (page: Page, name: string) => page.getByRole("heading", { level: 1, name });

test("a flight abroad with a connection and an overnight leg", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "Transport", exact: true }).click();
  await page.getByRole("button", { name: "Add transport", exact: true }).click();
  const form = page.getByRole("dialog");
  for (const [i, [from, to, day, departure, arrivalDay, arrival]] of [
    ["HND", "LAX", "2027-04-07", "00:30", "2027-04-06", "18:30"],
    ["LAX", "JFK", "2027-04-06", "22:30", "2027-04-07", "06:45"],
  ].entries()) {
    if (i) await form.getByRole("button", { name: "Add connection" }).click();
    const leg = form.getByRole("group", { name: "Part " + (i + 1) });
    await leg.getByLabel("Transport mode").selectOption({ label: "Flight" });
    await leg.getByLabel("From airport").fill(from);
    await leg.getByLabel("To airport").fill(to);
    await leg.getByLabel("Departure date").fill(day);
    await leg.getByLabel("Departure time", { exact: true }).fill(departure);
    await leg.getByLabel("Arrival date").fill(arrivalDay);
    await leg.getByLabel("Arrival time", { exact: true }).fill(arrival);
  }
  await expect(form.locator("footer")).toContainText("LAX · 4h connection");
  await form.getByRole("button", { name: "Add transport" }).click();
  await expect(form).toHaveCount(0);

  await page.getByRole("button", { name: "Itinerary", exact: true }).click();
  await page.reload();
  const tuesday = page.locator('[data-ag-day="2027-04-06"]');
  const wednesday = page.locator('[data-ag-day="2027-04-07"]');
  await expect(tuesday.getByText("Lands at LAX")).toBeVisible();
  await expect(tuesday.getByText("Departs LAX")).toBeVisible();
  await expect(wednesday.getByText("Departs HND")).toBeVisible();
  await expect(wednesday.getByText("Lands at JFK")).toBeVisible();
  await expect(page.getByText("Tokyo → Los Angeles time")).toBeVisible();
  await expect(page.getByText("Los Angeles → New York time")).toBeVisible();
  // Everything after the landing reads the new clock and keeps its hour.
  await expect(wednesday.getByRole("button", { name: /^Fushimi Inari hike/ })).toHaveAccessibleName(
    /8:00–10:00 AM.*New York time/,
  );
  await tuesday.getByText("Lands at LAX").click();
  await expect(form.getByText("Departs · Apr 7 · 12:30 AM · Tokyo time")).toBeVisible();
  await expect(form.getByText("Arrives · Apr 6 · 6:30 PM · Los Angeles time")).toBeVisible();
});

test("two people edit one trip at once, clash, and both keep their work", async ({ page, friend }) => {
  await open(page);
  const n = account(page) + 500_000;
  await rpc(account(page), "invite_editor", tripId(page), email(n));
  await login(friend, n, tripId(page));
  await expect(heading(friend, "Kyoto in Spring")).toBeVisible();
  const field = (p: Page, name: string) => p.locator(".visit-panel:visible").getByLabel(name);
  // A change shows on the other screen by itself.
  await visit(page, "Morning coffee").click();
  await field(page, "Start time").fill("07:30");
  await button(page, "Save changes").click();
  await expect(visit(friend, "Morning coffee")).toHaveAccessibleName(/7:30/);

  await visit(friend, "Morning coffee").click();
  await field(friend, "Visit notes").fill("By the window");
  await visit(page, "Morning coffee").click();
  await field(page, "Start time").fill("06:30");
  await button(page, "Save changes").click();
  await visit(page, "Kiyomizu-dera").click();
  await field(page, "Visit notes").fill("From the owner");
  await button(page, "Save changes").click();
  await expect(visit(friend, "Morning coffee")).toHaveAccessibleName(/6:30/);
  await button(friend, "Save changes").click();
  const clash = friend.getByRole("dialog", { name: "Someone else changed this too" });
  await expect(clash).toContainText("6:30");
  await clash.getByRole("button", { name: "Keep mine" }).click();
  await expect(clash).toHaveCount(0);
  await expect(visit(page, "Morning coffee")).toHaveAccessibleName(/7:30/);
  const notes = (await read(page)).visits.map((v) => v.notes);
  expect(notes).toEqual(expect.arrayContaining(["By the window", "From the owner"]));
});

test("a friend joins by link and plans, a visitor reads the view link, and both end when the owner says", async ({
  page,
  friend,
  browser,
}) => {
  await open(page);
  await button(page, "Share trip").click();
  const share = page.getByRole("dialog", { name: "Share trip" });
  const link = async (name: string) => {
    const section = share.getByRole("region", { name });
    await section.getByRole("button", { name: "Create link" }).click();
    await expect(section.getByRole("textbox")).not.toHaveValue("");
    return section.getByRole("textbox").inputValue();
  };
  const invitation = await link("Invite link");
  // Google is out of reach here, so it "returns" to the plain address with a session.
  await friend.route(fixtureUrl + "/auth/v1/authorize**", (route) => route.abort());
  const answer = (await friend.goto(invitation))!;
  // The address is the invitation, so no other site or search engine learns it.
  expect(answer.headers()).toMatchObject({
    "referrer-policy": "no-referrer",
    "x-robots-tag": "noindex, nofollow",
  });
  await expect(heading(friend, "Join Kyoto in Spring")).toBeVisible();
  const leaving = friend.waitForRequest(fixtureUrl + "/auth/v1/authorize**");
  await button(friend, "Continue with Google").click();
  await leaving;
  await signIn(friend);
  await expect(friend).toHaveURL(invitation);
  await button(friend, "Join trip").click();
  await expect(friend).toHaveURL("/trips/" + tripId(page));
  await button(friend, "Got it").click();
  const joined = share.getByRole("group", { name: email(account(friend)) });
  await expect(joined).toContainText("Joined");
  // The calendar takes no clicks until this is saved.
  await expect(friend.locator(".save-state")).toHaveText("Saved");
  await visit(friend, "Morning coffee").click();
  await friend.locator(".visit-panel:visible").getByLabel("Visit notes").fill("From a friend");
  await button(friend, "Save changes").click();
  await expect.poll(async () => JSON.stringify(await read(page))).toContain("From a friend");

  const address = await link("View link");
  const visitor = await (await browser.newContext()).newPage();
  expect((await visitor.goto(address))!.status()).toBe(200);
  await expect(visitor.getByText("Morning coffee", { exact: true })).toBeVisible();
  await expect(visitor.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  await expect(visitor.locator("body")).not.toContainText(/From a friend|Alex/);
  await share.getByRole("region", { name: "View link" }).getByRole("button", { name: "Turn off" }).click();
  await expect(page.getByText("View link turned off.")).toBeVisible();
  expect((await visitor.reload())!.status()).toBe(404);
  await visitor.context().close();
  await share.getByRole("button", { name: "Remove " + email(account(friend)) }).click();
  await expect(heading(friend, "No trips yet")).toBeVisible();
});

test("two groups plan separately, see each side, and come back together", async ({ page }) => {
  const day = "2027-05-05";
  let trip = plan(lisbon("Lisbon with friends", 2), "Tile museum", day, "10:00");
  trip = plan(trip, "Riverside walk", day, "10:00");
  await open(page, plan(trip, "Lunch together", day, "11:30"));
  await button(page, "Plan separately").click();
  const editor = page.getByRole("dialog", { name: "Plan separately", exact: true });
  await editor.getByLabel("Start time").fill("10:00");
  await editor.getByLabel("End time").fill("11:00");
  for (const name of ["Maya", "Jonah"]) {
    await editor.getByLabel("Traveler name").fill(name);
    await editor.getByRole("button", { name: "Add traveler" }).click();
  }
  await editor.getByText("Customize", { exact: true }).click();
  await editor.getByLabel(/^Tile museum/).selectOption({ label: "Take into this plan" });
  await editor.getByRole("button", { name: "Maya", exact: true }).click();
  await editor.getByRole("button", { name: "Plan separately", exact: true }).click();
  await expect(editor).toHaveCount(0);
  await expect(visit(page, "Tile museum")).toBeVisible();
  await expect(visit(page, "Riverside walk")).toHaveCount(0);
  await viewAs(page, "Jonah");
  await expect(visit(page, "Riverside walk")).toBeVisible();
  await expect(visit(page, "Tile museum")).toHaveCount(0);
  await expect(visit(page, "Lunch together")).toBeVisible();

  const header = page.getByRole("button", { name: /^Separate plans for/ }).first();
  await header.click();
  await button(page, "Edit plans").click();
  await button(page, "End separate plans").click();
  const end = page.getByRole("dialog", { name: "End separate plans?" });
  await end.getByRole("button", { name: "End separate plans" }).click();
  await button(page, "Keep overlap").click();
  await expect(end).toHaveCount(0);
  await page.reload();
  for (const name of ["Tile museum", "Riverside walk", "Lunch together"])
    await expect(visit(page, name)).toBeVisible();
  await expect(header).toHaveCount(0);
});
