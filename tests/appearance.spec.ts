import { readdirSync, readFileSync } from "node:fs";
import { expect, type Locator, type Page } from "@playwright/test";
import { account, chooseLook, open, read, test, tripId, clickDay } from "./app";
import { uid } from "./cloudFixture";
import { validateTrip } from "../lib/model";
import { sampleTrip } from "../lib/sampleTrip";

test.use({ reducedMotion: "reduce" });
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const plans = (page: Page) => page.locator(".day-places:popover-open");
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
  await button(page, "Profile").press("Enter");
  await expect(page.getByLabel("Theme", { exact: true })).toHaveValue("daybreak");
  await page.getByLabel("Theme", { exact: true }).selectOption({ label: "Rosewood" });
  await expect(page.locator(".trip-art .blossom")).toBeVisible();
  await expect(button(page, "Dark")).toHaveAttribute("aria-pressed", "true");
  await expect(event).toHaveCSS("border-left-width", "0px");
  await expect(event).toHaveCSS("--ag-accent", "#c44267");
  await page.getByLabel("Trip illustration").uncheck();
  await button(page, "Light").click();
  await page.keyboard.press("Escape");
  await expect(button(page, "Profile")).toBeFocused();
  expect(await trips(page)).toBe(before);
  await page.reload();
  await expect(html).toHaveAttribute("data-design", "rosewood");
  await expect(html).toHaveAttribute("data-theme", "light");
  await expect(page.locator(".trip-art")).toHaveCount(0);
  await expect(event).toHaveCSS("--ag-accent", "#c44267");
  await button(page, "Profile").click();
  await page.getByLabel("Theme", { exact: true }).selectOption({ label: "Daybreak" });
  await expect(html).toHaveAttribute("data-design", "daybreak");
  await expect(button(page, "Light")).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByLabel("Trip illustration")).not.toBeChecked();
});

test("recovers a failed theme preference and follows the top navigation order", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 640 });
  await open(page);
  await expect(page.locator("html")).toHaveAttribute("data-design", "daybreak");
  await page.route("**/rpc/itinit_save_settings", (route) => route.abort(), { times: 1 });
  await button(page, "Profile").click();
  const alert = page.getByRole("dialog", { name: "Profile" }).getByRole("alert");
  await page.getByLabel("Theme", { exact: true }).selectOption({ label: "Rosewood" });
  await expect(alert).toContainText("on this device only");
  await expect(page.locator("html")).toHaveAttribute("data-design", "rosewood");
  await button(page, "Retry").click();
  await expect(alert).toHaveCount(0);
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
  for (const label of ["Edit trip", "Manage travelers", "Share trip", "Profile"]) {
    await page.keyboard.press("Tab");
    const action = button(page, label);
    await expect(action).toBeFocused();
    await expect(page.locator(".hint")).toBeVisible();
    await expect(page.locator(".hint")).toHaveText(label);
  }
});

test("keeps View settings below its toggle and scrollable on short screens", async ({ page }) => {
  await open(page);
  const toggle = button(page, "View settings");
  const menu = page.getByRole("dialog", { name: "View settings" });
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
    expect(panel.x).toBeGreaterThanOrEqual(0);
    await button(page, "Card style").click();
    await button(page, "Back to view settings").click();
    await expect(button(page, "Card style")).toBeInViewport();
    await toggle.click();
    await expect(menu).toBeHidden();
  }
});

test("opens Card style as a page of the view settings", async ({ page }) => {
  await open(page);
  await button(page, "View settings").click();
  const menu = page.locator("#view-settings");
  await button(page, "Card style").click();
  await expect(menu.getByRole("heading", { name: "Card style", exact: true })).toBeVisible();
  await expect(page.getByLabel("Grid zoom")).toHaveCount(0);
  await button(page, "Back to view settings").click();
  await expect(button(page, "Card style")).toBeFocused();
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
  await clickDay(page, "2027-04-07");
  const row = plans(page).getByRole("button").filter({ hasText: "Morning coffee" });
  await expect(row).toContainText("Booked: Pottery studio visit");
  await expect(row).not.toContainText("Booked: Morning coffee");
});

test("tints regular visits and matches possible stops to the active theme", async ({ page }, testInfo) => {
  await open(page);
  const event = page.locator(".ag-event").filter({ hasText: "Kiyomizu-dera" }).first();
  const stops = page.locator('[data-hint="Possible stops"]').first();
  for (const theme of ["Daybreak", "Explorer", "Rosewood"]) {
    for (const mode of ["Light", "Dark"] as const) {
      await chooseLook(page, { theme, mode });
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
    await chooseLook(page, { theme });
    await button(page, "View settings").click();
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

test("every toggle looks the same", async ({ page }) => {
  await open(page);
  const look = (name: string) =>
    page.getByRole("group", { name, exact: true }).evaluate((track) => {
      const chosen = getComputedStyle(track.querySelector('[aria-pressed="true"]')!);
      const { backgroundColor, borderTopWidth, borderRadius, padding } = getComputedStyle(track);
      return {
        track: [backgroundColor, borderTopWidth, borderRadius, padding],
        chosen: [chosen.backgroundColor, chosen.color, chosen.boxShadow, chosen.borderRadius],
      };
    });
  const agenda = await look("Agenda view");
  expect(agenda.chosen[0]).not.toBe(agenda.track[0]);
  await page.getByRole("button", { name: "Add an activity on 2027-04-05" }).click();
  await button(page, "More options").click();
  expect(await look("Placement")).toEqual(agenda);
  await button(page, "Close panel").click();
  await button(page, "Activities").click();
  expect(await look("Layout")).toEqual(agenda);
  await button(page, "Profile").click();
  expect(await look("Color mode")).toEqual(agenda);
});

test("category, close and arrow icons keep one color on every screen", async ({ page }) => {
  await open(page);
  const color = (icon: Locator) => icon.first().evaluate((node) => getComputedStyle(node).color);
  const event = (name: string) =>
    page.locator(".ag-event").filter({ hasText: name }).locator(".ag-event-name > svg");
  const activity = await color(event("Bamboo grove walk"));
  const transport = await color(event("Train to Arashiyama"));
  expect(transport).not.toBe(activity);
  expect(await color(page.locator(".ag-anytime .ag-chip-title > svg"))).toBe(activity);
  expect(await color(page.locator("#planning-sidebar .library-swatch"))).toBe(activity);
  await button(page, "View settings").click();
  const close = await color(page.locator("#view-settings .lucide-x"));
  await page.keyboard.press("Escape");
  await button(page, "Profile").click();
  expect(await color(page.locator("dialog[open] .lucide-x"))).toBe(close);
  await page.keyboard.press("Escape");
  await page.locator(".tabs").getByRole("button", { name: "Activities" }).click();
  expect(await color(page.locator(".activity-row", { hasText: "Bamboo grove" }).locator("svg"))).toBe(
    activity,
  );
  await page.locator(".tabs").getByRole("button", { name: "Transport" }).click();
  expect(await color(page.locator(".leg-icon"))).toBe(transport);
  await page.locator(".tabs").getByRole("button", { name: "Stays" }).click();
  expect(await color(page.locator(".hotel-add svg"))).toBe(close);
  expect(await color(page.locator(".night-handle svg"))).toBe(close);
});
