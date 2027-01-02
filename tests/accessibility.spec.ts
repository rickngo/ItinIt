import { AxeBuilder } from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";
import { account, line, open, test, tripId } from "./app";
import { rpc } from "./cloudFixture";
import { standInForGoogle } from "./googleStandIn";

test.use({ reducedMotion: "reduce" });

const small = {
  ".ag-resize": "Times can also be typed, and a larger handle would cover short cards.",
  ".ag-add-gap": "A time slot can also be chosen behind the day’s plus.",
  ".inline-value": "An invisible edge makes it 24 pixels high.",
};

async function check(page: Page, where: string) {
  await expect(page.locator("h1").first()).toBeAttached();
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
    // Outside: This rule is still a trial in axe.
    .disableRules(["label-content-name-mismatch", "aria-allowed-role"])
    .analyze();
  const found: string[] = [];
  for (const { id, nodes } of violations)
    for (const { target } of nodes) {
      const control = page.locator(target.join(" ")).and(page.locator(Object.keys(small).join(", ")));
      if (id !== "target-size" || !(await control.count())) found.push(`${id}: ${target.join(" ")}`);
    }
  expect.soft(found, where).toEqual([]);
}

const button = (page: Page, name: string | RegExp) =>
  page
    .getByRole("button", { name, exact: typeof name === "string" })
    .filter({ visible: true })
    .first();
const close = (page: Page) => page.keyboard.press("Escape");

test("every section, panel and window on a desktop follows WCAG", async ({ page }) => {
  test.slow();
  await open(page);
  await check(page, "Itinerary");
  await button(page, /^Morning coffee,/).click();
  await check(page, "An open activity");
  await line(page, "Notes").click();
  await check(page, "A small window");
  await close(page);
  for (const section of ["Activities", "Stays", "Transport"]) {
    await button(page, section).click();
    await check(page, section);
  }
  await button(page, "Itinerary").click();
  await page.locator(".ag-add").first().click();
  await check(page, "Add activity");
  await close(page);
  for (const window of ["Profile", "Share trip", "Send feedback", "Plan separately", "Add transport"]) {
    await button(page, window).click();
    await check(page, window);
    await close(page);
  }
});

test("the map follows WCAG beside the calendar and on the Activities page, light and dark", async ({
  page,
}) => {
  await standInForGoogle(page, (wanted) => {
    const words = JSON.stringify(wanted);
    if ("area" in wanted)
      return words.includes("Gion") ? { south: 35.2, west: 135.69, north: 35.3, east: 135.71 } : null;
    return words.includes("soba") ? null : { latitude: 35 + words.length / 100, longitude: 135.7 };
  });
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    await open(page);
    await button(page, "Map").click();
    await expect(page.locator(".map-pin").first()).toBeVisible();
    await page.getByText(/^Not on the map/).click();
    await check(page, "Map beside the calendar, " + colorScheme);
    await button(page, "Activities").click();
    await button(page, "Map view").click();
    await expect(page.locator(".map-pin").first()).toBeVisible();
    await check(page, "Map on the Activities page, " + colorScheme);
    await button(page, "List view").click();
    await button(page, "Itinerary").click();
  }
});

test("Profile, Share and the itinerary on a phone follow WCAG", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 780 });
  await open(page);
  await check(page, "Itinerary");
  for (const window of ["Profile", "Share trip", "Send feedback"]) {
    await button(page, "More").click();
    await check(page, "More");
    await button(page, window).click();
    await check(page, window);
    await close(page);
  }
});

test("the pages without a trip follow WCAG", async ({ page }) => {
  await open(page);
  const token = await rpc(account(page), "change_view_link", tripId(page), "create");
  await page.goto("/share/" + token);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await check(page, "A view link");
  await page.goto("/share/old");
  await check(page, "An old view link");
  await page.goto("/nowhere");
  await check(page, "A wrong address");
});
