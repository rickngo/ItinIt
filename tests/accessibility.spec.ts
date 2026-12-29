import { AxeBuilder } from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";
import { account, line, open, test, tripId } from "./app";
import { rpc } from "./cloudFixture";

test.use({ reducedMotion: "reduce" });

/** Smaller on purpose, or larger than axe can see. */
const small = {
  ".ag-resize": "Times can also be typed, and a larger handle would cover short cards.",
  ".ag-add-gap": "A time slot can also be chosen behind the day’s plus.",
  ".inline-value": "An invisible edge makes it 24 pixels high.",
};

/** The rules of WCAG 2.2, levels A and AA, and axe’s own advice. */
async function check(page: Page, where: string) {
  await expect(page.locator("h1").first()).toBeAttached();
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
    // Still a trial in axe. Spoken names say what the shown words mean, such as “Edit region for Gion”.
    // Small windows are forms with a spoken name, which screen readers announce as a group.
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
