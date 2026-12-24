import { expect, type Locator, type Page } from "@playwright/test";
import { chooseLook, line, newActivity, open, test } from "./app";
import { apart } from "./trips";

test.use({ reducedMotion: "reduce" });
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

/** Every readable text whose color is too close to what is behind it. */
const faint = (page: Page, least: number) =>
  page.evaluate((least) => {
    const canvas = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
    const rgba = (color: string) => {
      canvas.clearRect(0, 0, 1, 1);
      canvas.fillStyle = color;
      canvas.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = canvas.getImageData(0, 0, 1, 1).data;
      return [r!, g!, b!, a! / 255];
    };
    const over = (top: number[], under: number[]) =>
      [0, 1, 2].map((i) => top[i]! * top[3]! + under[i]! * (1 - top[3]!));
    const light = (color: number[]) => {
      const [r, g, b] = color.map((c) =>
        c / 255 <= 0.04045 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4,
      );
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
    };
    const found = new Set<string>();
    const texts: [Element, string][] = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode())
      texts.push([walker.currentNode.parentElement!, walker.currentNode.textContent!]);
    for (const field of document.querySelectorAll<HTMLInputElement>("input, select, textarea"))
      if (!["checkbox", "radio", "range", "color"].includes(field.type)) texts.push([field, field.value]);
    for (const [element, content] of texts) {
      const text = content.trim();
      if (!text || !element.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
      // What can't be used may be faint. A picture behind the text has no single color.
      if (element.closest(":disabled, option, .ag-sr, .trip-art, [aria-disabled=true]")) continue;
      const layers = [];
      let picture = false;
      for (let node: Element | null = element; node; node = node.parentElement) {
        const { backgroundColor, backgroundImage } = getComputedStyle(node);
        const layer = rgba(backgroundColor);
        layers.push(layer);
        if (backgroundImage !== "none") picture = true;
        if (layer[3] === 1) break;
      }
      if (picture) continue;
      const behind = layers.reverse().reduce((under, layer) => over(layer, under), [255, 255, 255]);
      const style = getComputedStyle(element);
      const [a, b] = [light(over(rgba(style.color), behind)), light(behind)];
      const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      const large =
        parseFloat(style.fontSize) >= 24 || (parseFloat(style.fontSize) >= 18.66 && +style.fontWeight >= 700);
      if (ratio < (large ? least / 1.5 : least))
        found.add(
          `${ratio.toFixed(2)} ${element.tagName}.${element.getAttribute("class")} ${text.slice(0, 30)}`,
        );
    }
    return [...found];
  }, least);

test("text is readable in every theme, light and dark", async ({ page }) => {
  await open(page, apart);
  const problems: Record<string, string[]> = {};
  const look = async (screen: string) => {
    for (const design of ["daybreak", "explorer", "rosewood", "calm"])
      for (const theme of ["light", "dark"]) {
        // The colors come from the styles alone, so there is no need to go through Profile each time.
        await page.evaluate((look) => Object.assign(document.documentElement.dataset, look), {
          design,
          theme,
        });
        // The accessible theme holds itself to the stricter level.
        const found = await faint(page, design === "calm" ? 7 : 4.5);
        if (found.length) problems[[screen, design, theme].join(" ")] = found;
      }
  };
  for (const tab of ["Activities", "Stays", "Transport", "Itinerary"]) {
    await button(page, tab).click();
    await look(tab);
  }
  await page.getByRole("button", { name: /^Separate plans for/ }).click();
  await look("Separate plans");
  await page.keyboard.press("Escape");
  await button(page, "List").click();
  await expect(page.locator(".ag-split-names")).toBeVisible();
  await look("List");
  await button(page, "Grid").click();
  await page.locator(".ag-event").filter({ hasText: "Pottery studio" }).first().click();
  await expect(button(page, "Close panel")).toBeVisible();
  await look("Visit");
  await button(page, "Profile").click();
  await look("Profile");
  await page.keyboard.press("Escape");
  // Its own category colors come only with choosing it.
  await chooseLook(page, { theme: "Calm (accessible)" });
  for (const tab of ["Activities", "Itinerary"]) {
    await button(page, tab).click();
    for (const theme of ["light", "dark"]) {
      await page.evaluate((theme) => (document.documentElement.dataset.theme = theme), theme);
      const found = await faint(page, 7);
      if (found.length) problems[[tab, "Calm chosen", theme].join(" ")] = found;
    }
  }
  expect(problems).toEqual({});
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
  for (const theme of ["Daybreak", "Explorer", "Rosewood", "Calm (accessible)"]) {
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

  // The keyboard brings them up too.
  await button(page, "Legend").focus();
  for (const label of ["Edit trip", "Manage travelers", "Share trip", "Profile"]) {
    await page.keyboard.press("Tab");
    await expect(button(page, label)).toBeFocused();
    await expect(hint).toHaveText(label);
  }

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

test("toggles, written times and toolbar icons look the same everywhere", async ({ page }) => {
  await open(page);
  await expect(button(page, "Profile")).toBeVisible();
  const header = await page
    .locator(".topbar :is(.trip-view-tools, .trip-actions) > :is(button, * > button):visible")
    .evaluateAll((all) => all.map((el) => el.getBoundingClientRect().x));
  expect(header.length).toBeGreaterThan(3);
  header.slice(1).forEach((x, i) => expect(x - header[i]!).toBeCloseTo(36));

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
  await newActivity(page, "2027-04-05");
  await line(page, "Day and time").click();
  expect(await look("Placement")).toEqual(agenda);
  await page.keyboard.press("Escape");
  expect(await look("Single or parent")).toEqual(agenda);
  await button(page, "Close panel").click();
  await button(page, "Activities").click();
  expect(await look("Layout")).toEqual(agenda);
  await button(page, "Profile").click();
  expect(await look("Color mode")).toEqual(agenda);
  await page.keyboard.press("Escape");

  for (const tab of ["Activities", "Itinerary"]) {
    await button(page, tab).click();
    for (const tool of await page.locator(".tools .tool").filter({ visible: true }).all()) {
      const [box, icon] = [(await tool.boundingBox())!, (await tool.locator("svg").first().boundingBox())!];
      expect([box.width, box.height, icon.width]).toEqual([32, 32, 16]);
    }
  }
  const time = (selector: string) =>
    page
      .locator(`.ag-board ${selector}`)
      .first()
      .evaluate((el) => {
        const s = getComputedStyle(el);
        return [s.fontFamily, s.fontSize, s.fontWeight, s.lineHeight].join(" | ");
      });
  const activity = await time(".ag-event:not(.ag-leg) .ag-event-time");
  expect(await time(".ag-leg .ag-event-time")).toBe(activity);
  expect(await time(".ag-region-header .ag-event-time")).toBe(activity);
});

test("category, booking, close and arrow icons look the same on every screen", async ({ page }) => {
  await open(page);
  const color = (icon: Locator) => icon.first().evaluate((node) => getComputedStyle(node).color);
  const event = (name: string) =>
    page.locator(".ag-event").filter({ hasText: name }).locator(".ag-event-name > svg");
  const activity = await color(event("Bamboo grove walk"));
  const transport = await color(event("Train to Arashiyama"));
  expect(transport).not.toBe(activity);
  expect(await color(page.locator(".ag-anytime .ag-chip-title > svg"))).toBe(activity);
  expect(await color(page.locator("#planning-sidebar .library-swatch"))).toBe(activity);
  const mark = (scope: Locator) =>
    scope
      .locator(".booking-mark")
      .first()
      .evaluate((el) => [
        getComputedStyle(el.querySelector("svg")!).fill,
        el.querySelector("svg")!.getBoundingClientRect().width,
      ]);
  const booked = await mark(page.locator(".ag-event").filter({ hasText: "Pottery studio" }));
  expect(await mark(page.locator(".ag-stays"))).toEqual(booked);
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
  expect(await mark(page.locator(".night-cells"))).toEqual(booked);
  expect(await color(page.locator(".hotel-add svg"))).toBe(close);
  expect(await color(page.locator(".night-handle svg"))).toBe(close);
});

test("every tab puts its title, plus and search in the same place, and every panel has one width", async ({
  page,
}) => {
  await open(page);
  const view = page.locator(".collection-view");
  const places: Record<string, unknown>[] = [];
  for (const [tab, plus] of [
    ["Activities", "New activity"],
    ["Transport", "Add transport"],
    ["Stays", "Add stay"],
  ] as const) {
    await button(page, tab).click();
    await expect(view.locator("h2").first()).toHaveText(tab);
    const action = (await view.getByRole("button", { name: plus, exact: true }).boundingBox())!;
    const title = (await view.locator(".collection-title").first().boundingBox())!;
    const search = (await view.locator(".search-input").filter({ visible: true }).boundingBox())!;
    places.push({
      plus: [Math.round(action.x - title.x - title.width), action.y, action.width, action.height],
      search: [search.x, search.width, search.height],
      // Saved hotels start lower, under the nights.
      top: tab === "Stays" ? places[0]!.top : search.y,
    });
  }
  expect(places[1]).toEqual(places[0]);
  expect(places[2]).toEqual(places[0]);
  await button(page, "Itinerary").click();
  const panel = page.locator(".activity-panel:not([hidden])");
  const width = async () => (await panel.boundingBox())!.width;
  await page.getByRole("button", { name: /^Morning coffee,/ }).press("Enter");
  await expect(panel.getByRole("heading", { name: "Morning coffee" })).toBeVisible();
  const visit = await width();
  await button(page, "Close panel").click();
  await page.locator("aside .idea-card").filter({ hasText: "Kyoto Railway Museum" }).click();
  await expect(panel.getByRole("heading", { name: "Kyoto Railway Museum" })).toBeVisible();
  expect(await width()).toBe(visit);
  await page.locator('[data-ag-overnight="2027-04-06"] .ag-chip-title').click();
  await expect(panel.getByRole("heading", { name: "Hana House" })).toBeVisible();
  expect(await width()).toBe(visit);
  await page
    .getByRole("button", { name: /^Train to Arashiyama/ })
    .first()
    .press("Enter");
  await expect(panel.getByRole("heading", { name: "Train to Arashiyama" })).toBeVisible();
  expect(await width()).toBe(visit);
});

test("the rows above the hours are named by an icon and its hint", async ({ page }) => {
  await open(page);
  const rows = page.locator(".ag-gutter");
  for (const name of ["Stay", "Anytime"]) {
    await rows.getByLabel(name, { exact: true }).hover();
    await expect(page.locator(".hint")).toHaveText(name);
    await expect(rows.getByText(name, { exact: true })).toHaveCount(0);
  }
});
