import { expect, type Page } from "@playwright/test";
import { open, test } from "./app";
import { sampleTrip } from "../lib/sampleTrip";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

test("the keyboard follows the header and the sidebar in the order they are seen", async ({ page }) => {
  await open(page);
  await page.getByRole("link", { name: "ItinIt home" }).focus();
  for (const label of ["Itinerary", "Activities", "Stays", "Transport", sampleTrip.title + " · My trips"]) {
    await page.keyboard.press("Tab");
    await expect(button(page, label)).toBeFocused();
  }
  const sidebar = page.getByRole("complementary", { name: "Planning sidebar" });
  for (const [section, name] of [
    ["Activities", "New activity"],
    ["Stays", "Add stay"],
    ["Transport", "Add transport"],
  ]) {
    await page.getByLabel("Library type").selectOption({ label: section });
    const action = sidebar.getByRole("button", { name, exact: true });
    await expect(action).toBeEnabled();
    const box = (await action.boundingBox())!;
    const search = (await sidebar.locator(".search-input").boundingBox())!;
    expect(box.x).toBeGreaterThan(search.x);
    expect(box.y + box.height).toBeLessThan(search.y);
    await action.focus();
    if (section === "Activities") {
      await action.press("Enter");
      await sidebar.getByLabel("Activity name", { exact: true }).press("Escape");
      await expect(action).toBeFocused();
    }
    await page.keyboard.press("Tab");
    await expect(sidebar.getByRole("textbox")).toBeFocused();
    const options = button(page, "Filter");
    if (section === "Transport") {
      await expect(options).toHaveCount(0);
      continue;
    }
    await page.keyboard.press("Tab");
    await expect(options).toBeFocused();
    await options.press("Enter");
    const menu = page.getByRole("group", { name: "Filter" });
    await expect(menu).toBeInViewport({ ratio: 1 });
    await expect(menu.getByRole("button", { name: "Card view" })).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();
    await expect(options).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(button(page, "Sort")).toBeFocused();
    await page.keyboard.press("Enter");
    const order = page.getByRole("group", { name: "Sort", exact: true });
    await expect(order).toBeInViewport({ ratio: 1 });
    await order.getByRole("radio", { name: "Descending" }).check();
    await expect(button(page, "Sort: Name")).toBeVisible();
    await order.getByRole("radio", { name: "Ascending" }).check();
    await page.keyboard.press("Escape");
    await expect(button(page, "Sort")).toBeFocused();
  }
});

test("the focus is never hidden, and returns to where a panel or question was opened", async ({ page }) => {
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

test("a resumed visit comes into view, and Cancel gives the focus back to its card", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await open(page);
  await expect(page.locator(".save-state")).toHaveText("Saved");
  const picnic = page
    .locator(".ag-event")
    .filter({ hasText: "Picnic by the canal" })
    .locator(".ag-event-title");
  await picnic.press("Enter");
  await expect(picnic).toBeInViewport({ ratio: 0.98 });
  await page.locator(".activity-panel:visible").getByLabel("Visit notes").fill("Meet by the bridge");
  await button(page, "Activities").click();
  await button(page, "Resume").press("Enter");
  await expect(picnic).toBeInViewport({ ratio: 0.98 });
  await button(page, "Cancel").press("Enter");
  await expect(picnic).toBeFocused();
});
