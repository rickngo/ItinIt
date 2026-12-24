import { expect, type Page, type Locator } from "@playwright/test";
import { open, read, test } from "./app";
import { emptyTrip, makeRange, newRow, ticketEndpoint, validateTrip, type Trip } from "../lib/model";
import { saveJourney, type LegPlan } from "../lib/planning";
import { coverage } from "../lib/accommodation";
import { sampleTrip } from "../lib/sampleTrip";

const date = "2027-04-05";
function trip(group = false) {
  const t = emptyTrip({ ...sampleTrip, id: "fictional", title: "Tokyo connections" });
  if (group)
    t.travelers = ["Alex", "Maya"].map((name, i) => ({ ...newRow(t, i ? "maya" : "local-traveler"), name }));
  return t;
}
const btn = (p: Page | Locator, name: string) => p.getByRole("button", { name, exact: true });
const add = (p: Page) => editor(p).getByRole("button", { name: "Add transport", exact: true });
const editor = (p: Page) => p.locator(".journey-panel:visible");
const leg = (p: Page, i = 0) => editor(p).getByRole("group", { name: "Part " + (i + 1) });
async function start(p: Page, t = trip()) {
  await open(p, t);
  await btn(p, "Transport").click();
  await btn(p, "Add transport").click();
}
async function route(l: Locator, from: string, to: string, departure?: string, arrival?: string) {
  await l.getByLabel("From", { exact: true }).fill(from);
  await l.getByLabel("To", { exact: true }).fill(to);
  if (departure) await l.getByLabel("Departure time", { exact: true }).fill(departure);
  if (arrival) await l.getByLabel("Arrival time", { exact: true }).fill(arrival);
}

test("saves an untimed train, schedules it by sidebar drag only once and reopens its details", async ({
  page: p,
}) => {
  await start(p);
  await route(leg(p), "Tokyo", "Kyoto");
  await leg(p).getByText("Notes & booking").click();
  await leg(p).getByLabel("Train number").fill("Test 21");
  await leg(p).getByRole("textbox", { name: "Notes", exact: true }).fill("Meet at north gate");
  await add(p).click();
  const row = p.getByRole("button", { name: /Tokyo → Kyoto/ });
  await expect(row).toContainText("Anytime");
  await expect(row).not.toContainText(/Anytime.*Anytime/s);
  const before = await read(p);
  expect(before.visits).toHaveLength(0);
  expect(coverage(before)[0].status).toBe("Needs accommodation");
  await btn(p, "Itinerary").click();
  await p.reload();
  await p.getByLabel("Library type").selectOption("transport");
  await expect(row).toHaveAttribute("draggable", "true");
  const day = p.locator('[data-ag-day="2027-04-06"]');
  await row.dragTo(day, { targetPosition: { x: 40, y: 20 } });
  await expect(leg(p).getByLabel("Departure date")).toHaveValue("2027-04-06");
  await expect(leg(p).getByLabel("Departure time", { exact: true })).toHaveValue("07:15");
  await btn(p, "Save changes").click();
  await expect(day.getByRole("button", { name: /Tokyo → Kyoto/ })).toHaveCount(1);
  const after = await read(p);
  expect(after.visits[0].id).toEqual(before.journeys[0].legs[0].id);
  expect(after.journeys).toHaveLength(1);
  expect(after.visits).toHaveLength(1);
  await p.reload();
  await day.getByRole("button", { name: /Tokyo → Kyoto/ }).click();
  await leg(p)
    .getByText(/Notes & booking/)
    .click();
  await expect(leg(p).getByLabel("Train number")).toHaveValue("Test 21");
  await expect(leg(p).getByRole("textbox", { name: "Notes", exact: true })).toHaveValue("Meet at north gate");
});

function train(t: Trip, id: string, start: string, end: string, people?: string[]): LegPlan {
  return {
    id,
    mode: {
      ...newRow(t, "rail"),
      kind: "transport",
      name: "Train",
      subcategory: "Train",
      regionId: null,
    },
    route: { from: "North", to: "South" },
    time: makeRange(date, start, end, t.timeZone),
    date,
    arrivalDate: date,
    departureZone: t.timeZone,
    arrivalZone: t.timeZone,
    booked: false,
    travelerIds: people,
  };
}

test("keeps long routes and the save action usable on a small screen and at desktop zoom", async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 1024, height: 640 });
  await start(p);
  const station = "North terminal " + "Concourse".repeat(12);
  await route(leg(p), station, "Riverside pedestrian bridge", "08:00", "08:40");
  await btn(p, "Add connection").click();
  await leg(p, 1).getByLabel("Transport mode").selectOption({ label: "Walk" });
  await leg(p, 1).getByLabel("To", { exact: true }).fill("Museum entrance");
  await leg(p, 1).getByLabel("Departure time", { exact: true }).fill("08:50");
  await leg(p, 1).getByLabel("Duration (min)").fill("15");
  await expect(leg(p, 1)).toContainText("Arrive 9:05 AM");
  await expect(leg(p, 1).getByLabel("Arrival time", { exact: true })).toHaveCount(0);
  const save = add(p);
  for (const [width, height] of [
    [1024, 640],
    [390, 844],
  ]) {
    await p.setViewportSize({ width, height });
    await expect(save).toBeInViewport({ ratio: 1 });
    expect(
      await editor(p)
        .locator("footer")
        .evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBe(true);
    expect(
      await editor(p)
        .locator(".journey-review")
        .evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBe(true);
  }
  await save.press("Enter");
  await expect(editor(p)).toHaveCount(0);
  await expect(p.locator(".leg-list")).toContainText("1h 5m");
  expect(await p.evaluate(() => document.body.scrollWidth <= innerWidth)).toBe(true);
});

test("aligns local departures and the overnight arrival with a same-day return in the correct group", async ({
  page: p,
}) => {
  const t = trip();
  const transfer = train(t, "airport", "19:00", "20:00");
  transfer.route = { from: "Katong", to: "Changi Airport" };
  transfer.departureZone = transfer.arrivalZone = "Asia/Singapore";
  transfer.time = makeRange(date, "19:00", "20:00", "Asia/Singapore");
  const flight = train(t, "flight", "23:00", "08:00");
  flight.mode = { ...flight.mode, id: "air", name: "Flight", subcategory: "Flight" };
  flight.route = { from: "SIN", to: "HND" };
  flight.booked = true;
  flight.service = "Overnight flight";
  flight.departureZone = "Asia/Singapore";
  flight.arrivalDate = "2027-04-06";
  flight.time = {
    start: ticketEndpoint(date, "23:00", flight.departureZone),
    end: ticketEndpoint(flight.arrivalDate, "08:00", flight.arrivalZone),
  };
  const legs = [flight, transfer];
  for (const [id, start, end, from, to] of [
    ["back", "16:00", "17:00", "Nara", "Kyoto"],
    ["out", "09:00", "10:00", "Kyoto", "Nara"],
  ]) {
    const rail = train(t, id, start, end);
    rail.date = rail.arrivalDate = "2027-04-07";
    rail.time = makeRange(rail.date, start, end, t.timeZone);
    rail.route = { from, to };
    legs.push(rail);
  }
  const plan = legs.reduce((current, part) => saveJourney(current, undefined, [part]), t);
  validateTrip(plan);
  await start(p, plan);
  await btn(p, "Cancel").click();
  const list = p.getByRole("list", { name: "Transport" });
  await expect(list.getByRole("heading")).toHaveText([/Apr 5/, /Apr 7/]);
  await expect(list.locator("strong")).toHaveText([
    "Katong → Changi Airport",
    "SIN → HND",
    "Kyoto → Nara",
    "Nara → Kyoto",
  ]);
  const night = list.getByRole("button", { name: /SIN → HND/ });
  await expect(night.locator("time")).toHaveText(["11:00 PM", "8:00 AM"]);
  await expect(night.locator(".journey-date")).toHaveText("Apr 6");
  await expect(night.locator(".journey-duration")).toContainText("8h");
  await expect(night).toContainText("Booked");
  await expect(p.locator(".departure-summary")).toContainText("1 booked · 3 planned");
  for (const width of [1440, 1280, 1024, 800, 390]) {
    await p.setViewportSize({ width, height: 800 });
    expect(await list.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBeTruthy();
    for (const selector of [
      ".journey-service",
      ".journey-endpoint:nth-child(2)",
      ".journey-endpoint:nth-child(4)",
      ".journey-duration",
      ".journey-status",
      ".journey-action",
    ]) {
      const starts = await list
        .locator(selector)
        .evaluateAll((cells) =>
          cells.map(
            (el) =>
              el.getBoundingClientRect()[
                el.matches(".journey-action,.journey-status") && innerWidth < 700 ? "right" : "left"
              ],
          ),
        );
      expect(starts).toHaveLength(4);
      expect(Math.max(...starts) - Math.min(...starts)).toBeLessThan(1);
    }
  }
  await p.setViewportSize({ width: 800, height: 640 });
  await night.press("Enter");
  await btn(p, "Cancel").press("Enter");
  await expect(night).toBeFocused();
  await p.getByLabel("Search transport").fill("Nara");
  await expect(list.getByRole("heading")).toHaveCount(1);
  await expect(list.getByRole("button")).toHaveCount(2);
  await expect(p.locator(".departure-summary")).toContainText("0 booked · 2 planned");
});
