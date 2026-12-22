import { expect, type Page } from "@playwright/test";
import { open, test } from "./app";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { sampleTrip } from "../lib/sampleTrip";
import {} from "../lib/model";
import { InterestButton } from "../components/ActivityInterest";

async function addTimedActivity(page: Page, name: string, start: string, end: string) {
  await page.getByRole("button", { name: "Add an activity on 2027-04-05", exact: true }).click();
  await page.getByRole("button", { name: "More options" }).click();
  const editor = page.getByRole("dialog", { name: "Add to itinerary" });
  await editor.getByLabel("Name", { exact: true }).fill(name);
  await editor.getByRole("button", { name: "Timed", exact: true }).click();
  await editor.getByLabel("Start time").fill(start);
  await editor.getByLabel("End time").fill(end);
  return editor;
}

test("names overlapping commitments and preserves the draft for adjustment", async ({ page }) => {
  await open(page);
  const editor = await addTimedActivity(page, "Market tasting", "13:15", "15:15");
  await editor.getByRole("button", { name: "Add to itinerary" }).click();
  const warning = page.getByRole("dialog", { name: /overlaps$/ });
  await expect(warning.getByRole("listitem")).toHaveText([/Lunch at Nishiki Market/, /Explore Gion/]);

  await warning.getByRole("button", { name: "Adjust time" }).click();
  await expect(editor.getByLabel("Name", { exact: true })).toHaveValue("Market tasting");
  await expect(editor.getByLabel("Start time")).toHaveValue("13:15");
  await editor.getByLabel("Start time").fill("15:00");
  await editor.getByLabel("End time").fill("15:25");
  await editor.getByRole("button", { name: "Add to itinerary" }).click();
  await expect(warning.getByRole("listitem")).toHaveText([/Explore Gion/]);
  await warning.getByRole("button", { name: "Keep overlap" }).click();
  await expect(editor).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("button", { name: /Market tasting.*Time conflict/ })).toBeVisible();
});

test("opens a timed draft when adjusting an overlapping drop from the library", async ({ page }) => {
  await open(page);
  const card = page.locator("aside .idea-card").filter({ hasText: "Kyoto Railway Museum" });
  const day = page.locator('[data-ag-day="2027-04-05"]');
  await page.locator(".ag-tick").getByText("10 AM", { exact: true }).scrollIntoViewIfNeeded();
  const hour = (await page.locator(".ag-tick").first().boundingBox())!.height;
  await card.dragTo(day, {
    sourcePosition: { x: 10, y: 6 },
    targetPosition: { x: 35, y: (10 - 7) * hour + 12 },
  });
  const warning = page.getByRole("dialog", { name: /overlaps$/ });
  await expect(warning.getByRole("listitem")).toHaveText([/Kiyomizu-dera/]);
  await warning.getByRole("button", { name: "Adjust time" }).click();
  const editor = page.getByRole("dialog", { name: "Add to itinerary" });
  await expect(editor.getByRole("heading", { name: "Kyoto Railway Museum" })).toBeVisible();
  await expect(editor.getByLabel("Start time")).toHaveValue("10:00");
  await editor.getByLabel("Start time").fill("11:30");
  await editor.getByLabel("End time").fill("12:30");
  await editor.getByRole("button", { name: "Add visit" }).click();
  await expect(day.getByRole("button", { name: /Kyoto Railway Museum.*11:30 AM–12:30 PM/ })).toBeVisible();
});

test("drops separate plans on a time and requires someone to stay behind", async ({ page }) => {
  await open(page);
  const day = page.locator('[data-ag-day="2027-04-06"]');
  const button = page.getByRole("button", { name: "Plan separately", exact: true });
  await button.dragTo(day, { targetPosition: { x: 35, y: 20 } });
  const editor = page.getByRole("dialog", { name: "Plan separately" });
  await expect(editor.getByLabel("Start date", { exact: true })).toHaveValue("2027-04-06");
  await expect(editor.getByLabel("Start time")).toHaveValue("07:15");
  await expect(editor.getByLabel("End time")).toHaveValue("08:15");
  const save = editor.getByRole("button", { name: "Plan separately" });
  await expect(save).toBeDisabled();
  const split = day.getByRole("button", { name: /Separate plans for You/ });
  await expect(split).toHaveCount(0);
  await editor.getByLabel("Traveler name").fill("River");
  await editor.getByRole("button", { name: "Add traveler" }).click();
  await save.click();
  await page.getByRole("button", { name: "Confirm attendance" }).click();
  await expect(editor).toHaveCount(0);
  await page.reload();
  await expect(split).toBeVisible();
});

test("drops transport onto the agenda and saves only a completed leg", async ({ page }) => {
  await open(page);
  const day = page.locator('[data-ag-day="2027-04-06"]');
  const button = page.getByRole("button", { name: "Add transport", exact: true });
  const drop = () => button.dragTo(day, { targetPosition: { x: 35, y: 20 } });
  await drop();
  const editor = page.getByRole("dialog", { name: "Add transport" });
  await expect(editor.getByLabel("Departure date")).toHaveValue("2027-04-06");
  await expect(editor.getByLabel("Departure time", { exact: true })).toHaveValue("07:15");
  await expect(editor.getByLabel("Arrival time", { exact: true })).toHaveValue("08:15");
  await editor.getByLabel("Transport mode").selectOption({ label: "Walk" });
  await editor.getByLabel("From", { exact: true }).fill("North gate");
  await editor.getByRole("button", { name: "Add transport" }).click();
  await expect(editor.getByRole("alert")).toHaveText("Enter both the departure and arrival locations.");
  await editor.getByRole("button", { name: "Close panel" }).click();
  await page.getByRole("button", { name: "Resume", exact: true }).click();
  await expect(editor.getByLabel("From", { exact: true })).toHaveValue("North gate");
  await editor.getByRole("button", { name: "Cancel", exact: true }).click();
  await page.getByRole("button", { name: "Itinerary", exact: true }).click();
  await expect(day.getByText("North gate", { exact: false })).toHaveCount(0);

  await drop();
  await editor.getByLabel("Transport mode").selectOption({ label: "Walk" });
  await expect(editor.getByLabel("From", { exact: true })).toHaveValue("");
  await editor.getByLabel("From", { exact: true }).fill("North gate");
  await editor.getByLabel("To", { exact: true }).fill("South gate");
  await editor.getByRole("button", { name: "Add transport" }).click();
  await expect(editor).toHaveCount(0);
  await page.reload();
  await expect(day.getByRole("button", { name: /North gate → South gate.*7:15 AM/ })).toBeVisible();
});

test("gives nested visits the outing width while keeping their header and times readable", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1001, height: 978 });
  await open(page);
  const title = "Afternoon around the old market";
  await page.getByRole("button", { name: "Add an activity on 2027-04-05", exact: true }).click();
  await page.getByRole("button", { name: "More options" }).click();
  const editor = page.getByRole("dialog", { name: "Add to itinerary" });
  await editor.getByLabel("Name", { exact: true }).fill(title);
  await editor.getByRole("combobox", { name: "Type", exact: true }).selectOption({
    label: "Outing",
  });
  await editor.getByLabel("Region", { exact: true }).fill("Shimogyo");
  await editor.getByLabel("Start time").fill("18:00");
  await editor.getByLabel("End time").fill("20:00");
  await editor.getByRole("button", { name: "Add to itinerary" }).click();

  const childEditor = await addTimedActivity(page, "Cooking class", "18:00", "19:00");
  await childEditor.getByRole("combobox", { name: "Outing", exact: true }).selectOption({
    label: title,
  });
  await childEditor.getByRole("button", { name: "Add to itinerary" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const region = page.getByRole("button", { name: new RegExp(`^${title},`) });
  const card = page.locator(".ag-region").filter({ hasText: title });
  await card.getByRole("button", { name: "Outing details for " + title }).click();
  const label = region.locator(".ag-event-name");
  const visit = card.locator(".ag-region-visit").filter({ hasText: "Cooking class" });
  const toggle = card.getByRole("button", { name: `Show suggestions for ${title}` });
  await expect(visit).toBeVisible();
  await expect(label).toBeVisible();
  await expect(toggle).toHaveText("");
  await expect(toggle.locator("svg")).toBeVisible();
  const [outer, header, child, icon] = await Promise.all([
    card.boundingBox(),
    label.boundingBox(),
    visit.boundingBox(),
    toggle.boundingBox(),
  ]);
  expect(child!.width).toBeGreaterThanOrEqual(outer!.width - 30);
  expect(Math.abs(child!.y - outer!.y)).toBeLessThan(1);
  expect(header!.y + header!.height).toBeLessThanOrEqual(outer!.y);
  expect(icon!.x + icon!.width).toBeGreaterThanOrEqual(outer!.x + outer!.width - 8);
  expect(icon!.y).toBeLessThanOrEqual(outer!.y + 5);
  for (const [entry, time] of [
    [region, "6:00–8:00 PM"],
    [visit, "6:00–7:00 PM"],
  ] as const) {
    const clock = entry.locator(".ag-event-time");
    await expect(clock).toHaveText(time);
    expect(
      await clock.evaluate(
        (node) => node.getBoundingClientRect().right <= node.parentElement!.getBoundingClientRect().right + 1,
      ),
    ).toBe(true);
  }

  const overlap = await addTimedActivity(page, "Market walk", "18:30", "19:30");
  await overlap.getByRole("combobox", { name: "Outing", exact: true }).selectOption({ label: title });
  await overlap.getByRole("button", { name: "Add to itinerary" }).click();
  await page.getByRole("button", { name: "Keep overlap" }).click();
  const second = card.locator(".ag-region-visit").filter({ hasText: "Market walk" });
  await expect(second).toBeVisible();
  const [firstLane, secondLane] = await Promise.all([visit.boundingBox(), second.boundingBox()]);
  expect(firstLane!.x + firstLane!.width).toBeLessThanOrEqual(secondLane!.x);
});

test.describe("phone agenda", () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test("opens the shared legend by touch without page overflow", async ({ page }) => {
    await open(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
    await page.getByRole("button", { name: "Activities", exact: true }).tap();
    const header = page.locator(".trip-view-tools");
    await expect(header.locator(".save-state")).toHaveText("Saved");
    await header.getByRole("button", { name: "Legend", exact: true }).tap();
    const legend = page.getByRole("dialog", { name: "Legend", exact: true });
    await expect(legend.getByRole("listitem")).toHaveText(["Activity", "Food & drink", "Stay", "Transport"]);
    await legend.getByRole("button", { name: "Category colors" }).tap();
    await expect(page.getByRole("dialog", { name: "Category colors" })).toBeVisible();
  });
});

test("aligns check-in and checkout, and lets ongoing stays fill both slots", async ({ page }) => {
  const finalDay = "2027-04-10";
  await open(page);
  await expect(page.locator(".ag-label").getByText("Stay", { exact: true })).toBeVisible();
  const checkin = page
    .locator('[data-ag-overnight="2027-04-05"]')
    .getByRole("button", { name: "Check in Hana House", exact: true });
  const ongoing = page
    .locator('[data-ag-overnight="2027-04-06"]')
    .getByRole("button", { name: "Hana House", exact: true });
  const finalNight = page.locator(`[data-ag-overnight="${finalDay}"]`);
  const checkout = finalNight.getByRole("button", { name: "Check out Hana House" });
  await expect(finalNight.getByRole("button")).toHaveText(["Hana House"]);
  await expect(finalNight.getByRole("button", { name: "Add stay" })).toHaveCount(0);
  await expect(checkin).toHaveText("Hana House");
  await expect(checkin.locator(".lucide-log-in")).toBeVisible();
  await expect(checkout.locator(".lucide-log-out")).toBeVisible();
  const row = page.locator(".ag-stays");
  // Every date keeps its own box: arrivals below, departures above.
  const boxes = await Promise.all([checkout, checkin, ongoing].map((stay) => stay.boundingBox()));
  expect(boxes[0]!.y + boxes[0]!.height).toBeLessThan(boxes[1]!.y);
  expect(boxes[2]!.height).toBeGreaterThan(boxes[1]!.height * 2 - 1);
  const height = (await row.boundingBox())!.height;
  await page.getByRole("button", { name: "Select", exact: true }).click();
  expect((await row.boundingBox())!.height).toBe(height);
  await page.getByRole("button", { name: "Select", exact: true }).click();

  const hint = page.locator(".hint");
  await expect(hint).toBeHidden();
  await checkout.hover();
  await expect(hint).toHaveText("Check out");
  await checkin.hover();
  await expect(hint).toHaveText("Check in");
  await page.getByRole("button", { name: "Stays", exact: true }).click();
  await page.getByRole("button", { name: "Add stay", exact: true }).click();
  const editor = page.getByRole("dialog", { name: "Add stay" });
  await editor.getByLabel("Name", { exact: true }).fill("Airport hotel");
  await editor.getByLabel("Check-in").fill(finalDay);
  await editor.getByRole("button", { name: "Add stay" }).click();
  await page.getByRole("button", { name: "Itinerary", exact: true }).click();
  await page.reload();
  expect((await row.boundingBox())!.height).toBe(height);
  const [top, bottom, full] = await Promise.all([
    checkout.boundingBox(),
    checkin.boundingBox(),
    ongoing.boundingBox(),
  ]);
  expect(top!.y + top!.height).toBeLessThan(bottom!.y);
  expect(full!.y).toBeCloseTo(top!.y, 0);
  expect(full!.y + full!.height).toBeCloseTo(bottom!.y + bottom!.height, 0);
  await expect(finalNight.getByRole("button")).toHaveText(["Hana House", "Airport hotel"]);
  await expect(
    finalNight
      .locator(".ag-stay-checkin")
      .getByRole("button", { name: "Check in Airport hotel", exact: true }),
  ).toBeVisible();
  await checkout.click();
  await expect(page.getByRole("dialog", { name: "Edit stay" }).getByLabel("Checkout")).toHaveValue(finalDay);
});

test("keeps activity sidebar groups independently expandable", async ({ page }) => {
  await open(page);
  const sidebar = page.locator("aside");
  await expect(sidebar.locator(".library-quick-add")).toHaveCount(0);
  await expect(sidebar.getByLabel("Filter by planning status")).toHaveCount(0);
  await expect(sidebar.locator(".column-status, .library-status")).toHaveCount(0);
  const add = sidebar.getByRole("button", { name: "New activity" });
  await expect(add).toBeVisible();
  await expect(page.getByLabel("Jump to day")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Add activity ·/ })).toHaveCount(0);
  const unplanned = sidebar
    .locator("details")
    .filter({ has: page.locator("summary", { hasText: /^Unplanned/ }) });
  const planned = sidebar
    .locator("details")
    .filter({ has: page.locator("summary", { hasText: /^Scheduled/ }) });
  const general = sidebar
    .locator("details")
    .filter({ has: page.locator("summary", { hasText: /^Reusable/ }) });
  await expect(unplanned).toHaveAttribute("open", "");
  await expect(planned).not.toHaveAttribute("open");
  await expect(general).not.toHaveAttribute("open");
  await unplanned.locator("summary").press("Enter");
  await planned.locator("summary").click();
  await expect(unplanned).not.toHaveAttribute("open");
  await expect(planned.getByRole("button", { name: /^Heritage Kiyomizu-dera/ })).toBeVisible();
  await general.locator("summary").press("Enter");
  await expect(sidebar.getByRole("button", { name: /Freshen Up/ })).toBeVisible();
});

test("schedules an overnight leg from the itinerary and shows its full span after reopening", async ({
  page,
}) => {
  await open(page);
  await page.getByRole("button", { name: "Add transport", exact: true }).click();
  const editor = page.getByRole("dialog", { name: "Add transport" });
  const mode = editor.getByLabel("Transport mode");
  await expect(mode.locator("optgroup[label='Transport presets'] option")).toHaveText([
    "Flight",
    "Train",
    "Bus",
    "Car",
    "Ferry",
    "Walk",
    "Taxi",
  ]);
  await mode.selectOption({ label: "Walk" });
  await expect(editor.getByLabel("Name", { exact: true })).toHaveCount(0);
  await expect(editor.getByLabel("From", { exact: true })).toHaveValue("");
  await expect(editor.getByLabel("To", { exact: true })).toHaveValue("");
  await expect(editor.getByLabel("Departure date")).toHaveValue("2027-04-05");
  await editor.getByLabel("Departure date").fill("2027-04-09");
  await editor.getByLabel("From", { exact: true }).fill("North station");
  await editor.getByLabel("To", { exact: true }).fill("South station");
  await editor.getByLabel("Departure time", { exact: true }).fill("23:00");
  await editor.getByLabel("Duration (min)").fill("180");
  await editor.getByRole("button", { name: "Add transport" }).click();
  await expect(editor).toHaveCount(0);

  await page.reload();
  const first = page.locator('[data-ag-day="2027-04-09"] [data-leg-segment="first"]');
  const last = page.locator('[data-ag-day="2027-04-10"] [data-leg-segment="last"]');
  await expect(first.getByRole("button")).toHaveAccessibleName(
    /North station → South station.*11:00 PM.*2:00 AM.*3h/,
  );
  await expect(first.getByText("3h", { exact: true })).toBeVisible();
  const hour = (await page.locator(".ag-tick").first().boundingBox())!.height;
  expect((await first.boundingBox())!.height).toBeCloseTo(hour - 4, 0);
  expect((await last.boundingBox())!.height).toBeCloseTo(2 * hour - 4, 0);
  await last.getByRole("button").click();
  await expect(page.getByRole("dialog").getByLabel("Transport mode").locator("option:checked")).toHaveText(
    "Walk",
  );
});

test("keeps leg bookings in the journey list and reusable modes in the editor", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "Transport", exact: true }).click();
  const legs = page.getByRole("list", { name: "Transport" });
  await expect(page.locator(".transport-library")).toHaveCount(0);
  await expect(legs.getByRole("button", { name: /Train to Arashiyama/ })).toContainText("Planned");
  await page.getByRole("button", { name: "Add transport", exact: true }).click();
  const editor = page.getByRole("dialog", { name: "Add transport" });
  await editor.getByLabel("Transport mode").selectOption({ label: "Bus" });
  await editor.getByLabel("Departure date").fill("2027-04-09");
  await editor.getByLabel("From", { exact: true }).fill("West gate");
  await editor.getByLabel("To", { exact: true }).fill("East gate");
  await editor.getByLabel("Departure time", { exact: true }).fill("16:00");
  await editor.getByLabel("Arrival time", { exact: true }).fill("16:45");
  await editor.getByText("Notes & booking", { exact: true }).click();
  await editor.getByRole("checkbox", { name: "Booked", exact: true }).check();
  await editor.getByRole("button", { name: "Add transport" }).click();
  await expect(editor).toHaveCount(0);
  await page.reload();
  await page.getByRole("button", { name: "Transport", exact: true }).click();
  const booked = legs.getByRole("button", { name: /West gate → East gate.*Booked/ });
  await expect(booked).toBeVisible();
  await page.getByRole("button", { name: "Add transport", exact: true }).click();
  const mode = editor.getByLabel("Transport mode");
  await expect(mode.locator("option", { hasText: /^Bus$/ })).toHaveCount(1);
  await mode.selectOption({ label: "Bus" });
  await expect(editor.getByLabel("From", { exact: true })).toHaveValue("");
});

test("stacks an outlined viewer heart in front of the interested travelers", async ({ page }) => {
  await page.setContent(
    renderToStaticMarkup(
      createElement(InterestButton, {
        people: [
          { activityId: "museum", userId: "ana", name: "Ana Cruz" },
          { activityId: "museum", userId: "rui", name: "Rui Dias" },
          { activityId: "museum", userId: "lea", name: "Lea Costa" },
          { activityId: "museum", userId: "sam", name: "Sam Patel" },
          { activityId: "museum", userId: "bea", name: "Bea Chen" },
        ],
        viewer: "jo",
        disabled: false,
        onToggle: () => {},
      }),
    ),
  );
  const button = page.getByRole("button", { name: "Interested", exact: true });
  const hearts = button.locator(".interest-heart");
  await expect(button).toHaveAttribute("aria-pressed", "false");
  await expect(hearts).toHaveText(["", "", "", ""]);
  await expect(hearts.first()).toHaveAttribute("data-current", "true");
  await expect(hearts.first()).toHaveAttribute("data-active", "false");
  await expect(hearts.nth(1)).toHaveAttribute("data-active", "true");
  await expect(button.getByText("+2", { exact: true })).toBeVisible();
  await expect(button).toHaveAccessibleDescription(
    "Interested Ana Cruz Rui Dias Lea Costa Sam Patel Bea Chen",
  );
});

test("keeps the Gion walk on its time lines during edits and a canceled drag", async ({ page }) => {
  await open(page);
  const outing = page.locator('[data-ag-entry="outing-gion"]');
  const walk = outing.locator(".ag-region-visit");
  const heading = outing.locator(".ag-outing-heading");
  const reveal = outing.getByRole("button", { name: "Outing details for Explore Gion" });
  const tick = page.locator(".ag-tick").filter({ hasText: /^3 PM$/ });
  async function schedule(start: string, end: string) {
    await walk.locator(".ag-event-title").click();
    const editor = page.getByRole("dialog");
    await editor.getByLabel("Start time").fill(start);
    await editor.getByLabel("End time").fill(end);
    await editor.getByRole("button", { name: "Save changes" }).click();
    await expect(editor).toHaveCount(0);
  }
  async function checkTime(offset: number) {
    const line = (await tick.boundingBox())!;
    const card = (await walk.boundingBox())!;
    expect(Math.abs(card.y - line.y - offset * line.height)).toBeLessThan(1);
    expect(Math.abs(card.height - line.height / 4)).toBeLessThan(1);
  }

  await schedule("15:00", "15:15");
  await checkTime(0);
  await expect(heading).toBeHidden();
  await reveal.press("Enter");
  await expect(heading).toBeVisible();
  const lifted = (await heading.boundingBox())!;
  expect(Math.abs(lifted.y + lifted.height - (await walk.boundingBox())!.y)).toBeLessThan(1);
  await outing.getByRole("button", { name: "Show suggestions for Explore Gion" }).click();
  await page.keyboard.press("Escape");
  await expect(heading).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(heading).toBeHidden();
  await expect(reveal).toBeFocused();

  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByLabel("Grid zoom").selectOption("Fit day");
  await page.keyboard.press("Escape");
  await expect(walk.locator(".ag-card-copy")).toBeHidden();
  await walk.hover();
  await expect(walk.locator(".ag-visit-focus")).toBeVisible();
  await checkTime(0);
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByLabel("Grid zoom").selectOption("Comfortable");
  await page.keyboard.press("Escape");
  await schedule("15:15", "15:30");
  await checkTime(0.25);
  await schedule("16:00", "16:15");
  await checkTime(1);
  await expect(heading).toBeVisible();

  await walk.scrollIntoViewIfNeeded();
  const card = (await walk.boundingBox())!;
  const target = (await tick.boundingBox())!;
  const x = card.x + 12;
  await page.mouse.move(x, card.y + 3);
  await page.mouse.down();
  await page.mouse.move(x + 8, card.y + 3, { steps: 3 });
  await page.mouse.move(x, target.y + 5, { steps: 6 });
  await page.mouse.move(x + 1, target.y + 5);
  await expect(heading).toBeHidden();
  await page.keyboard.press("Escape");
  await page.mouse.up();
  await expect(heading).toBeVisible();
  await checkTime(1);
});

test("a wrapping outing header settles when the column crosses its fit threshold", async ({ page }) => {
  const trip = structuredClone(sampleTrip);
  const region = trip.blocks.find((block) => block.id === "outing-gion")!;
  region.title = "Explore Gion Gardens";
  const visit = trip.visits.find((entry) => entry.regionBlockId === region.id)!;
  visit.time.start.instant = "2027-04-05T06:45:00Z";
  await open(page, trip);
  await page.evaluate(() => document.fonts.ready);
  const outing = page.locator('[data-ag-entry="outing-gion"]');
  const heading = outing.locator(".ag-outing-heading");
  await outing.evaluate((node) => (node.style.width = "180px"));
  await expect(heading).toBeHidden();
  await outing.evaluate((node) => (node.style.width = "210px"));
  await expect(heading).toBeVisible();
  const states = await heading.evaluate(async (node) => {
    const results = [];
    for (let frame = 0; frame < 8; frame++) {
      await new Promise(requestAnimationFrame);
      results.push(node.getAttribute("data-collapsed"));
    }
    return results;
  });
  expect(states).toEqual(Array(8).fill("false"));
});

test("an outing card grows upward to show its name while everything else stays put", async ({ page }) => {
  await open(page);
  const outing = page.locator('[data-ag-entry="outing-gion"]');
  const heading = outing.locator(".ag-outing-heading");
  const frame = outing.locator(".ag-outing-frame");
  await outing.scrollIntoViewIfNeeded();
  const others = () =>
    page
      .locator(".ag-event, .ag-region")
      .evaluateAll((cards) =>
        cards.map((card) => [card.getBoundingClientRect().top, card.getBoundingClientRect().height]),
      );
  const before = await others();
  await expect(heading).toBeHidden();
  const box = (await outing.boundingBox())!;
  const y = Math.min(box.y + box.height, 890) - 8;
  await page.mouse.move(box.x + 60, y);
  await page.mouse.move(box.x + 62, y);
  await expect(heading).toBeVisible();
  await expect(heading).toContainText("Explore Gion");
  expect(await others()).toEqual(before);
  // One frame holds the title and the stops, and ends where the card ends.
  await expect
    .poll(async () => (await frame.boundingBox())!.y)
    .toBeCloseTo((await heading.boundingBox())!.y, 0);
  const grown = (await frame.boundingBox())!;
  expect(grown.y + grown.height).toBeCloseTo(box.y + box.height, 0);
  await page.mouse.move(box.x + box.width + 100, 20);
  await expect(heading).toBeHidden();
  expect(await others()).toEqual(before);
});
