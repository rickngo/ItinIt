import { expect, type Page } from "@playwright/test";
import { change, failNextSave, line, open, saved, test, visitNotes } from "./app";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const tab = (page: Page, name: string) => page.locator(".tabs").getByRole("button", { name, exact: true });

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.addInitScript(() => {
    window.requestAnimationFrame = () => 0;
  });
  await open(page);
  await saved(page);
});

test("closing a panel gives the focus back without waiting for a frame", async ({ page }) => {
  const visit = page.locator(".ag-event-title").filter({ hasText: "Philosopher" });
  await visit.press("Enter");
  await button(page, "Close panel").press("Enter");
  await expect(visit).toBeFocused();

  await tab(page, "Transport").click();
  const transport = page.locator(".transport-list.full [data-transport]").first();
  await transport.press("Enter");
  await button(page, "Close panel").press("Enter");
  await expect(transport).toBeFocused();

  await tab(page, "Stays").click();
  const night = page.locator('[data-night="2027-04-07"] button').first();
  await night.press("Enter");
  await button(page, "Close panel").press("Enter");
  await expect(night).toBeFocused();
});

test("a redrawn control keeps the focus without waiting for a frame", async ({ page }) => {
  const type = page.getByLabel("Library type");
  await type.focus();
  await type.selectOption({ label: "Stays" });
  await expect(type).toBeFocused();
  await type.selectOption({ label: "Activities" });

  const sidebar = page.getByRole("complementary", { name: "Planning sidebar" });
  const add = sidebar.getByRole("button", { name: "New activity", exact: true });
  await add.press("Enter");
  await expect(page.getByRole("combobox", { name: "Name", exact: true })).toBeFocused();
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await expect(add).toBeFocused();

  await page.locator(".ag-event-title").filter({ hasText: "Philosopher" }).click();
  await change(page, "Notes", { [visitNotes]: "Bring water" });
  await saved(page);
  await button(page, "Close panel").click();
  await page.locator(".recovery button:enabled").first().press("Enter");
  await expect(page.locator(".recovery button:enabled")).toBeFocused();
});

test("a field that is wrong gets the focus and names its problem", async ({ page }) => {
  await page.locator(".ag-event-title").filter({ hasText: "Philosopher" }).click();
  await line(page, "Day and time").click();
  const window = page.locator(".detail-window");
  const end = window.getByLabel("End time", { exact: true });
  await end.clear();
  await window.getByRole("button", { name: "Done" }).press("Enter");
  await expect(end).toBeFocused();
  await expect(end).toHaveAccessibleDescription(/\S/);
});

test("a failed save keeps the focus in reach", async ({ page }) => {
  await page.locator(".ag-event-title").filter({ hasText: "Philosopher" }).click();
  await failNextSave(page, "Couldn’t save");
  await change(page, "Notes", { [visitNotes]: "Bring water" });
  await expect(button(page, "Retry")).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.activeElement === document.body)).toBe(false);
});

test("opening a later night of a stay shows that night beside its panel", async ({ page }) => {
  const night = page.locator('[data-ag-overnight="2027-04-08"]');
  await night.getByRole("button").first().click();
  const panel = page.locator(".activity-panel:visible");
  await expect
    .poll(async () => {
      const box = (await night.boundingBox())!;
      return box.x + box.width <= (await panel.boundingBox())!.x + 1;
    })
    .toBe(true);
});
