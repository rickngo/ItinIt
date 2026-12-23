import { expect } from "@playwright/test";
import { open, test } from "./app";
import { agendaItems, localEndpoint, ticketEndpoint } from "../lib/model";
import { mergeEdit, moveEntry, updateTripDetails } from "../lib/planning";
import { sampleTrip } from "../lib/sampleTrip";

test("suggests six zones, and selects one on create and edit without the browser's zone list", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(Intl, "supportedValuesOf", { value: undefined });
  });
  await open(page);
  const form = page.getByRole("dialog");
  const zone = form.getByRole("combobox", { name: "Destination time zone" });
  await page.getByRole("button", { name: "Edit trip", exact: true }).click();
  await zone.click();
  const list = page.getByRole("listbox", { name: "Destination time zone" });
  const options = list.getByRole("option");
  await expect(options).toHaveCount(6);
  await expect(options.nth(0)).toHaveText("Asia/Tokyo");
  await expect(options.nth(1)).toHaveText("America/Edmonton");
  await expect(options.last()).toBeInViewport({ ratio: 1 });
  expect(new Set(await options.allTextContents()).size).toBe(6);
  expect(await list.evaluate((el) => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(0);
  await options.nth(1).click();
  await expect(zone).toHaveValue("America/Edmonton");
  await form.getByRole("button", { name: "Close dialog" }).click();

  await page.getByRole("banner").getByRole("button", { name: "My trips" }).click();
  await form.getByRole("button", { name: "Create trip" }).click();
  await form.getByLabel("Trip name").fill("Himalayan weekend");
  await form.getByLabel("Destination", { exact: true }).fill("Grandma’s cabin");
  await form.getByLabel("Start date").fill("2027-06-10");
  await form.getByLabel("End date").fill("2027-06-11");
  await expect(zone).toHaveValue("");
  await form.getByRole("button", { name: "Create trip" }).click();
  await expect(form.getByRole("alert")).toHaveText("Choose the destination’s time zone.");
  await zone.fill("Kathmandu");
  await expect(form.getByRole("option", { name: "Asia/Kathmandu", exact: true })).toBeVisible();
  await zone.press("ArrowDown");
  await zone.press("Enter");
  await expect(zone).toHaveValue("Asia/Kathmandu");
  await form.getByRole("button", { name: "Create trip" }).click();
  await expect(page.getByRole("heading", { name: "Himalayan weekend" })).toBeVisible();

  await page.getByRole("button", { name: "Edit trip", exact: true }).click();
  await expect(zone).toHaveValue("Asia/Kathmandu");
  await zone.fill("Australia Lord Howe");
  await form.getByRole("option", { name: "Australia/Lord_Howe", exact: true }).click();
  await form.getByRole("button", { name: "Save changes" }).click();
  await expect(form).toBeHidden();
  await page.reload();
  await page.getByRole("button", { name: "Edit trip", exact: true }).click();
  await expect(zone).toHaveValue("Australia/Lord_Howe");
});

test("a destination brings its time zone, or the ones to choose from", async ({ page }) => {
  await open(page);
  await page.getByRole("banner").getByRole("button", { name: "My trips" }).click();
  const form = page.getByRole("dialog");
  await form.getByRole("button", { name: "Create trip" }).click();
  const place = form.getByRole("combobox", { name: "Destination", exact: true });
  const zone = form.getByRole("combobox", { name: "Destination time zone" });
  await place.fill("kyo");
  await expect(form.getByRole("option").first()).toHaveText("Kyoto Japan");
  await place.press("ArrowDown");
  await place.press("Enter");
  await expect(place).toHaveValue("Kyoto, Japan");
  await expect(zone).toHaveValue("Asia/Tokyo");
  // Several zones, so nothing is assumed.
  await place.fill("united st");
  await form.getByRole("option", { name: "United States", exact: true }).click();
  await expect(zone).toHaveValue("");
  await zone.click();
  await expect(form.getByRole("option").first()).toHaveText("America/New_York");
  await expect(form.getByRole("option").nth(1)).toHaveText("America/Chicago");
  // Written out without picking it. A zone that is there already stays.
  await place.fill("Lisbon");
  await form.getByLabel("Trip name").click();
  await expect(zone).toHaveValue("Europe/Lisbon");
  await place.fill("Tokyo");
  await form.getByLabel("Trip name").click();
  await expect(zone).toHaveValue("Europe/Lisbon");
});

test("a time zone that arrives while its field is open is replaced by typing", async ({ page }) => {
  let answer = () => {};
  const held = new Promise<void>((go) => (answer = go));
  await page.route("**/api/places**", async (route) => {
    await held;
    await route.continue();
  });
  await open(page);
  await page.getByRole("banner").getByRole("button", { name: "My trips" }).click();
  const form = page.getByRole("dialog");
  await form.getByRole("button", { name: "Create trip" }).click();
  const zone = form.getByRole("combobox", { name: "Destination time zone" });
  await form.getByRole("combobox", { name: "Destination", exact: true }).fill("Lisbon");
  await zone.click();
  answer();
  await expect(zone).toHaveValue("Europe/Lisbon");
  await page.keyboard.type("Europe/Madrid");
  await expect(zone).toHaveValue("Europe/Madrid");
});

test(
  "zone edits preserve scheduled clock times and cannot merge with stale scheduling",
  { tag: "@rules" },
  () => {
    const timeZone = "America/Edmonton";
    const rezoned = updateTripDetails(sampleTrip, { ...sampleTrip, timeZone });
    const saved = mergeEdit(sampleTrip, rezoned, sampleTrip);
    expect(saved.timeZone).toBe(timeZone);
    const schedule = (trip: typeof sampleTrip) =>
      agendaItems(trip).map((item) => [item.date, item.time, item.endTime]);
    expect(schedule(saved)).toEqual(schedule(sampleTrip));
    for (const record of [...saved.visits, ...saved.blocks, ...saved.splits]) {
      expect(record.time.start.zone).toBe(timeZone);
      expect(record.time.end.zone).toBe(timeZone);
    }

    const existing = sampleTrip.visits[0];
    const moved = moveEntry(sampleTrip, existing.id, sampleTrip.startDate, "18:00");
    expect(() => mergeEdit(sampleTrip, moved, saved)).toThrow(/Someone else changed/);
    expect(() => mergeEdit(sampleTrip, rezoned, mergeEdit(sampleTrip, moved, sampleTrip))).toThrow(
      /Someone else changed/,
    );

    const added = moveEntry(sampleTrip, sampleTrip.activities[0].id, sampleTrip.startDate, "18:00");
    expect(() => mergeEdit(sampleTrip, rezoned, mergeEdit(sampleTrip, added, sampleTrip))).toThrow(
      /Someone else changed/,
    );
  },
);

test("converts a booking across midnight and keeps the confirmation when the visit moves", async ({
  page,
}) => {
  await open(page);
  await page.getByRole("button", { name: "Add an activity on 2027-04-05", exact: true }).click();
  await page.getByRole("button", { name: "More options" }).click();
  const form = page.getByRole("dialog");
  await form.getByLabel("Name", { exact: true }).fill("Gallery opening");
  await form.getByRole("button", { name: "Timed", exact: true }).click();
  await form.getByLabel("Use dates and times from booking").check();
  await form.getByLabel("Booking start date").fill("2027-04-04");
  await form.getByLabel("Booking start time", { exact: true }).fill("18:30");
  await form.getByLabel("Booking start time zone").fill("Europe/London");
  await form.getByLabel("Booking end date").fill("2027-04-04");
  await form.getByLabel("Booking end time", { exact: true }).fill("19:30");
  await expect(form.getByText(/Apr 5 · 2:30 AM · Tokyo time/)).toBeVisible();
  await form.getByRole("button", { name: "Add to itinerary" }).click();
  const card = page.locator('[data-ag-day="2027-04-05"]').getByRole("button", { name: /^Gallery opening/ });
  await expect(card).toHaveAccessibleName(/2:30–3:30 AM/);
  await card.click();
  await form.getByLabel("Day", { exact: true }).fill("2027-04-06");
  await form.getByRole("button", { name: "Save changes" }).click();
  await expect(form.locator(".booking-comparison")).toContainText(/Reserved for.*London time.*New plan/);
  await form.getByRole("button", { name: "Confirm move" }).click();
  await expect(form).toHaveCount(0);
  await page.reload();
  await page
    .locator('[data-ag-day="2027-04-06"]')
    .getByRole("button", { name: /^Gallery opening/ })
    .click();
  await expect(form.getByText("Starts · Apr 4 · 6:30 PM · London time")).toBeVisible();
});

test("fills in the time zones of airports entered before their list arrives", async ({ page }) => {
  await open(page);
  let arrive = () => {};
  const wait = new Promise<void>((resolve) => (arrive = resolve));
  await page.getByRole("button", { name: "Transport", exact: true }).click();
  await page.route("**/_next/static/chunks/**", async (route) => {
    await wait;
    await route.continue();
  });
  await page.getByRole("button", { name: "Add transport", exact: true }).click();
  const form = page.getByRole("dialog");
  await form.getByLabel("Transport mode").selectOption({ label: "Flight" });
  await form.getByLabel("From airport").fill("HND");
  await form.getByLabel("To airport").fill("LAX");
  await expect(form.getByLabel("Departure time zone")).toHaveValue("");
  arrive();
  await expect(form.getByLabel("Departure time zone")).toHaveValue("Asia/Tokyo");
  await expect(form.getByLabel("Arrival time zone")).toHaveValue("America/Los_Angeles");
});

test("places a date-line flight and overnight connection and labels each change of clock", async ({
  page,
}) => {
  await open(page);
  await page.getByRole("button", { name: "Transport", exact: true }).click();
  const form = page.getByRole("dialog");
  for (const [from, to, day, departure, arrivalDay, arrival] of [
    ["HND", "LAX", "2027-04-07", "00:30", "2027-04-06", "18:30"],
    ["LAX", "JFK", "2027-04-06", "22:30", "2027-04-07", "06:45"],
  ]) {
    await page.getByRole("button", { name: "Add transport", exact: true }).click();
    await form.getByLabel("Transport mode").selectOption({ label: "Flight" });
    await form.getByLabel("From airport").fill(from);
    await form.getByLabel("To airport").fill(to);
    await form.getByLabel("Departure date").fill(day);
    await form.getByLabel("Departure time", { exact: true }).fill(departure);
    await form.getByLabel("Arrival date").fill(arrivalDay);
    await form.getByLabel("Arrival time", { exact: true }).fill(arrival);
    await form.getByRole("button", { name: "Add transport" }).click();
    const warning = page.getByRole("dialog", {
      name: /overlaps$/,
    });
    if (await warning.count()) await warning.getByRole("button", { name: "Keep overlap" }).click();
    await expect(form).toHaveCount(0);
  }
  await expect(
    page
      .locator(".leg-list li")
      .filter({ hasText: /HND|JFK/ })
      .locator("strong"),
  ).toHaveText(["HND → LAX", "LAX → JFK"]);
  await page.setViewportSize({ width: 390, height: 844 });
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
  await expect(wednesday.getByRole("button", { name: /^Fushimi Inari hike/ })).toHaveAccessibleName(
    /8:00–10:00 AM.*New York time/,
  );
  await expect(wednesday.getByRole("button", { name: /^Pottery studio visit/ })).toHaveAccessibleName(
    /2:00–3:30 PM.*New York time/,
  );
  await tuesday.getByText("Lands at LAX").click();
  await expect(form.getByText("Departs · Apr 7 · 12:30 AM · Tokyo time")).toBeVisible();
  await expect(form.getByText("Arrives · Apr 6 · 6:30 PM · Los Angeles time")).toBeVisible();
});

test("handles a westbound date-line crossing and daylight-saving gaps and folds", { tag: "@rules" }, () => {
  const departure = ticketEndpoint("2027-04-06", "12:00", "America/Los_Angeles");
  const arrival = ticketEndpoint("2027-04-07", "15:30", "Asia/Tokyo");
  expect(Date.parse(arrival.instant) - Date.parse(departure.instant)).toBe(11.5 * 3600000);
  expect(localEndpoint({ ...departure, zone: arrival.zone })).toMatchObject({
    date: "2027-04-07",
    time: "04:00",
  });
  expect(() => ticketEndpoint("2027-03-14", "02:15", "America/New_York")).toThrow(/does not exist/);
  const first = ticketEndpoint("2027-11-07", "01:30", "America/New_York");
  const second = ticketEndpoint("2027-11-07", "01:30", "America/New_York", true);
  expect(Date.parse(second.instant) - Date.parse(first.instant)).toBe(3600000);
});
