import { expect, type Page } from "@playwright/test";
import { addDays } from "../lib/model";
import { sampleTrip } from "../lib/sampleTrip";
import { change, line, open, test } from "./app";
import { manyRegions } from "./trips";

test.use({ reducedMotion: "reduce" });
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

test("the chosen type is in view and the button that saves stays in place", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "Add an activity on 2027-04-05", exact: true }).click();
  const window = page.locator(".add-window");
  await window.getByRole("button", { name: "New activity", exact: true }).click();
  const add = window.getByRole("button", { name: "Add to Monday" });
  const before = await add.boundingBox();
  await expect(add).toBeInViewport({ ratio: 0.98 });
  await window.getByPlaceholder("Activity name").fill("Night market");
  await expect(window.getByRole("button", { name: "Market" })).toBeInViewport({ ratio: 0.98 });
  await window.getByRole("button", { name: "Add your own" }).click();
  await page.keyboard.type("Okonomiyaki");
  await page.keyboard.press("Enter");
  await expect(window.getByRole("button", { name: "Okonomiyaki" })).toBeInViewport({ ratio: 0.98 });
  await window.getByRole("button", { name: "Activity", exact: true }).click();
  await expect(window.getByRole("button", { name: "General" })).toBeInViewport({ ratio: 0.98 });
  expect(await add.boundingBox()).toEqual(before);

  await page.keyboard.press("Escape");
  await page.locator(".ag-event-title").filter({ hasText: "Morning coffee" }).click();
  await page.getByRole("button", { name: /^Type: / }).click();
  await expect(page.locator(".detail-window").getByRole("button", { name: "Café" })).toBeInViewport({
    ratio: 1,
  });
});

test("wider windows show more days, not wider ones, and only one width moves the menu", async ({ page }) => {
  const trip = manyRegions(sampleTrip);
  trip.endDate = addDays(trip.startDate, 20);
  await open(page, trip);
  const nav = page.getByRole("navigation", { name: "Trip sections" });
  const grid = page.locator(".ag-scroll");
  const shown = () => grid.evaluate((el) => Number(el.style.getPropertyValue("--auto-days")));
  const first = page.locator("[data-ag-header]").first();
  const readable = async () => {
    const { width } = (await first.boundingBox())!;
    expect(width).toBeGreaterThan(179);
    expect(width).toBeLessThan(250);
    await expect(first.locator("button.ag-place")).toBeVisible();
  };
  for (const [width, menu, days] of [
    [2560, "rail", 12],
    [1920, "rail", 8],
    [1440, "rail", 5],
    [1200, "rail", undefined],
    [1199, "tabs", undefined],
    [960, "tabs", 3],
    [720, "tabs", 2],
  ] as const) {
    await page.setViewportSize({ width, height: 800 });
    await expect(page.locator(".planner")).toHaveAttribute("data-navigation", menu);
    if (days) await expect.poll(shown).toBe(days);
    await readable();
    const [position, open] = [await nav.boundingBox(), await shown()];
    await button(page, "Collapse sidebar").click();
    await expect.poll(shown).toBeGreaterThan(open);
    await readable();
    expect(await nav.boundingBox()).toEqual(position);
    await button(page, "Show sidebar").click();
    await expect.poll(shown).toBe(open);
  }
  await page.setViewportSize({ width: 1024, height: 800 });
  await button(page, "View settings").click();
  await page.getByLabel("Visible days").selectOption("7");
  await page.keyboard.press("Escape");
  const name = (await first.locator(".ag-place > span").boundingBox())!;
  const add = (await first.locator(".ag-add").boundingBox())!;
  expect(name.width).toBeGreaterThan(50);
  expect(add.y + add.height).toBeLessThanOrEqual(name.y + 1);
});

test("half a laptop screen keeps the calendar in place behind a panel and fits every control", async ({
  page,
}) => {
  await page.setViewportSize({ width: 720, height: 800 });
  await open(page);
  const card = page.getByRole("button", { name: /^Morning coffee,/ });
  const calendar = page.locator(".ag-scroll");
  const place = await calendar.boundingBox();
  await card.click();
  const panel = page.locator(".activity-panel:visible");
  await expect(panel).toBeVisible();
  expect(await calendar.boundingBox()).toEqual(place);
  expect((await panel.boundingBox())!.width).toBe(336);
  await button(page, "Close panel").click();
  for (const width of [640, 720, 768]) {
    await page.setViewportSize({ width, height: 800 });
    const before = await button(page, "Select").boundingBox();
    await button(page, "Select").click();
    const bar = (await page.locator(".selection-bar").boundingBox())!;
    const left = (await button(page, "Plan separately").boundingBox())!;
    expect(bar.x).toBeGreaterThanOrEqual(left.x + left.width);
    expect(bar.x + bar.width).toBeLessThanOrEqual(width);
    await expect(button(page, "Focus mode")).toBeHidden();
    expect(await button(page, "Select").boundingBox()).toEqual(before);
    await button(page, "Select").click();
    await expect(button(page, "Focus mode")).toBeVisible();
  }
  await button(page, "Stays").click();
  await page.setViewportSize({ width: 720, height: 800 });
  const night = page.locator(".night-cells > div").first();
  await expect.poll(async () => (await night.boundingBox())!.width).toBeGreaterThan(100);
  await button(page, "Activities").click();
  await page.setViewportSize({ width: 640, height: 800 });
  await button(page, "Filter").click();
  await expect(page.locator(".filter-window:popover-open")).toBeInViewport({ ratio: 1 });
});

test("the header and every tab fit at each width, also with a long trip name", async ({ page }) => {
  await open(page);
  const name = "Singapore, Japan and a long weekend in Hong Kong with the whole family";
  await button(page, "Edit trip").click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Trip name").fill(name);
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("heading", { name })).toBeVisible();
  await page.getByRole("link", { name: "ItinIt home" }).focus();
  for (const label of ["Itinerary", "Activities", "Stays", "Transport"]) {
    await page.keyboard.press("Tab");
    const action = button(page, label);
    await expect(action).toBeFocused();
    await expect(action.locator("span")).toBeInViewport();
  }
  for (const width of [1440, 1280, 1024, 800, 640]) {
    await page.setViewportSize({ width, height: 640 });
    for (const label of [name + " · My trips", "Edit trip", "Share trip", "Legend", "Profile"]) {
      await expect(button(page, label)).toBeInViewport({ ratio: 0.99 });
    }
    await expect(page.locator(".save-state")).toHaveText("Saved");
    for (const tab of ["Activities", "Stays", "Transport", "Itinerary"]) {
      await button(page, tab).click();
      expect(await page.locator(".planner").evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
    }
  }
  await button(page, name + " · My trips").click();
  await expect(dialog.getByRole("button", { name: /Singapore.*Kyoto, Japan/ })).toBeVisible();
});

test("View settings stay on a short screen, and every choice can be reached", async ({ page }) => {
  await open(page);
  const toggle = button(page, "View settings");
  const menu = page.getByRole("dialog", { name: "View settings" });
  for (const [width, height] of [
    [1440, 900],
    [1024, 640],
    [800, 420],
  ]) {
    await page.setViewportSize({ width, height });
    await toggle.click();
    await expect(menu).toBeVisible();
    const trigger = (await toggle.boundingBox())!;
    const panel = (await menu.boundingBox())!;
    expect(panel.y).toBeGreaterThanOrEqual(trigger.y + trigger.height);
    expect(panel.y + panel.height).toBeLessThanOrEqual(height);
    expect(panel.x).toBeGreaterThanOrEqual(0);
    await button(page, "Card style").click();
    await expect(page.getByRole("heading", { name: "Card style", exact: true })).toBeVisible();
    await expect(page.getByLabel("Grid zoom")).toHaveCount(0);
    await button(page, "Back to view settings").click();
    await expect(button(page, "Card style")).toBeFocused();
    await expect(button(page, "Card style")).toBeInViewport();
    await page.getByLabel("Grid zoom").selectOption("Compact");
    await expect(menu).toBeVisible();
    await toggle.click();
    await expect(menu).toBeHidden();
  }
  await page.setViewportSize({ width: 1024, height: 640 });
  await page.locator(".ag-event").filter({ hasText: "Morning coffee" }).click();
  await toggle.press("Enter");
  await button(page, "Card style").press("Enter");
  await button(page, "Custom").press("Enter");
  const fields = page.locator(".ag-fields input");
  await expect(fields).toHaveCount(6);
  for (const input of await fields.all()) {
    await page.keyboard.press("Tab");
    await expect(input).toBeFocused();
    await expect(input).toBeInViewport({ ratio: 1 });
    const box = (await input.boundingBox())!;
    expect(box.y + box.height).toBeLessThan((await button(page, "Apply").boundingBox())!.y);
  }
  await page.keyboard.press("Escape");
  await expect(toggle).toBeFocused();
});

test("a long form keeps Save in reach, and long names inside it", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 640 });
  await open(page);
  await button(page, "Transport").click();
  await button(page, "Add transport").click();
  await button(page, "More details").click();
  const form = page.locator(".visit-panel:visible");
  await change(page, "From and to", {
    From: "North terminal " + "Concourse".repeat(12),
    To: "Riverside pedestrian bridge",
  });
  await change(page, "Day and time", { Depart: "05:00", Arrive: "05:40" });
  await button(page, "Add connection").click();
  const leg = form.locator(".leg-card").last();
  await leg.getByLabel("Mode").selectOption({ label: "Walk" });
  await leg.getByLabel("To", { exact: true }).fill("Museum entrance");
  await leg.getByLabel("Depart", { exact: true }).fill("05:50");
  await leg.getByLabel("Duration (min)").fill("15");
  const save = form.getByRole("button", { name: "Add to Monday" });
  const fits = async () => {
    await expect(save).toBeInViewport({ ratio: 1 });
    for (const part of [".panel-inputs", ".panel-heading", "footer"])
      expect(await form.locator(part).evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  };
  await expect(form).toContainText("10m in Riverside");
  await fits();
  await save.press("Enter");
  await expect(form).toHaveCount(0);
  await expect(page.locator(".leg-list")).toContainText("1h 5m");
  expect(await page.evaluate(() => document.body.scrollWidth <= innerWidth)).toBe(true);
});

test("a window in the panel keeps Done on the screen of a phone when it grows", async ({ browser }) => {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  await open(page);
  await button(page, "Transport").click();
  await button(page, "Add transport").click();
  await button(page, "More details").click();
  await change(page, "From and to", { From: "North gate", To: "East gate" });
  await line(page, "Day and time").click();
  const window = page.locator(".detail-window");
  const finish = window.getByRole("button", { name: "Done" });
  await window.getByLabel("Depart", { exact: true }).fill("22:00");
  await window.getByLabel("Arrive", { exact: true }).fill("06:00");
  await expect(window.getByLabel("Arrival day")).toBeVisible();
  await expect(finish).toBeInViewport({ ratio: 1 });
  await window.getByLabel("Depart", { exact: true }).fill("");
  await finish.click();
  await expect(window.getByRole("alert")).toBeVisible();
  await expect(finish).toBeInViewport({ ratio: 1 });
  await page.close();
});

test("a value in the activity list has at least 24 pixels to press", async ({ page }) => {
  await open(page);
  await button(page, "Activities").click();
  const values = page.locator(".activity-row .inline-value");
  const heights = await values.evaluateAll((all) =>
    all.map((value) => parseFloat(getComputedStyle(value, "::before").height)),
  );
  expect(heights.length).toBeGreaterThan(20);
  expect(Math.min(...heights)).toBeGreaterThanOrEqual(24);
  const region = button(page, "Edit region for Kiyomizu-dera");
  const { x, y } = (await region.boundingBox())!;
  await page.mouse.click(x + 8, y - 2);
  await expect(page.getByRole("combobox", { name: "Region for Kiyomizu-dera" })).toBeFocused();
});
