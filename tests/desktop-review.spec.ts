import { expect, type Page } from "@playwright/test";
import { open, test } from "./app";
import { type Trip } from "../lib/model";

const button = (p: Page, name: string) => p.getByRole("button", { name, exact: true });
const event = (p: Page, name: string) => p.locator(".ag-event").filter({ hasText: name });
const active = (p: Page) => p.locator(".activity-panel:visible");
async function openPlanner(page: Page, trip?: Trip) {
  await open(page, trip);
  await expect(page.locator(".save-state")).toHaveText("Saved");
}

test("keeps a right-edge visit visible through Resume and returns keyboard focus on Cancel", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await openPlanner(page);
  const picnic = event(page, "Picnic by the canal").locator(".ag-event-title");
  await picnic.press("Enter");
  await expect(picnic).toBeInViewport({ ratio: 0.98 });
  await active(page).getByLabel("Visit notes").fill("Meet by the bridge");
  await button(page, "Activities").click();
  await button(page, "Resume").press("Enter");
  await expect(picnic).toBeInViewport({ ratio: 0.98 });
  await button(page, "Cancel").press("Enter");
  await expect(picnic).toBeFocused();
});

test("closing a stay leaves nothing behind, and unsaved work or a message never moves the calendar", async ({
  page,
}) => {
  await openPlanner(page);
  const top = async () => (await page.locator(".ag-scroll").boundingBox())!.y;
  const undo = async () => (await button(page, "Undo").boundingBox())!.x;
  const before = [await top(), await undo()];
  const stay = page.locator(".ag-stay-group button").first();
  await stay.click();
  await expect(active(page)).toBeVisible();
  await button(page, "Close panel").click();
  await expect(active(page)).toHaveCount(0);
  await expect(button(page, "Resume")).toHaveCount(0);
  await event(page, "Morning coffee").click();
  await active(page).getByLabel("Visit notes").fill("Bring cash");
  await stay.click();
  await expect(active(page).locator(".paused-drafts")).toContainText("Morning coffee");
  await button(page, "Close panel").click();
  await expect(button(page, "Resume")).toBeVisible();
  expect([await top(), await undo()]).toEqual(before);
});

test("keeps Custom keyboard controls above Apply at laptop zoom with the editor open", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 640 });
  await openPlanner(page);
  await event(page, "Morning coffee").click();
  await button(page, "View settings").press("Enter");
  await button(page, "Card style").press("Enter");
  await button(page, "Custom").press("Enter");
  const fields = page.locator(".ag-fields input");
  await expect(fields).toHaveCount(6);
  for (const input of await fields.all()) {
    await page.keyboard.press("Tab");
    await expect(input).toBeFocused();
    await expect(input).toBeInViewport({ ratio: 1 });
    const box = (await input.boundingBox())!;
    expect(box.y + box.height).toBeLessThan((await button(page, "Apply").boundingBox())!.y);
  }
  await page.keyboard.press("Escape");
  await expect(button(page, "View settings")).toBeFocused();
});
