import { expect, type Page } from "@playwright/test";
import { open, read, test } from "./app";
import { saveTransport } from "../lib/planning";
import { again, away, dayFlightHome, flight, nightFlightHome, saturday, vancouver } from "./dayTwice";

test.use({ reducedMotion: "reduce" });
const column = (page: Page, day: string) => page.locator(`[data-ag-day="${day}"]`);
const card = (page: Page, day: string, name: string) =>
  column(page, day).locator(".ag-event").filter({ hasText: name });

async function toTheEnd(page: Page) {
  await column(page, again).waitFor();
  await page.getByLabel("Scroll through trip days and hours").evaluate((el) => {
    el.scrollLeft = el.scrollWidth;
    el.scrollTop = el.scrollHeight;
  });
}

test("a landing card ends at the landing, and every line of the flight’s cards shows", async ({ page }) => {
  await open(page, nightFlightHome());
  await toTheEnd(page);
  const landing = (await card(page, again, "Lands at YVR").boundingBox())!;
  const line = (await column(page, again).locator(".ag-zone").boundingBox())!;
  expect(Math.abs(landing.y + landing.height - line.y)).toBeLessThan(4);
  for (const flight of [card(page, again, "Lands at YVR"), card(page, saturday, "Departs CAN")])
    expect(
      await flight.evaluate((el) => {
        const times = el.querySelector(".ag-leg-times")!.getBoundingClientRect();
        return el.getBoundingClientRect().bottom - times.bottom;
      }),
    ).toBeGreaterThanOrEqual(2);
});

test("a plan can be dragged to the same time on the second day, and back", async ({ page }) => {
  await open(page, dayFlightHome());
  await toTheEnd(page);
  for (const [from, to, zone] of [
    [saturday, again, vancouver],
    [again, saturday, "Asia/Tokyo"],
  ] as const) {
    const box = (await card(page, from, "Temple").boundingBox())!;
    const target = (await column(page, to).boundingBox())!;
    await card(page, from, "Temple").dragTo(column(page, to), {
      sourcePosition: { x: 12, y: 8 },
      targetPosition: { x: 95, y: box.y - target.y + 8 },
    });
    await expect(card(page, to, "Temple")).toBeVisible();
    await expect(card(page, from, "Temple")).toHaveCount(0);
    expect((await read(page)).visits[0]!.time.start.zone).toBe(zone);
  }
});

test("a day in the air has no name, and still opens its plans in a narrow column", async ({ page }) => {
  await page.setViewportSize({ width: 1162, height: 800 });
  const [here, there] = ["America/Vancouver", "Asia/Shanghai"];
  const trip = saveTransport(away("Guangzhou", there, "2027-03-08"), undefined, [
    flight("YVR", "CAN", ["2027-03-04", "00:20", here], ["2027-03-05", "05:35", there]),
  ]);
  await open(page, trip);
  const head = (day: string) => page.locator(`[data-ag-header="${day}"] .ag-place`).first();
  await expect(head("2027-03-05")).toContainText("Guangzhou");
  await expect(head("2027-03-06")).toContainText("Guangzhou");
  const flying = head("2027-03-04");
  await expect(flying).toHaveText("");
  await expect(flying.locator("svg")).toBeVisible();
  await flying.click();
  await expect(page.locator(".day-places:popover-open")).toContainText("Flight");
});
