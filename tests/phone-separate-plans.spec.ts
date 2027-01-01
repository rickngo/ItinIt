import { expect, type Locator, type Page } from "@playwright/test";
import { finger, type Point } from "./finger";
import { open, read, test, viewAs } from "./app";
import { allApart, apart, plan } from "./trips";
import { idFor, me } from "./ids";

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name, exact: true });
const visit = (page: Page, name: string) =>
  page.locator(".ag-scroll").getByRole("button", { name: new RegExp("^" + name + ",") });
const strip = (page: Page) => page.getByRole("navigation", { name: "Days" });
const sheet = (page: Page) => page.getByRole("dialog");

async function choose(page: Page, view: "Whole trip" | "One day" | "Three days") {
  await page.getByRole("button", { name: /^View:/ }).tap();
  await button(page, view).tap();
  await expect(button(page, "View: " + view)).toBeVisible();
}

async function middle(target: Locator): Promise<Point> {
  const box = (await target.boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

const hour = async (page: Page) => {
  const tops = await page
    .locator(".ag-tick")
    .evaluateAll((ticks) => ticks.slice(1, 3).map((tick) => tick.getBoundingClientRect().top));
  return tops[1]! - tops[0]!;
};

test("holding separate plans lifts them with what is inside, and their edges change the times", async ({
  page,
}) => {
  await open(page, apart);
  await choose(page, "One day");
  await strip(page)
    .getByRole("button", { name: /Apr(il)? 6/ })
    .tap();
  const edge = page.getByRole("button", { name: /^Separate plans for/ });
  await edge.scrollIntoViewIfNeeded();
  const height = await hour(page);
  const from = await middle(edge);
  const touch = await finger(page);
  await touch.press(from);
  await expect(page.locator(".ag-ghost-card")).toContainText("Bamboo grove walk");
  await touch.lift();
  await visit(page, "Bamboo grove walk").tap({ trial: true });
  const grip = await middle(button(page, "Change start of separate plans"));
  await touch.press(grip);
  await touch.slide({ x: grip.x, y: grip.y - height / 2 });
  await expect(edge).toHaveAccessibleName(/9:30–11:30 AM/);
  await touch.lift();
  await expect(page.getByRole("button", { name: /^Separate plans for.*9:30–11:30 AM/ })).toBeVisible();
  await touch.press(from);
  await expect(page.locator(".ag-ghost-card > *")).toBeVisible();
  await touch.slide({ x: from.x, y: from.y + height / 2 });
  await touch.lift();
  await sheet(page).getByRole("button", { name: "Move", exact: true }).tap();
  await expect(visit(page, "Bamboo grove walk")).toHaveAccessibleName(/10:30 AM–12:00 PM/);
});

test("in the whole trip, what is inside separate plans stays in place when they are lifted", async ({
  page,
}) => {
  await open(page, apart);
  const card = page.locator(".ag-column .ag-separate-plans-list");
  await card.scrollIntoViewIfNeeded();
  const inside = card.getByText("Bamboo grove walk");
  const before = (await inside.boundingBox())!;
  const touch = await finger(page);
  await touch.press(await middle(card.locator(".ag-separate-plans-edge")));
  const lifted = page.locator(".ag-ghost-card").getByText("Bamboo grove walk");
  await expect(lifted).toBeVisible();
  const after = (await lifted.boundingBox())!;
  expect(Math.abs(after.y - before.y)).toBeLessThan(2);
  await touch.lift();
});

test("separate plans switch between the groups in every view", async ({ page }) => {
  await open(page, apart);
  await expect(visit(page, "Bamboo grove walk")).toBeAttached();
  const plans = page.getByRole("group", { name: "View plan on 2027-04-06" });
  await plans.getByRole("button", { name: "Maya" }).tap();
  await expect(visit(page, "Bamboo grove walk")).toHaveCount(0);
  await plans.getByRole("button", { name: "You" }).tap();
  await expect(visit(page, "Bamboo grove walk")).toBeVisible();
  for (const view of ["One day", "Three days"] as const) {
    await choose(page, view);
    await page.getByRole("button", { name: /^Separate plans for You/ }).tap();
    await visit(page, "Bamboo grove walk").tap({ trial: true });
    const menu = page.getByRole("button", { name: /^View plan on/ });
    if (view === "Three days") {
      const card = (await page.locator(".ag-separate-plans-frame").boundingBox())!;
      const { x, width } = (await menu.boundingBox())!;
      expect(x).toBeGreaterThanOrEqual(card.x);
      expect(x + width).toBeLessThanOrEqual(card.x + card.width);
      await menu.tap();
    }
    await plans.getByRole("button", { name: "Maya" }).tap();
    await expect(visit(page, "Bamboo grove walk")).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
    if (view === "Three days") await menu.tap();
    await button(page, "Close separate plans").tap();
    await expect(visit(page, "Bamboo grove walk")).toBeVisible();
  }
});

test("more separate plans than fit become a menu that stays on the screen", async ({ page }) => {
  await open(page, allApart("Maya", "Samantha", "Priyanka", "Leonardo", "Nora", "Katherine", "Ivy"));
  const menu = page.getByRole("button", { name: /^View plan on 2027-04-10/ });
  await menu.scrollIntoViewIfNeeded();
  await menu.tap();
  const choice = page
    .getByRole("group", { name: "View plan on 2027-04-10" })
    .getByRole("button", { name: "Ivy" });
  await expect(choice).toBeInViewport({ ratio: 1 });
  await choice.tap();
  await expect(menu).toHaveText("Ivy");
});

test("with Everyone chosen, initials show whose plan it is without covering its name", async ({ page }) => {
  let trip = apart;
  for (const name of ["Pottery class", "Tofu tasting", "Silk workshop"]) {
    trip = plan(trip, name, "2027-04-06", "10:00", { endTime: "11:30" });
    trip.visits.at(-1)!.pathId = trip.separatePlans[0].paths[1]!.id;
  }
  await open(page, trip);
  await viewAs(page, "Everyone");
  for (const view of ["Whole trip", "One day"] as const) {
    if (view === "One day") await choose(page, view);
    for (const [name, initials] of [
      ["Bamboo grove walk", "A"],
      ["Pottery class", "M"],
    ] as const) {
      const shown = page.locator(".ag-event").filter({ hasText: name });
      const people = shown.locator(".avatar");
      await expect(people).toHaveText(initials);
      const title = (await shown.locator("[data-name]").boundingBox())!;
      const box = (await people.boundingBox())!;
      expect(box.y >= title.y + title.height || box.x >= title.x + title.width).toBe(true);
    }
  }
});

test("the grid for separate plans fits four of them, and changing it moves nothing", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page, allApart("Maya", "Samantha", "Leonardo"));
  await choose(page, "One day");
  await page.getByRole("navigation", { name: "Days" }).getByRole("button", { name: /10/ }).tap();
  await page.getByRole("button", { name: /^Separate plans for/ }).tap();
  await button(page, "Edit separate plans").tap();
  for (const name of ["Plan A", "Plan B", "Plan C", "Plan D"]) {
    const heading = sheet(page).locator(".view-menu-text", { hasText: name });
    await expect(heading).toBeInViewport({ ratio: 1 });
    expect(await heading.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  }
  const before = await sheet(page).boundingBox();
  await sheet(page).getByRole("radio", { name: "Maya, Plan A" }).tap();
  await expect(page.getByText(/^Plan B will go away/)).toBeVisible();
  expect(await sheet(page).boundingBox()).toEqual(before);
  await button(page, "Save changes").tap();
  await expect(sheet(page)).toHaveCount(0);
  expect((await read(page)).separatePlans[0].paths.map((p) => p.travelerIds)).toEqual([
    [me, idFor("Maya")],
    [idFor("Samantha")],
    [idFor("Leonardo")],
  ]);
});
