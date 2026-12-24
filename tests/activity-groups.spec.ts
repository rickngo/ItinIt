import { expect, type Page } from "@playwright/test";
import { choose, menuButton, open, test } from "./app";
import { sampleTrip } from "../lib/sampleTrip";

test.use({ viewport: { width: 1280, height: 800 }, reducedMotion: "reduce" });
const button = (p: Page, name: string) => p.getByRole("button", { name, exact: true });
const group = (p: Page) => menuButton(p, "Group");

async function start(page: Page, trip = sampleTrip) {
  await open(page, trip);
  await button(page, "Activities").click();
}

test("search starts at the top and keyboard hints distinguish group and repeat actions", async ({ page }) => {
  await start(page);
  await choose(page, "Group", "Region");
  await group(page).press("Enter");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("radio", { name: "Region", exact: true })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(button(page, "Expand all")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(group(page)).toBeFocused();
  const scroll = page.locator(".activity-scroll");
  await scroll.evaluate((el) => (el.scrollTop = 360));
  await page.getByLabel("Search activities", { exact: true }).fill("a");
  await expect.poll(() => scroll.evaluate((el) => el.scrollTop)).toBe(0);
  const repeat = button(page, "Add another visit to Bamboo grove walk");
  await repeat.focus();
  await expect(page.locator(".hint")).toHaveText("Add another visit");
  await repeat.press("Enter");
  await expect(button(page, "Add visit")).toBeVisible();
  await expect(page.getByLabel("Visit notes")).toHaveValue("");
});
