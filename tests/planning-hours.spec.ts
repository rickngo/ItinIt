import { expect, type Page } from "@playwright/test";
import { newId, newRow, ticketEndpoint, type Trip } from "../lib/model";
import { saveTransport } from "../lib/planning";
import { sampleTrip } from "../lib/sampleTrip";
import { open, test, tick } from "./app";
import { flight, nightFlightHome, vancouver } from "./dayTwice";
import { plan } from "./trips";

test.use({ reducedMotion: "reduce" });
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const day = (page: Page, date = "2027-04-05") => page.locator(`[data-ag-day="${date}"]`);
const grid = (page: Page) => page.getByLabel("Scroll through trip days and hours");
async function openSettings(page: Page) {
  if (!(await page.locator("#view-settings").isVisible())) await button(page, "View settings").click();
}

test("the calendar opens at the planning hours, with a row for earlier plans", async ({ page }) => {
  const early = plan(sampleTrip, "Night market", "2027-04-06", "00:20", { endTime: "02:00" });
  await open(page, plan(early, "Sunrise walk", "2027-04-06", "05:15", { endTime: "06:00" }));
  const card = page.locator(".ag-event").filter({ hasText: "Night market" });
  const row = page.locator(".ag-earlier");
  const names = row.locator("[data-name]");
  const firstHour = (hour: string) =>
    expect
      .poll(async () => {
        const { y, height } = (await row.boundingBox())!;
        return Math.abs((await tick(page, hour).boundingBox())!.y - y - height);
      })
      .toBeLessThanOrEqual(1);
  await expect(card).not.toBeInViewport();
  await firstHour("7 AM");
  await expect(names).toHaveText(["Night market"]);
  await button(page, "Show 1 more on Apr 6").click();
  await expect(names).toHaveText(["Night market", "Sunrise walk"]);
  await firstHour("7 AM");
  await button(page, "Earlier").click();
  await expect(names).toHaveText(["Night market"]);
  await button(page, "Anytime").click();
  await firstHour("7 AM");
  for (const zoom of ["Compact", "Detailed", "Fit day"]) {
    await openSettings(page);
    await page.getByLabel("Grid zoom").selectOption(zoom);
    await firstHour("7 AM");
  }
  await openSettings(page);
  await page.getByLabel("Start", { exact: true }).selectOption({ label: "9:00 AM" });
  await firstHour("9 AM");
  await page.keyboard.press("Escape");
  await button(page, "Activities").click();
  await page.reload();
  await button(page, "Itinerary").click();
  await firstHour("9 AM");
  await grid(page).evaluate((el) => (el.scrollTop = 0));
  await firstHour("12 AM");
  await expect(card).toBeInViewport();
  await button(page, "12:20 AM Night market").click();
  await expect(page.locator(".activity-panel:not([hidden])")).toContainText("Night market");
});

test("flights show their times in full, also one that lands before it leaves", async ({ page }) => {
  const [shanghai, vancouver] = ["Asia/Shanghai", "America/Vancouver"];
  type Stop = [day: string, time: string, zone: string];
  const flight = (from: string, to: string, leaves: Stop, lands: Stop) => ({
    id: newId(),
    type: "Flight" as const,
    route: { from, to },
    time: { start: ticketEndpoint(...leaves), end: ticketEndpoint(...lands) },
  });
  const legs = [
    flight("HAN", "CAN", ["2027-04-10", "19:45", "Asia/Bangkok"], ["2027-04-10", "22:35", shanghai]),
    flight("CAN", "YVR", ["2027-04-11", "00:30", shanghai], ["2027-04-10", "21:25", vancouver]),
  ];
  const trip: Trip = { ...sampleTrip, transport: [{ ...newRow(sampleTrip), legs }] };
  await open(page, trip);
  const cards = page.locator('[data-ag-day^="2027-04-10"] .ag-leg');
  await expect(cards).toHaveCount(3);
  for (const zoom of ["Compact", "Comfortable", "Detailed"]) {
    await openSettings(page);
    await page.getByLabel("Grid zoom").selectOption(zoom);
    await page.keyboard.press("Escape");
    for (const card of await cards.all()) {
      const cut = await card.evaluate((el) => {
        const card = el.getBoundingClientRect();
        const words = document.createRange();
        words.selectNodeContents(el.querySelector(".ag-event-time")!);
        const lines = [...el.querySelector(".ag-event-title")!.children];
        const lowest = Math.max(...lines.map((line) => line.getBoundingClientRect().bottom));
        return words.getBoundingClientRect().right > card.right || lowest > card.bottom;
      });
      expect(cut, zoom).toBe(false);
    }
    const landing = cards.filter({ hasText: "Lands at YVR" }).locator(".ag-event-time");
    await expect(landing).toHaveText("12:30 AM → 9:25 PM", { useInnerText: true });
  }
});

test("planning hours ending at 2 AM run each day 2 AM to 2 AM, keep Earlier rows, and align List view", async ({
  page,
}) => {
  const { timeZone } = sampleTrip;
  const leg = (from: string, to: string, d1: string, t1: string, d2: string, t2: string) => ({
    id: newId(),
    type: "Flight" as const,
    route: { from, to },
    time: { start: ticketEndpoint(d1, t1, timeZone), end: ticketEndpoint(d2, t2, timeZone) },
  });
  let trip: Trip = {
    ...sampleTrip,
    transport: [
      { ...newRow(sampleTrip), legs: [leg("SFO", "LAX", "2027-04-06", "00:20", "2027-04-06", "01:45")] },
      { ...newRow(sampleTrip), legs: [leg("LAX", "SFO", "2027-04-07", "22:00", "2027-04-08", "06:30")] },
    ],
  };
  trip = plan(trip, "Midnight ramen", "2027-04-06", "00:30", { endTime: "01:15" });
  await open(page, trip);
  await openSettings(page);
  await page.getByLabel("End", { exact: true }).selectOption({ label: "2:00 AM" });
  await page.keyboard.press("Escape");

  const ticks = page.locator(".ag-tick");
  await expect(ticks.first()).toHaveText("2 AM");
  await expect(ticks.nth(-2)).toContainText("12 AM");
  await expect(ticks.last()).toHaveText("1 AM");
  const earlierRow = page.locator(".ag-earlier");
  await expect(earlierRow).toContainText("12:20 AM");
  await expect(earlierRow).toContainText("SFO → LAX");

  const alignedAt7 = () =>
    expect
      .poll(async () => {
        const box = (await earlierRow.boundingBox())!;
        return Math.abs((await tick(page, "7 AM").boundingBox())!.y - (box.y + box.height));
      })
      .toBeLessThanOrEqual(2);
  await alignedAt7();
  await openSettings(page);
  await page.getByLabel("Grid zoom").selectOption("Fit day");
  await alignedAt7();
  await page.getByLabel("Grid zoom").selectOption("Comfortable");
  await page.keyboard.press("Escape");

  const mon = day(page, "2027-04-05");
  const tue = day(page, "2027-04-06");
  const sfo = mon.locator(".ag-event", { hasText: "SFO → LAX" });
  const ramen = mon.locator(".ag-event", { hasText: "Midnight ramen" });
  await sfo.scrollIntoViewIfNeeded();
  await expect(sfo).toBeVisible();
  await expect(ramen).toBeVisible();
  const wed = day(page, "2027-04-07");
  const thu = day(page, "2027-04-08");
  const wedLeg = (await wed.locator(".ag-leg", { hasText: "LAX → SFO" }).boundingBox())!;
  const wedBox = (await wed.boundingBox())!;
  expect(wedBox.y + wedBox.height - (wedLeg.y + wedLeg.height)).toBeLessThan(6);
  const thuLeg = (await thu.locator(".ag-leg", { hasText: "LAX → SFO" }).boundingBox())!;
  const thuBox = (await thu.boundingBox())!;
  expect(thuLeg.y - thuBox.y).toBeLessThan(6);

  await grid(page).evaluate((el) => (el.scrollTop = 0));
  const twoAm = (await tick(page, "2 AM").boundingBox())!;
  const earlierBox = (await earlierRow.boundingBox())!;
  expect(Math.abs(twoAm.y - (earlierBox.y + earlierBox.height))).toBeLessThanOrEqual(2);

  await page.getByRole("button", { name: "Resize Midnight ramen", exact: true }).press("ArrowDown");
  await button(page, "Keep overlap").click();
  await expect(ramen.locator(".ag-event-title")).toHaveAccessibleName(/12:30 AM \+1–1:30 AM \+1/);

  await ticks.nth(-2).scrollIntoViewIfNeeded();
  const tickBox = (await ticks.nth(-2).boundingBox())!;
  const halfPast = tickBox.y + tickBox.height * 0.6;
  const tueX = (await tue.boundingBox())!.x + 80;
  await page.mouse.click(tueX, halfPast);
  await expect(page.getByRole("group", { name: /at 12:30 AM \+1$/ })).toBeVisible();
  await page.keyboard.press("Escape");

  await button(page, "List").click();
  await expect(mon.locator(".ag-event", { hasText: "SFO → LAX" })).toBeVisible();
  await expect(tue.locator(".ag-event", { hasText: "SFO → LAX" })).toHaveCount(0);
});

test("a Day 1 plan before 2 AM stays on Day 1 and scrolls up to 12 AM", async ({ page }) => {
  const { timeZone, startDate } = sampleTrip;
  const trip: Trip = {
    ...sampleTrip,
    transport: [
      {
        ...newRow(sampleTrip),
        legs: [
          {
            id: newId(),
            type: "Flight",
            route: { from: "YVR", to: "HND" },
            time: {
              start: ticketEndpoint(startDate, "00:20", timeZone),
              end: ticketEndpoint(startDate, "01:45", timeZone),
            },
          },
        ],
      },
    ],
  };
  await open(page, trip);
  await openSettings(page);
  await page.getByLabel("End", { exact: true }).selectOption({ label: "2:00 AM" });
  await page.keyboard.press("Escape");
  await expect(page.locator("[data-ag-day]").first()).toHaveAttribute("data-ag-day", startDate);
  await expect(page.locator(".ag-tick").first()).toHaveText("12 AM");
  await expect(day(page, startDate).locator(".ag-event", { hasText: "YVR → HND" })).toBeAttached();
});

test("at default planning hours, a date-line flight past midnight keeps every day and List view consistent", async ({
  page,
}) => {
  const trip = saveTransport(nightFlightHome(), undefined, [
    flight("YVR", "CAN", ["2027-03-04", "00:20", vancouver], ["2027-03-05", "05:35", "Asia/Shanghai"]),
  ]);
  await open(page, trip);

  const ticks = page.locator(".ag-tick");
  await expect(ticks.first()).toHaveText("2 AM");
  await expect(ticks.nth(-2)).toContainText("12 AM");
  await expect(ticks.last()).toHaveText("1 AM");
  const mar3 = day(page, "2027-03-03");
  const mar4 = day(page, "2027-03-04");
  await expect(mar3.locator(".ag-event", { hasText: "Departs YVR" })).toBeAttached();
  const transit = mar4.locator(".ag-leg", { hasText: "In transit" });
  await transit.scrollIntoViewIfNeeded();
  const colBox = (await mar4.boundingBox())!;
  const cardBox = (await transit.boundingBox())!;
  expect(colBox.y + colBox.height - (cardBox.y + cardBox.height)).toBeLessThan(6);
  const earlierRow = page.locator(".ag-earlier");
  await expect(earlierRow).toContainText("12:20 AM");
  await expect(earlierRow).toContainText("5:35 AM");

  await button(page, "List").click();
  await expect(mar3.locator(".ag-event", { hasText: "Departs YVR" })).toBeVisible();
  await expect(mar4.locator(".ag-event", { hasText: "Departs YVR" })).toHaveCount(0);
});

test("in Fit day, a short gap at the end of a day adds nothing to scroll", async ({ page }) => {
  await open(page, plan(sampleTrip, "Late show", "2027-04-06", "21:00", { endTime: "23:50" }));
  await openSettings(page);
  await page.getByLabel("Grid zoom").selectOption("Fit day");
  await page.keyboard.press("Escape");
  await expect(day(page, "2027-04-06").locator('.ag-gap[data-last="true"]')).toHaveCount(1);
  await expect
    .poll(() => grid(page).evaluate((el) => el.scrollHeight - el.clientHeight - el.scrollTop))
    .toBeLessThanOrEqual(1);
});
