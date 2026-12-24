import { expect, type Page } from "@playwright/test";
import { newRow } from "../lib/model";
import { addTravelers } from "../lib/planning";
import { sampleTrip } from "../lib/sampleTrip";
import { open, test, viewAs, viewer } from "./app";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

test("the day in view stays the same for another traveler, section or visit", async ({ page, context }) => {
  const people = ["local-traveler", "Maya"].map((id) => ({ ...newRow(sampleTrip, id), name: id }));
  await open(page, addTravelers(sampleTrip, people));
  const tuesday = page.locator('[data-ag-header="2027-04-06"]');
  await button(page, "View settings").click();
  await page.getByLabel("Visible days").selectOption("3");
  await page.keyboard.press("Escape");
  await button(page, "Next day").click();
  await expect(tuesday).toHaveAttribute("data-working", "true");
  await viewAs(page, "Maya");
  await expect(tuesday).toHaveAttribute("data-working", "true");
  await button(page, "Activities").click();
  await button(page, "Itinerary").click();
  await page.reload();
  await expect(viewer(page)).toHaveText("Maya");
  await expect(tuesday).toHaveAttribute("data-working", "true");
  // Another window starts with yourself.
  const other = await context.newPage();
  await open(other);
  await expect(viewer(other)).toHaveText("Alex");
});

test("quick clicks on Next day all count", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 800 });
  await open(page);
  await expect(button(page, "Next day")).toBeEnabled();
  const left = () => page.locator(".ag-scroll").evaluate((el) => el.scrollLeft);
  const days = await page
    .locator("[data-ag-header]")
    .evaluateAll((els) => els.map((e) => (e as HTMLElement).offsetLeft));
  const next = (await button(page, "Next day").boundingBox())!;
  for (let i = 0; i < 2; i++) await page.mouse.click(next.x + 8, next.y + 8);
  await expect.poll(left).toBe(days[2] - days[0]);
  await page.waitForTimeout(400);
  expect(await left()).toBe(days[2] - days[0]);
});

test("browsers are told not to show the app inside another site", async ({ request }) => {
  for (const path of ["/", "/share/" + "0".repeat(64)]) {
    const headers = (await request.get(path)).headers();
    expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(headers["x-content-type-options"]).toBe("nosniff");
  }
});
