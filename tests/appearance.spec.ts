import { expect, test, type Page } from "@playwright/test";
import { TRIPS_STORAGE_KEY, validateTrip } from "../lib/model";
import { sampleTrip } from "../lib/seed";

test.use({ reducedMotion: "reduce" });
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const plans = (page: Page) => page.locator(".day-places:popover-open");
const explore = (page: Page, day: string) =>
  page.locator(`[data-ag-header="${day}"] button.ag-place`);
const trips = (page: Page) =>
  page.evaluate((key) => localStorage.getItem(key), TRIPS_STORAGE_KEY);

test("keeps theme, light level and illustration personal without changing trips or custom colors", async ({
  page,
}) => {
  await page.addInitScript((id) => {
    if (!localStorage.getItem("itinit.appearance")) {
      localStorage.setItem("itinit.appearance", "dark");
      localStorage.setItem(
        "itinit.colors.local." + id,
        JSON.stringify({ activity: "#c44267" }),
      );
    }
  }, sampleTrip.id);
  await page.goto("/");
  const html = page.locator("html");
  const event = page.locator(".ag-event").filter({ hasText: "Kiyomizu-dera" });
  await expect(html).toHaveAttribute("data-theme", "dark");
  await expect(html).toHaveAttribute("data-design", "daybreak");
  await expect(page.locator(".trip-art .mountains")).toBeVisible();
  await expect(event).toHaveCSS("--ag-accent", "#c44267");
  const before = await trips(page);
  await button(page, "Settings").press("Enter");
  await expect(page.getByLabel("Theme", { exact: true })).toHaveValue("daybreak");
  await page.getByLabel("Theme", { exact: true }).selectOption({ label: "Rosewood" });
  await expect(page.locator(".trip-art .blossom")).toBeVisible();
  await expect(button(page, "Dark")).toHaveAttribute("aria-pressed", "true");
  await expect(event).toHaveCSS("border-left-width", "0px");
  await expect(event).toHaveCSS("--ag-accent", "#c44267");
  await page.getByLabel("Trip illustration").uncheck();
  await button(page, "Light").click();
  await page.keyboard.press("Escape");
  await expect(button(page, "Settings")).toBeFocused();
  expect(await trips(page)).toBe(before);
  await page.reload();
  await expect(html).toHaveAttribute("data-design", "rosewood");
  await expect(html).toHaveAttribute("data-theme", "light");
  await expect(page.locator(".trip-art")).toHaveCount(0);
  await expect(event).toHaveCSS("--ag-accent", "#c44267");
  await button(page, "Settings").click();
  await page.getByLabel("Theme", { exact: true }).selectOption({ label: "Daybreak" });
  await expect(html).toHaveAttribute("data-design", "daybreak");
  await expect(button(page, "Light")).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByLabel("Trip illustration")).not.toBeChecked();
});

test("recovers a failed theme preference and follows the top navigation order", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1024, height: 640 });
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-design", "daybreak");
  await page.evaluate(() => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === "itinit.design") {
        Storage.prototype.setItem = write;
        throw Error("Device full");
      }
      write.call(this, key, value);
    };
  });
  await button(page, "Settings").click();
  await page.getByLabel("Theme", { exact: true }).selectOption({ label: "Rosewood" });
  await expect(page.locator("#settings-menu").getByRole("alert")).toContainText(
    "until you reload",
  );
  await expect(page.locator("html")).toHaveAttribute("data-design", "rosewood");
  await button(page, "Retry saving").click();
  await expect(page.locator("#settings-menu").getByRole("alert")).toHaveCount(0);
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-design", "rosewood");
  await page.getByRole("link", { name: "ItinIt home" }).focus();
  await page.keyboard.press("Tab");
  await expect(button(page, "Itinerary")).toBeFocused();
  for (const label of ["Activities", "Accommodation", "Transport", sampleTrip.title + " · My trips"]) {
    await page.keyboard.press("Tab");
    await expect(button(page, label)).toBeFocused();
  }
});

test("shows keyboard hints on icon-only trip controls", async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 640 });
  await page.goto("/");
  await expect(button(page, "Edit trip")).toBeEnabled();
  await button(page, "Legend").focus();
  for (const label of ["Edit trip", "Share trip", "Account settings", "Settings"]) {
    await page.keyboard.press("Tab");
    const action = button(page, label);
    await expect(action).toBeFocused();
    expect(await action.evaluate(el => getComputedStyle(el, "::after").content)).toBe(JSON.stringify(label));
  }
});

test("keeps Settings below its toggle and scrollable on short screens", async ({ page }) => {
  await page.goto("/");
  const toggle = button(page, "Settings");
  const menu = page.getByRole("dialog", { name: "Settings" });
  for (const [width, height] of [[1440, 900], [1024, 640], [800, 420], [390, 844]]) {
    await page.setViewportSize({ width, height });
    await toggle.click();
    await expect(menu).toBeVisible();
    const trigger = (await toggle.boundingBox())!;
    const panel = (await menu.boundingBox())!;
    expect(panel.y).toBeGreaterThanOrEqual(trigger.y + trigger.height);
    expect(panel.y + panel.height).toBeLessThanOrEqual(height);
    await button(page, "Dark").click();
    await expect(button(page, "Dark")).toBeInViewport();
    await toggle.click();
    await expect(menu).toBeHidden();
  }
});

test("opens Planning hours and Card style as pages of one settings menu", async ({ page }) => {
  await page.goto("/");
  await button(page, "Settings").click();
  const menu = page.locator("#settings-menu");
  for (const name of ["Planning hours", "Card style"]) {
    await button(page, name).click();
    await expect(menu.getByRole("heading", { name, exact: true })).toBeVisible();
    await expect(page.getByLabel("Theme", { exact: true })).toHaveCount(0);
    if (name === "Planning hours") {
      for (const label of ["Start", "End"])
        expect((await menu.getByLabel(label).boundingBox())!.width).toBeGreaterThan(100);
    }
    await button(page, "Back to settings").click();
    await expect(button(page, name)).toBeFocused();
  }
  await page.getByLabel("Grid zoom").selectOption("Compact");
  await expect(menu).toBeVisible();
});

test("keeps an open visit draft and the original ticket while switching themes", async ({
  page,
}) => {
  await page.goto("/");
  await explore(page, "2027-04-07").click();
  await plans(page).getByText("Pottery studio visit").click();
  const day = page
    .locator(".activity-panel:visible")
    .getByLabel("Day", { exact: true });
  await day.fill("2027-04-08");
  await button(page, "Settings").click();
  await page.getByLabel("Theme", { exact: true }).selectOption({ label: "Rosewood" });
  await page.getByLabel("Theme", { exact: true }).selectOption({ label: "Explorer" });
  await expect(page.locator(".trip-art")).toHaveCount(0);
  await button(page, "Dark").click();
  await button(page, "Close settings").click();
  await expect(day).toHaveValue("2027-04-08");
  await button(page, "Save changes").click();
  await button(page, "Confirm move").click();
  await expect(page.locator(".saved-feedback")).toContainText(
    /Apr 8.*Reserved for Apr 7/,
  );
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-design", "explorer");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await explore(page, "2027-04-08").click();
  await expect(
    plans(page).getByRole("button").filter({ hasText: "Pottery studio visit" }),
  ).toContainText(/Check booking.*Booked for Apr 7.*2:00 PM.*3:30 PM/);
});

test("the day overview names the booked alternative independently of the primary", async ({
  page,
}) => {
  const trip = structuredClone(sampleTrip);
  const idFor = (name: string) =>
    trip.activities.find((a) => a.name === name)!.id;
  const studio = idFor("Pottery studio visit"),
    coffee = idFor("Morning coffee");
  const visit = trip.visits.find((v) =>
    v.bookings.some((b) => b.activityId === studio),
  )!;
  visit.plan = {
    kind: "choice",
    label: "Birthday outing",
    primaryActivityId: coffee,
    candidateActivityIds: [studio, coffee],
  };
  validateTrip(trip);
  await page.addInitScript(
    ({ key, data }) => localStorage.setItem(key, JSON.stringify([data])),
    { key: TRIPS_STORAGE_KEY, data: trip },
  );
  await page.goto("/");
  await explore(page, "2027-04-07").click();
  const row = plans(page)
    .getByRole("button")
    .filter({ hasText: "Morning coffee" });
  await expect(row).toContainText("Booked: Pottery studio visit");
  await expect(row).not.toContainText("Booked: Morning coffee");
});

test("tints regular visits and matches possible stops to the active theme", async ({ page }, testInfo) => {
  await page.goto("/");
  const event = page.locator(".ag-event").filter({ hasText: "Kiyomizu-dera" }).first();
  const stops = page.getByTitle("Possible stops").first();
  for (const theme of ["Daybreak", "Explorer", "Rosewood"]) {
    await button(page, "Settings").click();
    await page.getByLabel("Theme", { exact: true }).selectOption({ label: theme });
    for (const mode of ["Light", "Dark"]) {
      await button(page, mode).click();
      await page.keyboard.press("Escape");
      const expected = await event.evaluate((card) => {
        const probe = document.createElement("span");
        probe.style.color = "var(--action)";
        probe.style.backgroundColor = "var(--ag-tint)";
        card.append(probe);
        const { color, backgroundColor } = getComputedStyle(probe);
        probe.remove();
        return { color, backgroundColor };
      });
      await expect(event).toHaveCSS("background-color", expected.backgroundColor);
      await expect(stops).toHaveCSS("color", expected.color);
      await stops.scrollIntoViewIfNeeded();
      await page.screenshot({ path: testInfo.outputPath(theme + "-" + mode + ".png") });
      if (mode === "Light") await button(page, "Settings").click();
    }
  }
});
