import { expect } from "@playwright/test";
import { open, test } from "./app";

test("a grid click uses the slot and the saved activity's duration; Escape leaves no visit", async ({
  page,
}) => {
  await open(page);
  await page.getByRole("button", { name: "Activities", exact: true }).click();
  await page.getByRole("button", { name: "New activity" }).click();
  await page.getByLabel("Activity name").fill("Garden drawing");
  await page.getByLabel("Activity name").press("Enter");
  await page.getByText("More", { exact: true }).click();
  await expect(page.getByLabel("Usual duration (min)")).toHaveValue("");
  await page.getByLabel("Usual duration (min)").fill("45");
  await expect(page.getByText("Usual duration saved")).toBeVisible();
  await page.getByRole("button", { name: "Itinerary", exact: true }).click();
  const day = page.locator('[data-ag-day="2027-04-07"]');
  const tick = page.getByText("4 PM", { exact: true }).and(page.locator(".ag-tick"));
  await tick.scrollIntoViewIfNeeded();
  const tickBox = (await tick.boundingBox())!,
    dayBox = (await day.boundingBox())!;
  const choices = page.getByRole("group", { name: /^Choose activity for .* at 4:00 PM$/ });
  const visit = day.getByRole("button", { name: /^Garden drawing,/ });
  await page.mouse.click(dayBox.x + 14, tickBox.y + 4);
  await expect(choices).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(choices).toHaveCount(0);
  await expect(visit).toHaveCount(0);
  await page.mouse.click(dayBox.x + 14, tickBox.y + 4);
  await choices.getByLabel("Search saved activities").fill("Garden draw");
  await choices.getByRole("button", { name: "Garden drawing", exact: true }).click();
  await expect(day.locator(".ag-event", { hasText: "Garden drawing" })).toContainText("4:00–4:45 PM");
});

test("keeps keyboard focus and booking impact visible above the laptop footer", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await open(page);
  await page.getByRole("button", { name: "Activities", exact: true }).click();
  await page.locator(".activity-title").filter({ hasText: "Pottery studio" }).press("Enter");
  const panel = page.locator(".activity-panel:visible");
  await expect(panel.getByLabel("Name", { exact: true })).toBeFocused();
  await panel.getByLabel("Notes · shared across visits").focus();
  for (const key of ["Tab", "Tab", "Tab", "Tab", "Shift+Tab"]) {
    await page.keyboard.press(key);
    await expect
      .poll(() =>
        page.evaluate(() => {
          const node = document.activeElement!;
          const rect = node.getBoundingClientRect();
          return node.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.bottom - 3));
        }),
      )
      .toBe(true);
  }
  await expect(panel.getByRole("button", { name: /Edit visit · Apr 7/ })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(panel.getByLabel("Day", { exact: true })).toBeFocused();
  await panel.getByLabel("Day", { exact: true }).fill("2027-04-08");
  await expect(panel.locator(".plan-summary")).toBeInViewport({ ratio: 1 });
  const save = panel.getByRole("button", { name: "Save changes" });
  await save.press("Enter");
  const review = panel.locator(".booking-comparison");
  await expect(review).toBeInViewport({ ratio: 1 });
  await expect(review).toContainText(/Reserved for Apr 7.*New plan Apr 8/);
  await panel.locator(".booking-decision").getByText("Cancel").press("Enter");
  await expect(save).toBeFocused();
  await panel.getByRole("button", { name: "Cancel" }).click();
  const row = page.locator(".activity-title").filter({ hasText: "Pottery studio" });
  await row.press("F2");
  await page.keyboard.press("Enter");
  await expect(row).toBeFocused();
  await page.getByRole("button", { name: "New activity" }).click();
  const name = page.locator(".quick-activity input");
  await name.fill("Temple garden");
  await name.press("Enter");
  await expect(page.locator(".activity-title").filter({ hasText: "Temple garden" })).toBeFocused();
  const field = panel.getByLabel("Name", { exact: true });
  await field.clear();
  await expect(field).not.toHaveAttribute("placeholder", "Optional");
  await expect(panel.getByRole("alert")).toContainText("Enter an activity name");
});

test("keeps the selection visible beside the details panel", async ({ page }) => {
  await page.setViewportSize({ width: 1152, height: 720 });
  await open(page);
  await page.getByRole("button", { name: "Activities", exact: true }).click();
  const row = page.locator(".activity-title").filter({ hasText: "Pottery studio" });
  await row.click();
  await expect(page.getByRole("button", { name: "Add to itinerary" })).toBeInViewport();
  await expect(row).toBeInViewport({ ratio: 1 });
});
