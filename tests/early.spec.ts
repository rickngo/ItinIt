import { expect, type Page } from "@playwright/test";
import { makeRange, newId, type Trip } from "../lib/model";
import { planSeparately, saveTransport } from "../lib/planning";
import { hourTop, open, test } from "./app";
import { apart, plan } from "./trips";
import { idFor } from "./ids";

test.use({ reducedMotion: "reduce" });
const grid = (page: Page) => page.getByLabel("Scroll through trip days and hours");
const column = (page: Page, day: string) => page.locator(`[data-ag-day="${day}"]`);

/** Three days with something that starts before the calendar opens, at 7 AM. */
function earlyStarts(): Trip {
  const { timeZone } = apart;
  const planned = plan(
    plan(apart, "Market walk", "2027-04-09", "05:00", { endTime: "11:00", booked: true }),
    "Old town",
    "2027-04-10",
    "05:00",
    { endTime: "15:00", holds: true },
  );
  const old = planned.visits.findLast((visit) => visit.holds)!;
  const inside = plan(planned, "Castle", "2027-04-10", "12:00", { endTime: "13:00", parentId: old.id });
  const flown = saveTransport(inside, undefined, [
    {
      id: newId(),
      mode: { name: "Flight", type: "Flight" as const },
      route: { from: "YVR", to: "CAN" },
      date: "2027-04-07",
      arrivalDate: "2027-04-07",
      departureZone: timeZone,
      arrivalZone: timeZone,
      time: makeRange("2027-04-07", "00:20", "14:30", timeZone),
      booked: true,
    },
  ]);
  return planSeparately(flown, {
    time: makeRange("2027-04-08", "04:00", "16:00", timeZone),
    forId: idFor("Maya"),
    joining: [idFor("Maya")],
    guests: [],
    action: "fresh",
    choices: {},
    keepBookings: true,
  });
}

test("what starts before the calendar opens says what it is where the calendar opens", async ({ page }) => {
  await open(page, earlyStarts());
  const says = {
    flight: column(page, "2027-04-07").locator(".ag-leg .ag-event-name"),
    booked: column(page, "2027-04-07").locator(".ag-leg .ag-marks"),
    plans: column(page, "2027-04-08").locator(".ag-separate-plans-edge svg").first(),
    initials: column(page, "2027-04-08").locator(".ag-separate-plans-edge .avatar").first(),
    visit: column(page, "2027-04-09")
      .locator(".ag-event", { hasText: "Market walk" })
      .locator(".ag-event-name"),
    parent: column(page, "2027-04-10").locator(".ag-parent-heading .ag-event-name"),
  };
  await expect(says.flight).toBeAttached();
  const tops = async () => {
    const hours = await grid(page).evaluate(
      (el) => el.getBoundingClientRect().top + parseFloat(el.style.scrollPaddingTop),
    );
    const found: Record<string, number> = {};
    for (const [name, words] of Object.entries(says))
      found[name] = Math.round((await words.boundingBox())!.y - hours);
    return found;
  };
  const atOpening = await tops();
  for (const [name, top] of Object.entries(atOpening)) {
    expect(top, name).toBeGreaterThanOrEqual(0);
    expect(top, name).toBeLessThan(45);
  }
  await grid(page).evaluate((el) => (el.scrollTop += 60));
  expect(await tops()).toEqual(atOpening);

  const four = await hourTop(page, "4 PM");
  await grid(page).evaluate((el, top) => (el.scrollTop = top), four);
  const flight = (await column(page, "2027-04-07").locator(".ag-leg").boundingBox())!;
  const name = (await says.flight.boundingBox())!;
  expect(name.y + name.height).toBeLessThanOrEqual(flight.y + flight.height);
});

test("separate plans that began earlier open where they are, with their hours in view", async ({ page }) => {
  await open(page, earlyStarts());
  const day = column(page, "2027-04-08");
  const mark = day.locator("button.ag-separate-plans-edge");
  await expect(mark).toBeAttached();
  const top = () => grid(page).evaluate((el) => el.scrollTop);
  const before = await top();
  expect(before).toBeGreaterThan(0);
  const y = await grid(page).evaluate(
    (el) => el.getBoundingClientRect().top + parseFloat(el.style.scrollPaddingTop) + 20,
  );
  await page.mouse.click((await mark.boundingBox())!.x + 12, y);
  const hours = day.getByRole("button", { name: "Edit separate plans" });
  await expect(hours).toHaveText("4:00 AM–4:00 PM");
  await expect(hours).toBeInViewport({ ratio: 1 });
  expect((await hours.boundingBox())!.y).toBeLessThan(y + 20);
  expect(await top()).toBe(before);
  await page.keyboard.press("Escape");
  await expect(hours).toHaveCount(0);
  expect(await top()).toBe(before);
});
