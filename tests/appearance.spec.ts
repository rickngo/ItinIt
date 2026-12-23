import { readdirSync, readFileSync } from "node:fs";
import { expect, type Page } from "@playwright/test";
import { account, open, read, test, tripId } from "./app";
import { uid } from "./cloudFixture";
import { validateTrip } from "../lib/model";
import { sampleTrip } from "../lib/sampleTrip";

test.use({ reducedMotion: "reduce" });
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const plans = (page: Page) => page.locator(".day-places:popover-open");
const explore = (page: Page, day: string) => page.locator(`[data-ag-header="${day}"] button.ag-place`);
const trips = async (page: Page) => JSON.stringify(await read(page));

test("keeps theme, light level and illustration personal without changing trips or custom colors", async ({
  page,
}) => {
  await page.addInitScript(
    (id) => {
      if (!localStorage.getItem("itinit.appearance")) {
        localStorage.setItem("itinit.appearance", "dark");
        localStorage.setItem("itinit.colors." + id, JSON.stringify({ activity: "#c44267" }));
      }
    },
    uid(account(page)) + "." + tripId(page),
  );
  await open(page);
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

test("recovers a failed theme preference and follows the top navigation order", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 640 });
  await open(page);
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
  await expect(page.locator("#settings-menu").getByRole("alert")).toContainText("until you reload");
  await expect(page.locator("html")).toHaveAttribute("data-design", "rosewood");
  await button(page, "Retry saving").click();
  await expect(page.locator("#settings-menu").getByRole("alert")).toHaveCount(0);
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-design", "rosewood");
  await page.getByRole("link", { name: "ItinIt home" }).focus();
  await page.keyboard.press("Tab");
  await expect(button(page, "Itinerary")).toBeFocused();
  for (const label of ["Activities", "Stays", "Transport", sampleTrip.title + " · My trips"]) {
    await page.keyboard.press("Tab");
    await expect(button(page, label)).toBeFocused();
  }
});

test("shows keyboard hints on icon-only trip controls", async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 640 });
  await open(page);
  await expect(button(page, "Edit trip")).toBeEnabled();
  await button(page, "Legend").focus();
  for (const label of ["Edit trip", "Manage travelers", "Share trip", "Account settings", "Settings"]) {
    await page.keyboard.press("Tab");
    const action = button(page, label);
    await expect(action).toBeFocused();
    await expect(page.locator(".hint")).toBeVisible();
    await expect(page.locator(".hint")).toHaveText(label);
  }
});

test("keeps Settings below its toggle and scrollable on short screens", async ({ page }) => {
  await open(page);
  const toggle = button(page, "Settings");
  const menu = page.getByRole("dialog", { name: "Settings" });
  for (const [width, height] of [
    [1440, 900],
    [1024, 640],
    [800, 420],
    [390, 844],
  ]) {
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
  await open(page);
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

test("the day overview names the booked alternative independently of the primary", async ({ page }) => {
  const trip = structuredClone(sampleTrip);
  const idFor = (name: string) => trip.activities.find((a) => a.name === name)!.id;
  const studio = idFor("Pottery studio visit"),
    coffee = idFor("Morning coffee");
  const visit = trip.visits.find((v) => v.bookings.some((b) => b.activityId === studio))!;
  visit.plan = {
    kind: "choice",
    label: "Birthday outing",
    primaryActivityId: coffee,
    candidateActivityIds: [studio, coffee],
  };
  validateTrip(trip);
  await open(page, trip);
  await explore(page, "2027-04-07").click();
  const row = plans(page).getByRole("button").filter({ hasText: "Morning coffee" });
  await expect(row).toContainText("Booked: Pottery studio visit");
  await expect(row).not.toContainText("Booked: Morning coffee");
});

test("tints regular visits and matches possible stops to the active theme", async ({ page }, testInfo) => {
  await open(page);
  const event = page.locator(".ag-event").filter({ hasText: "Kiyomizu-dera" }).first();
  const stops = page.locator('[data-hint="Possible stops"]').first();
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

test("uses two corner sizes and the same shapes in every theme", async ({ page }) => {
  await open(page);
  const shapes = () =>
    page.evaluate(() => {
      const found = new Set<string>();
      for (const element of document.querySelectorAll<HTMLElement>("body *")) {
        const { borderRadius } = getComputedStyle(element);
        if (borderRadius !== "0px" && element.getClientRects().length)
          found.add(element.tagName + "." + element.getAttribute("class") + " " + borderRadius);
      }
      return [...found].sort();
    });
  const views: Record<string, string[][]> = {};
  for (const theme of ["Daybreak", "Explorer", "Rosewood"]) {
    await button(page, "Settings").click();
    await page.getByLabel("Theme", { exact: true }).selectOption({ label: theme });
    (views.Settings ??= []).push(await shapes());
    await page.keyboard.press("Escape");
    for (const tab of ["Activities", "Stays", "Transport", "Itinerary"]) {
      await button(page, tab).click();
      (views[tab] ??= []).push(await shapes());
    }
    await page.locator(".ag-event").filter({ hasText: "Kiyomizu-dera" }).first().click();
    await expect(button(page, "Close panel")).toBeVisible();
    (views.Visit ??= []).push(await shapes());
    await button(page, "Close panel").click();
    await expect(page.locator(".topbar")).toHaveCSS("height", "68px");
  }
  for (const [view, [first, ...others]] of Object.entries(views)) {
    expect(first.length, view).toBeGreaterThan(0);
    for (const other of others) expect(other, view).toEqual(first);
    for (const shape of first) expect(shape, view).toMatch(/ (?:(?:0px|8px|14px)(?: |$))+$| 50%$/);
  }
});

test("uses only the text sizes and hint style listed in DESIGN.md", { tag: "@rules" }, () => {
  const files = ["app", "components"].flatMap((folder) =>
    readdirSync(folder)
      .filter((name) => /\.(css|tsx)$/.test(name))
      .map((name) => folder + "/" + name),
  );
  const sizes = new Set([".6875rem", ".75rem", ".8125rem", ".875rem", "1rem", "1.25rem", "1.5rem", "2rem"]);
  for (const file of files) {
    const text = readFileSync(file, "utf8");
    if (file.endsWith(".tsx")) {
      expect(text.match(/<(?:button|span|a|i|b|small|div|select)\b[^>]*\stitle=/g), file).toBeNull();
      continue;
    }
    const used = [
      ...text.matchAll(/font-size:\s*([^;}]+)|(?:font|--[\w-]*place):[^;}]*?([\d.]+(?:rem|px|em))(?=[/\s])/g),
    ]
      .map((match) => (match[1] ?? match[2]).trim().replace(/^0\./, "."))
      .filter((size) => /^[\d.]/.test(size));
    expect(
      used.filter((size) => !sizes.has(size)),
      file,
    ).toEqual([]);
  }
});

test("writes the time the same way on activity, transport and outing cards", async ({ page }) => {
  await open(page);
  const look = (selector: string) =>
    page
      .locator(`.ag-board ${selector}`)
      .first()
      .evaluate((el) => {
        const s = getComputedStyle(el);
        return [s.fontFamily, s.fontSize, s.fontWeight, s.lineHeight].join(" | ");
      });
  const activity = await look(".ag-event:not(.ag-leg) .ag-event-time");
  expect(await look(".ag-leg .ag-event-time")).toBe(activity);
  expect(await look(".ag-region-header .ag-event-time")).toBe(activity);
});

test("names every icon on hover after a short delay, without moving anything", async ({ page }) => {
  await open(page);
  const hint = page.locator(".hint");
  const card = page.locator(".ag-event").filter({ hasText: "Kiyomizu-dera" }).first();
  const icon = card.locator(".ag-activity-title svg");
  await icon.scrollIntoViewIfNeeded();
  const before = await card.boundingBox();
  await icon.hover();
  await expect(hint).toBeHidden();
  await expect(hint).toBeVisible();
  await expect(hint).toHaveText((await icon.getAttribute("data-hint"))!);
  expect(await card.boundingBox()).toEqual(before);
  await page.locator(".library-swatch").first().hover();
  await expect(hint).toBeVisible();
  await button(page, "Collapse sidebar").hover();
  await expect(hint).toHaveText("Collapse sidebar");
  await button(page, "Legend").hover();
  await expect(hint).toHaveText("Legend");

  // Look for icons that say nothing, on every tab and in an open panel.
  const silent = () =>
    page.evaluate(() =>
      [
        ...document.querySelectorAll<SVGElement>(
          "button svg, a svg, [data-ag-entry] svg, .library-swatch svg",
        ),
      ]
        .filter((svg) => svg.checkVisibility() && !svg.closest(".library-swatch[aria-label]"))
        .filter((svg) => {
          const control = svg.closest<HTMLElement>("button, a");
          const card = svg.closest("[data-ag-entry]");
          return (
            !svg.closest("[data-hint]") &&
            !svg.closest("[role=img][aria-label]") &&
            (card || !(control?.innerText.trim() || control?.ariaLabel))
          );
        })
        .map((svg) => svg.parentElement!.outerHTML.slice(0, 200)),
    );
  for (const tab of ["Activities", "Stays", "Transport", "Itinerary"]) {
    await button(page, tab).click();
    expect(await silent(), tab).toEqual([]);
    if (tab !== "Stays") continue;
    await page.locator(".night-copy b svg").first().hover();
    await expect(hint).toHaveText("Check in");
    await page.locator(".night-checkout svg").first().hover();
    await expect(hint).toHaveText("Check out");
  }
  await card.click();
  await expect(button(page, "Close panel")).toBeVisible();
  expect(await silent()).toEqual([]);
});
