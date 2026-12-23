import { expect, type Page } from "@playwright/test";
import { sampleTrip } from "../lib/sampleTrip";
import { open, read, test } from "./app";

test.use({ reducedMotion: "reduce" });
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

test("keeps two ideas with the same name separate through Anytime, drag, keyboard and Undo", async ({
  page,
}) => {
  await open(page);
  for (let i = 0; i < 2; i++) {
    await button(page, "New activity").click();
    const name = page.locator(".quick-activity input");
    await name.fill("Print studio");
    await name.press("Enter");
    await button(page, "Close panel").click();
  }
  const saved = (await read(page)).activities.filter((a) => a.name === "Print studio");
  expect(saved).toHaveLength(2);
  const [first, second] = saved.map((a) => page.locator(`#planning-sidebar [data-activity="${a.id}"]`));
  await second.getByRole("button", { name: "Schedule Print studio" }).press("Enter");
  const editor = page.locator(".visit-panel:visible");
  await editor.getByLabel("Day", { exact: true }).fill("2027-04-06");
  await editor.getByLabel("Visit notes").fill("Bring paper");
  const grid = page.locator(".ag-scroll");
  await grid.evaluate((el) => (el.scrollTop = 180));
  await button(page, "Add visit").press("Enter");
  await expect(second).toContainText("Apr 6");
  await expect.poll(() => grid.evaluate((el) => el.scrollTop)).toBe(180);
  const idea = (await read(page)).dayIdeas.find((i) => i.activityId === saved[1].id)!;
  expect(idea.notes).toBe("Bring paper");
  await expect(second.getByRole("button", { name: "Add another visit to Print studio" })).toBeVisible();
  await second.getByRole("button", { name: /Edit Print studio .*Apr 6/ }).press("Enter");
  await expect(editor.getByLabel("Visit notes")).toHaveValue("Bring paper");
  await button(page, "Cancel").press("Enter");
  await expect(second.locator(".idea-card")).toBeFocused();
  await grid.evaluate((el) => (el.scrollTop = 0));
  const placed = page.locator(`.ag-anytime [data-ag-entry="${idea.id}"]`);
  await placed.dragTo(page.locator('[data-ag-day="2027-04-06"]'), { targetPosition: { x: 60, y: 7 } });
  const timed = page.locator(`.ag-event[data-ag-entry="${idea.id}"] .ag-event-title`);
  await expect(timed).toHaveAccessibleName(/7:00–8:00 AM/);
  await timed.press("Enter");
  await expect(editor.getByLabel("Visit notes")).toHaveValue("Bring paper");
  await editor.getByLabel("Day", { exact: true }).fill("2027-04-07");
  await editor.getByLabel("Start time").fill("17:00");
  await expect(editor.getByLabel("End time")).toHaveValue("18:00");
  await button(page, "Save changes").press("Enter");
  await expect(timed).toHaveAccessibleName(/5:00–6:00 PM/);
  const target = page.locator('[data-ag-day="2027-04-07"]');
  await expect(target.locator(`[data-ag-entry="${idea.id}"]`)).toHaveCount(1);
  await first.locator(".idea-card").dragTo(target, {
    sourcePosition: { x: 8, y: 6 },
    targetPosition: { x: 60, y: 7 },
  });
  const visit = target.getByRole("button", { name: /^Print studio,.*7:00–8:00 AM/ });
  await expect(visit).toHaveAccessibleName(/7:00–8:00 AM/);
  await button(page, "Undo").click();
  await expect(visit).toHaveCount(0);
  await expect(first).toBeVisible();
  await button(page, "Redo").click();
  await expect(visit).toBeVisible();
  await page.reload();
  await expect(visit).toBeVisible();
  const result = await read(page);
  expect(result.visits.find((v) => v.id === idea.id)).toMatchObject({
    notes: "Bring paper",
    plan: { activityId: saved[1].id },
  });
  expect(
    result.visits.filter((v) => v.plan.kind === "activity" && v.plan.activityId === saved[0].id),
  ).toHaveLength(1);
});

test("shows the region and subregion, never the category, under a name", async ({ page }) => {
  const trip = structuredClone(sampleTrip);
  trip.activities.find((a) => a.name === "Matcha parfait")!.subRegion = "Hanamikoji";
  await open(page, trip);
  const line = (name: string) =>
    page.locator("#planning-sidebar .idea-card").filter({ hasText: name }).locator("small");
  await expect(line("Matcha parfait")).toHaveText("Gion · Hanamikoji");
  await expect(line("Evening on the Kamo River")).toHaveText("Downtown Kyoto");
  await expect(line("Kyoto Railway Museum")).toHaveCount(0);
});

test("searches across types and offers the corresponding creation actions", async ({ page }) => {
  await open(page);
  const library = page.getByRole("complementary", { name: "Planning sidebar" });
  const type = page.getByLabel("Library type");
  await type.selectOption("all");
  const search = library.getByRole("textbox");
  for (const name of ["Kyoto Railway Museum", "Hana House", "Train to Arashiyama"]) {
    await search.fill(name);
    await expect(library.getByText(name, { exact: true })).toBeVisible();
  }
  await search.fill("Nonexistent");
  await expect(library.getByText("No matching items.")).toBeVisible();
  await search.clear();
  const create = button(page, "New");
  await create.press("Enter");
  await page.keyboard.press("Escape");
  await expect(library).toBeVisible();
  await expect(create).toBeFocused();
  await create.press("Enter");
  await library.getByRole("button", { name: "New hotel" }).press("Enter");
  await expect(page.getByRole("dialog").getByLabel("Name", { exact: true })).toBeVisible();
  await button(page, "Cancel").click();
  await type.selectOption("transport");
  await library.getByRole("button", { name: "Add transport" }).press("Enter");
  await expect(page.getByRole("dialog", { name: "Add transport" })).toBeVisible();
});
