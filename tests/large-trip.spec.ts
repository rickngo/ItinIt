import { expect, type Page } from "@playwright/test";
import { tripDays } from "../lib/model";
import { open, saved, test } from "./app";
import { lisbon, plan } from "./trips";

const hours = ["09:00", "11:00", "13:00", "15:00", "18:00"];
const empty = { ...lisbon("Long trip"), endDate: "2027-06-13" };
const trip = tripDays(empty).reduce(
  (all, day, d) =>
    hours.reduce((trip, time, i) => plan(trip, `Stop ${d * hours.length + i + 1}`, day, time), all),
  empty,
);
const days = tripDays(trip);

const remember = (page: Page) =>
  page.evaluate(() => {
    const drawn = (element: Element) => {
      const key = Object.keys(element).find((name) => name.startsWith("__reactProps$"))!;
      return (element as unknown as Record<string, unknown>)[key];
    };
    const before = new Map(
      [...document.querySelectorAll("[data-ag-day], [data-ag-day] *")].map((element) => [
        element,
        drawn(element),
      ]),
    );
    Object.assign(window, {
      redrawnDays: () => [
        ...new Set(
          [...before]
            .filter(([element, props]) => element.isConnected && drawn(element) !== props)
            .map(([element]) => element.closest<HTMLElement>("[data-ag-day]")!.dataset.agDay),
        ),
      ],
    });
    return before.size;
  });
const redrawn = (page: Page) =>
  page.evaluate(() => (window as unknown as { redrawnDays: () => string[] }).redrawnDays());

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true }).filter({ visible: true }).first();
const stop = (page: Page, n: number) =>
  page.locator(".ag-event").filter({ has: page.getByText(`Stop ${n}`, { exact: true }) });

test.beforeEach(async ({ page }) => {
  await open(page, trip);
  await saved(page);
  await expect(stop(page, 1)).toBeVisible();
  await page.waitForLoadState("networkidle");
});

for (const [size, width] of [
  ["desktop", 1440],
  ["phone", 390],
] as const)
  test(`opening windows, panels and sections redraws no day on a ${size}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await expect(stop(page, 1)).toBeVisible();
    expect(await remember(page)).toBeGreaterThan(1000);

    if (size === "phone") await button(page, "More").click();
    await button(page, "Profile").click();
    await page.getByRole("dialog", { name: "Profile" }).getByRole("button", { name: "Cancel" }).click();
    await stop(page, 1).getByRole("button").first().click();
    await button(page, "Close panel").click();
    await button(page, "Stays").click();
    await button(page, "Itinerary").click();
    await expect(stop(page, 1)).toBeVisible();
    expect(await redrawn(page)).toEqual([]);
  });

test("choosing a plan redraws only its day", async ({ page }) => {
  await button(page, "Select").click();
  await stop(page, 1).getByRole("button").first().click();
  await remember(page);
  await stop(page, 8).getByRole("button").first().click();
  await expect(page.getByText("2 selected")).toBeVisible();
  expect(await redrawn(page)).toEqual([days[1]]);
});

test("dragging redraws only the days it touches", async ({ page }) => {
  await remember(page);
  const from = (await stop(page, 2).boundingBox())!;
  const to = (await stop(page, 8).boundingBox())!;
  await page.mouse.move(from.x + 40, from.y + 8);
  await page.mouse.down();
  await page.mouse.move(from.x + 60, from.y + 30, { steps: 4 });
  await page.mouse.move(to.x + 40, to.y - 30, { steps: 8 });
  await expect(page.locator(".ag-drop-line")).toBeVisible();
  expect((await redrawn(page)).sort()).toEqual(days.slice(0, 2));
  await page.keyboard.press("Escape");
  await page.mouse.up();
});

test("days far off screen are skipped, and drawn when the calendar gets there", async ({ page }) => {
  const last = page.locator(`[data-ag-day="${days.at(-1)}"]`);
  await expect(last).toHaveAttribute("data-far");
  await expect(page.locator(`[data-ag-day="${days[0]}"]`)).not.toHaveAttribute("data-far");
  await page.locator(".ag-scroll").evaluate((box) => (box.scrollLeft = box.scrollWidth));
  await expect(last).not.toHaveAttribute("data-far");
  await expect(stop(page, trip.visits.length)).toBeInViewport();
});
