import { type Browser, expect, type Locator, type Page } from "@playwright/test";
import {
  account,
  change,
  line,
  open,
  read,
  saved,
  signIn,
  test as base,
  tripId,
  viewAs,
  viewer,
  visitNotes,
} from "./app";
import { email, fixtureUrl, invite, login } from "./cloudFixture";
import { makeRange, newRow, validateTrip } from "../lib/model";
import { sampleTrip } from "../lib/sampleTrip";
import { allApart, lisbon, plan } from "./trips";
import { idFor, traveler } from "./ids";

const test = base.extend<{ friend: Page }>({
  friend: async ({ browser }: { browser: Browser }, use) => {
    const context = await browser.newContext({ serviceWorkers: "block" });
    await use(await context.newPage());
    await context.close();
  },
});
const day = (page: Page, date: string) => page.locator(`[data-ag-day="${date}"]`);
const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name, exact: true });
const visit = (page: Page, name: string) =>
  page.locator(".ag-scroll").getByRole("button", { name: new RegExp("^" + name + ",") });
const heading = (page: Page, name: string) => page.getByRole("heading", { level: 1, name });

async function openTrips(page: Page) {
  await page.getByRole("banner").getByRole("button", { name: "My trips" }).click();
}

async function createTrip(page: Page, name: string) {
  await openTrips(page);
  await page.getByRole("dialog").getByRole("button", { name: "Create trip" }).click();
  await page.getByRole("dialog").getByLabel("Trip name").fill(name);
  await page.getByRole("dialog").getByLabel("Destination", { exact: true }).fill("Lisbon, Portugal");
  await page.getByRole("dialog").getByLabel("Start date").fill("2027-05-05");
  await page.getByRole("dialog").getByLabel("End date").fill("2027-05-08");
  await page.getByRole("dialog").getByRole("button", { name: "Next" }).click();
  await page.getByRole("dialog").getByLabel("Main time zone").fill("Europe/Lisbon");
  await page.getByRole("dialog").getByRole("button", { name: "Create trip" }).click();
  await expect(page.getByRole("heading", { name })).toBeVisible();
}

async function dragToTime(page: Page, source: Locator, date: string, hourLabel: string, halfHour = false) {
  const target = day(page, date);
  const tick = page.getByText(hourLabel, { exact: true }).and(page.locator(".ag-tick"));
  await expect(source).toBeVisible();
  await tick.scrollIntoViewIfNeeded();
  await source.hover();
  const sourceBox = (await source.boundingBox())!;
  const draggedBox = (await source.locator("xpath=ancestor-or-self::*[@draggable='true'][1]").boundingBox())!;
  const grabOffset = sourceBox.y + sourceBox.height / 2 - draggedBox.y;
  const targetBox = (await target.boundingBox())!;
  const tickBox = (await tick.boundingBox())!;
  const x = targetBox.x + targetBox.width / 2;
  const y = tickBox.y + (halfHour ? tickBox.height / 2 : 0) + 4 + grabOffset;
  await page.mouse.down();
  await page.mouse.move(sourceBox.x + sourceBox.width / 2 + 8, sourceBox.y + sourceBox.height / 2, {
    steps: 4,
  });
  await page.mouse.move(x, y, { steps: 12 });
  await page.mouse.move(x + 1, y);
  await expect(target.locator(".ag-drop-line")).toHaveText("");
  await expect(target.locator(".ag-feedback b")).toHaveText(
    new RegExp("^" + hourLabel.split(" ")[0] + (halfHour ? ":30" : ":00")),
  );
  await page.mouse.up();
}

test("an idea becomes a plan in one of two trips, moves by drag and keyboard, and stays after a reload", async ({
  page,
}) => {
  const [firstDay, secondDay, thirdDay] = ["2027-05-05", "2027-05-06", "2027-05-07"];
  await open(page);
  await createTrip(page, "Lisbon museums");
  await page.getByRole("button", { name: "New activity", exact: true }).click();
  await page.getByRole("combobox", { name: "Name", exact: true }).fill("Tile museum");
  await expect(page.getByRole("button", { name: "Museum", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.getByRole("button", { name: "More details" }).click();
  await change(page, "Address", { Address: "Rua da Madre de Deus" });
  await page.getByRole("button", { name: "Save activity" }).click();
  await page.locator("aside .idea-card").filter({ hasText: "Tile museum" }).click();
  await change(page, "Type", { "Usual duration (min)": "75" });
  await page.getByRole("button", { name: "Close panel" }).click();

  const idea = page.locator("aside .idea-card").filter({ hasText: "Tile museum" });
  await dragToTime(page, idea, firstDay, "1 PM", true);
  const firstVisit = day(page, firstDay).getByRole("button", {
    name: /Tile museum.*1:30–2:45 PM/,
  });
  await expect(firstVisit).toBeVisible();
  await expect(idea).toBeHidden();
  await page
    .locator("aside summary")
    .filter({ hasText: /^Scheduled/ })
    .click();
  await expect(idea).toBeVisible();

  await dragToTime(page, idea, secondDay, "10 AM");
  const morningVisit = day(page, secondDay).getByRole("button", {
    name: /Tile museum.*10:00–11:15 AM/,
  });
  await expect(morningVisit).toBeVisible();

  await dragToTime(page, firstVisit, secondDay, "2 PM");
  await expect(firstVisit).toHaveCount(0);
  const afternoonVisit = day(page, secondDay).getByRole("button", {
    name: /Tile museum.*2:00–3:15 PM/,
  });
  await expect(afternoonVisit).toBeVisible();

  await afternoonVisit.focus();
  await afternoonVisit.press("Enter");
  await expect(page.getByRole("dialog")).toBeVisible();
  await line(page, "Day and time").press("Enter");
  await page.getByLabel("Day", { exact: true }).fill(thirdDay);
  await page.keyboard.press("Enter");
  await expect(
    day(page, thirdDay).getByRole("button", {
      name: /Tile museum.*2:00–3:15 PM.*Rua da Madre de Deus/,
    }),
  ).toBeVisible();
  await expect(morningVisit).toBeVisible();

  await button(page, "Stays").click();
  await button(page, "Add stay").click();
  const stay = page.locator(".add-window");
  await stay.getByLabel("Name", { exact: true }).fill("Alfama Guesthouse");
  await stay.getByLabel("Check-in").fill(firstDay);
  await stay.getByLabel("Checkout").fill(thirdDay);
  await stay.getByRole("button", { name: "Add stay" }).click();
  await button(page, "Itinerary").click();
  const nights = page.getByRole("button", { name: /^(Check in )?Alfama Guesthouse$/ });
  await expect(nights).toHaveCount(2);
  await nights.first().click();
  await change(page, "Dates", { Checkout: secondDay });
  await expect(nights).toHaveCount(1);

  await createTrip(page, "Another Lisbon trip");
  await expect(page.getByText("Tile museum", { exact: true })).toHaveCount(0);
  await openTrips(page);
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /Lisbon museums/ })
    .click();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Lisbon museums" })).toBeVisible();
  await expect(
    day(page, thirdDay).getByRole("button", {
      name: /Tile museum.*2:00–3:15 PM/,
    }),
  ).toBeVisible();
  await expect(nights).toHaveCount(1);
});

test("a flight abroad with a connection and an overnight leg", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "Transport", exact: true }).click();
  await page.getByRole("button", { name: "Add transport", exact: true }).click();
  await page.getByRole("button", { name: "More details" }).click();
  const form = page.locator(".visit-panel:visible");
  const window = page.locator(".detail-window");
  const done = async () => {
    await window.getByRole("button", { name: "Done" }).click();
    await expect(window).toHaveCount(0);
  };
  for (const [i, [from, to, day, departure, arrivalDay, arrival]] of [
    ["HND", "LAX", "2027-04-07", "00:30", "2027-04-06", "18:30"],
    ["LAX", "JFK", "2027-04-06", "22:30", "2027-04-07", "06:45"],
  ].entries()) {
    if (i) {
      await form.getByRole("button", { name: "Add connection" }).click();
      const leg = form.locator(".leg-card").last();
      await leg.getByLabel("To airport").fill(to);
      await expect(leg.getByLabel("Day", { exact: true })).toHaveValue(day);
      await leg.getByLabel("Depart", { exact: true }).fill(departure);
      await leg.getByLabel("Arrive", { exact: true }).fill(arrival);
      await expect(leg.getByLabel("Arrival day")).toHaveValue(arrivalDay);
    } else {
      await line(page, "Kind of transport").click();
      await window.getByLabel("Mode").selectOption({ label: "Flight" });
      await window.getByLabel("From airport").fill(from);
      await window.getByLabel("To airport").fill(to);
      await done();
      await line(page, "Day and time").click();
      await window.getByLabel("Day", { exact: true }).fill(day);
      await window.getByLabel("Arrives on another day").check();
      await window.getByLabel("Arrival day").fill(arrivalDay);
      await window.getByLabel("Depart", { exact: true }).fill(departure);
      await window.getByLabel("Arrive", { exact: true }).fill(arrival);
      await done();
    }
  }
  await expect(form).toContainText("4h in LAX");
  await form.getByRole("button", { name: "Add to Wednesday" }).click();
  await expect(form).toHaveCount(0);

  await page.getByRole("button", { name: "Itinerary", exact: true }).click();
  await page.reload();
  const tuesday = page.locator('[data-ag-day="2027-04-06"]');
  const again = page.locator('[data-ag-day="2027-04-06@America/Los_Angeles"]');
  const wednesday = page.locator('[data-ag-day="2027-04-07"]');
  await expect(tuesday.getByText("Departs HND")).toBeVisible();
  await expect(again.getByText("Lands at LAX")).toBeVisible();
  await expect(again.getByText("Departs LAX")).toBeVisible();
  await expect(wednesday.getByText("Lands at JFK")).toBeVisible();
  for (const [day, name, title] of [
    [again, "Los Angeles time", "Lands at LAX"],
    [wednesday, "New York time", "Lands at JFK"],
  ] as const) {
    const landing = page.locator(".ag-event", { hasText: title });
    await landing.scrollIntoViewIfNeeded();
    await expect(landing.getByText(name, { exact: true })).toBeInViewport({ ratio: 1 });
    const card = (await landing.boundingBox())!;
    const line = (await day.getByRole("separator", { name }).boundingBox())!;
    const label = (await landing.getByText(name, { exact: true }).boundingBox())!;
    expect(label.y + label.height).toBeLessThanOrEqual(card.y + card.height);
    expect(line.y - card.y - card.height).toBeGreaterThanOrEqual(0);
    expect(line.y - card.y - card.height).toBeLessThanOrEqual(3);
  }
  await expect(wednesday.getByRole("button", { name: /^Fushimi Inari hike/ })).toHaveAccessibleName(
    /8:00–10:00 AM.*New York time/,
  );
  await again.getByText("Lands at LAX").click();
  const landed = form.getByRole("group", { name: "HND → LAX" });
  await expect(landed.getByLabel("Day", { exact: true })).toHaveValue("2027-04-07");
  await expect(landed.getByLabel("Depart", { exact: true })).toHaveValue("00:30");
  await expect(landed.getByLabel("Arrival day")).toHaveValue("2027-04-06");
  await expect(landed.getByLabel("Arrive", { exact: true })).toHaveValue("18:30");
});

test("two people edit one trip at once, clash, and both keep their work", async ({ page, friend }) => {
  await open(page);
  const n = account(page) + 500_000;
  await invite(account(page), tripId(page), n);
  await login(friend, n, tripId(page));
  await expect(heading(friend, "Kyoto in Spring")).toBeVisible();
  await visit(page, "Morning coffee").click();
  await change(page, "Day and time", { "Start time": "07:30" });
  await expect(visit(friend, "Morning coffee")).toHaveAccessibleName(/7:30/);

  await visit(friend, "Morning coffee").click();
  await line(friend, "Notes").click();
  await friend.getByLabel(visitNotes).fill("By the window");
  await visit(page, "Morning coffee").click();
  await change(page, "Day and time", { "Start time": "06:30" });
  await visit(page, "Kiyomizu-dera").click();
  await change(page, "Notes", { [visitNotes]: "From the owner" });
  await saved(page);
  await button(friend, "Done").click();
  const clash = friend.getByRole("dialog", { name: "Someone else changed this too" });
  await expect(clash).toContainText("6:30");
  await clash.getByRole("button", { name: "Keep mine" }).click();
  await expect(clash).toHaveCount(0);
  await expect(visit(page, "Morning coffee")).toHaveAccessibleName(/7:30–8:30/);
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
  await friend.route(fixtureUrl + "/auth/v1/authorize**", (route) => route.abort());
  const answer = (await friend.goto(invitation))!;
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
  const joined = share.getByRole("group").filter({ hasText: email(account(friend)) });
  await expect(joined).toBeVisible();
  await expect(friend.locator(".save-state")).toHaveText("Saved");
  await visit(friend, "Morning coffee").click();
  await change(friend, "Notes", { [visitNotes]: "From a friend" });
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
  await joined.getByRole("button", { name: /^Remove / }).click();
  const ask = page.getByRole("dialog", { name: /^Remove .*\?$/ });
  await ask.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(heading(friend, "No trips yet")).toBeVisible();
  await friend.goto(invitation);
  await expect(heading(friend, "This invite link no longer works")).toBeVisible();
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
  const own = (await visit(page, "Riverside walk").boundingBox())!;
  await header.click();
  const others = page.getByRole("region", { name: /Alex|You|Maya/ }).filter({ hasText: "Tile museum" });
  await expect(others).toBeInViewport();
  await expect(others.locator("button, [draggable=true]")).toHaveCount(0);
  const theirs = (await others.locator(".ag-event").boundingBox())!;
  expect(await visit(page, "Riverside walk").boundingBox()).toEqual(own);
  await visit(page, "Riverside walk").click({ trial: true });
  expect(theirs.y).toBeCloseTo(own.y, 0);
  expect(theirs.x >= own.x + own.width || theirs.x + theirs.width <= own.x).toBe(true);
  await button(page, "Edit separate plans").click();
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

test("on the last day three separate plans open to the left, below their time", async ({ page }) => {
  await open(page, allApart("Maya", "Sam"));
  const header = page.getByRole("button", { name: /^Separate plans for/ });
  await header.scrollIntoViewIfNeeded();
  const train = visit(page, "Train,.*Kansai Airport");
  const own = (await train.boundingBox())!;
  await header.click();
  await train.click({ trial: true });
  for (const name of ["Maya", "Sam"]) {
    const plan = page.getByRole("region", { name, exact: true });
    await expect(plan).toBeInViewport({ ratio: 1 });
    await expect(plan.locator(".ag-separate-plans-edge")).toHaveText(name[0]!);
    const { x, width } = (await plan.boundingBox())!;
    expect(x + width).toBeLessThanOrEqual(own.x);
  }
  const time = page.getByRole("button", { name: "Edit separate plans" });
  await expect(time).toHaveText("11:00 AM–1:00 PM");
  const { y, height } = (await time.boundingBox())!;
  expect(y + height).toBeLessThanOrEqual((await train.boundingBox())!.y);
  await button(page, "Close separate plans").click();
  await expect(header).toHaveAttribute("aria-expanded", "false");
});

test("with more separate plans than fit, the names scroll inside the card", async ({ page }) => {
  await open(page, allApart("Maya", "Sam", "Priya", "Leo", "Nora", "Kai", "Ivy"));
  await page.getByRole("button", { name: /^Separate plans for/ }).click();
  const names = page.getByRole("group", { name: "View plan on 2027-04-10" });
  const card = (await page.locator(".ag-separate-plans-frame").boundingBox())!;
  const close = (await button(page, "Close separate plans").boundingBox())!;
  expect((await names.boundingBox())!.x).toBeGreaterThanOrEqual(card.x);
  expect(close.x + close.width).toBeLessThanOrEqual(card.x + card.width);
  const last = names.getByRole("button", { name: "Ivy" });
  await expect(last).not.toBeInViewport();
  await last.click();
  await expect(last).toHaveAttribute("aria-pressed", "true");
  // Outside: A browser can end a scrolled row between two pixels.
  await expect(last).toBeInViewport({ ratio: 0.98 });
});

test("a two-week trip for six opens, and shows each of them their own plans in both views", async ({
  page,
}) => {
  const trip = structuredClone(sampleTrip);
  trip.endDate = "2027-04-18";
  const row = (name: string) => newRow(trip, idFor(name));
  const range = (a: string, b: string) => makeRange("2027-04-08", a, b, trip.timeZone);
  trip.travelers = ["Bea", "Jo", "Nina", "Tom", "Mai", "Kai"].map((name) => traveler(trip, name));
  trip.activities.push({ ...trip.activities[0], ...row("inn"), name: "Bay Inn", kind: "stay" });
  trip.stays.push({
    ...row("bay"),
    options: [{ activityId: idFor("inn") }],
    primaryActivityId: idFor("inn"),
    checkIn: "2027-04-10",
    checkOut: "2027-04-15",
    bookings: [],
  });
  const activity = (name: string) => trip.activities.find((a) => a.name === name)!.id;
  const first = activity("Kyoto Railway Museum");
  const second = activity("Matcha parfait");
  for (const [id, activityId, pathId, start, end] of [
    ["art", first, idFor("museum"), "14:00", "14:15"],
    ["snack", second, idFor("cafe"), "14:00", "14:15"],
    ["coffee", activity("Morning coffee"), idFor("museum"), "14:15", "14:30"],
  ] as const) {
    trip.visits.push({
      ...row(id),
      pathId,
      time: range(start, end),
      plan: { kind: "activity", activityId },
      bookings: id === "art" ? [{ activityId, reference: "Fictional" }] : [],
    });
  }
  trip.separatePlans.push({
    ...row("paths"),
    title: "Free time",
    time: range("14:00", "16:00"),
    paths: [
      {
        id: idFor("museum"),
        name: "Museum",
        travelerIds: [idFor("Bea"), idFor("Mai"), idFor("Nina"), idFor("Kai")],
      },
      { id: idFor("cafe"), name: "Café", travelerIds: [idFor("Jo"), idFor("Tom")] },
    ],
  });
  trip.visits.push({
    ...row("choice"),
    time: range("17:00", "18:00"),
    plan: {
      kind: "choice",
      label: "Afternoon options",
      candidateActivityIds: [first, second],
      primaryActivityId: null,
    },
    bookings: [{ activityId: second }],
  });
  validateTrip(trip);
  await page.setViewportSize({ width: 1280, height: 800 });
  await open(page, trip);
  await button(page, "View settings").click();
  await page.getByLabel("Visible days").selectOption("7");
  await page.keyboard.press("Escape");
  const group = day(page, "2027-04-08");
  const museum = group.getByRole("button", { name: /^Kyoto Railway Museum,/ });
  await expect(museum).toHaveAccessibleName(/2:00–2:15 PM.*Booked/);
  await expect(museum.locator(".lucide-badge-check")).toBeVisible();
  const a = (await museum.boundingBox())!;
  const b = (await group.getByRole("button", { name: /^Morning coffee,/ }).boundingBox())!;
  expect(a.x + a.width <= b.x || a.y + a.height <= b.y).toBe(true);
  await viewAs(page, "Jo");
  await expect(museum).toHaveCount(0);
  await button(page, "List").click();
  await expect(viewer(page)).toHaveText("Jo");
  await expect(group.getByRole("button", { name: /^Matcha parfait,/ })).not.toHaveAccessibleName(
    /Time conflict/,
  );
  await viewAs(page, "Bea");
  await expect(museum).toBeVisible();
  await expect(group).toContainText("Picnic by the canal");
  await expect(group.getByRole("button", { name: /^Afternoon options,/ })).toHaveAccessibleName(
    /Undecided.*Booked: Matcha parfait/,
  );
  await expect(page.locator('[data-ag-overnight="2027-04-10"]')).toContainText(/Hana House.*Bay Inn/);
});
