import { expect, type Page } from "@playwright/test";
import { agendaItems, type Trip } from "../lib/model";
import { applyItem, moveEntry } from "../lib/planning";
import { change, failNextSave, hourTop, open, read, test, write } from "./app";
import { plan } from "./trips";

type Motion = { name: string; kind: "highlight" | "glide"; x: number; y: number };
const card = (page: Page, name: string) => page.locator(".ag-scroll .ag-event").filter({ hasText: name });
const day = (page: Page, date: string) => page.locator(`[data-ag-day="${date}"]`);
const find = (trip: Trip, title: string) => agendaItems(trip).find((item) => item.title === title)!;
const corner = async (page: Page, name: string) => {
  const { x, y } = (await card(page, name).boundingBox())!;
  return { x: Math.round(x), y: Math.round(y) };
};

async function start(page: Page) {
  await page.addInitScript(() => {
    const seen: Motion[] = [];
    const real = Element.prototype.animate;
    Element.prototype.animate = function (frames, options) {
      const motion = real.call(this, frames, options);
      const { x, y } = this.getBoundingClientRect();
      const name = this.querySelector("[data-name]")?.textContent ?? "";
      const kind = "translate" in (frames as Keyframe[])[0]! ? "glide" : "highlight";
      seen.push({ name, kind, x: Math.round(x), y: Math.round(y) });
      return motion;
    };
    Object.assign(window, { seen });
  });
  await open(page);
  await card(page, "Riverside soba").waitFor();
}

const motions = (page: Page) => page.evaluate(() => (window as unknown as { seen: Motion[] }).seen.splice(0));
const names = async (page: Page) =>
  (await motions(page)).map(({ kind, name }) => kind + " " + name).toSorted();
const settled = (page: Page) => expect(page.locator(".save-state")).toHaveText("Saved");

const dragSoba = async (page: Page) =>
  card(page, "Riverside soba").dragTo(day(page, "2027-04-09"), {
    sourcePosition: { x: 12, y: 8 },
    targetPosition: { x: 90, y: (await hourTop(page, "1 PM")) + 12 },
  });
const sobaOn = (page: Page, date: string) =>
  expect(day(page, date).locator(".ag-event", { hasText: "Riverside soba" })).toBeVisible();

test("a moved plan lights up, and Undo and a failed save glide it back from where it was", async ({
  page,
}) => {
  await start(page);
  const home = await corner(page, "Riverside soba");
  await dragSoba(page);
  await sobaOn(page, "2027-04-09");
  expect(await names(page)).toEqual(["highlight Riverside soba"]);
  await settled(page);

  const away = await corner(page, "Riverside soba");
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect.poll(() => corner(page, "Riverside soba")).toEqual(home);
  const undone = await motions(page);
  expect(undone.map(({ kind }) => kind)).toEqual(["glide", "highlight"]);
  expect(undone[0]).toMatchObject(away);
  await settled(page);

  await failNextSave(page, "Not today");
  await dragSoba(page);
  await expect(page.getByRole("button", { name: "Retry" })).toBeVisible();
  await sobaOn(page, "2027-04-06");
  expect((await motions(page)).map(({ kind }) => kind)).toEqual(["highlight", "glide", "highlight"]);
});

test("only what a friend changed lights up, and an own change of name or length doesn't", async ({
  page,
}) => {
  await start(page);
  const trip = await read(page);
  const picnic = find(trip, "Picnic by the canal");
  let next = moveEntry(trip, picnic.id, { date: "2027-04-08", time: "14:30" });
  next = applyItem(next, { ...find(next, "Morning coffee"), endTime: "09:30" } as never);
  next = plan(next, "Matcha tasting", "2027-04-07", "12:15");
  await write(page, next);
  await expect(card(page, "Matcha tasting")).toBeVisible();
  expect(await names(page)).toEqual([
    "highlight Matcha tasting",
    "highlight Morning coffee",
    "highlight Picnic by the canal",
  ]);

  await card(page, "Matcha tasting").click();
  await change(page, "Day and time", { "End time": "14:00" });
  await expect(card(page, "Matcha tasting")).toContainText("2:00 PM");
  await settled(page);
  expect(await names(page)).toEqual([]);
});

test.describe("with motion turned off", () => {
  test.use({ reducedMotion: "reduce" });
  test("nothing lights up or glides", async ({ page }) => {
    await start(page);
    await dragSoba(page);
    await sobaOn(page, "2027-04-09");
    await settled(page);
    await page.getByRole("button", { name: "Undo", exact: true }).click();
    await sobaOn(page, "2027-04-06");
    expect(await motions(page)).toEqual([]);
  });
});
