import { expect } from "@playwright/test";
import { open, test } from "./app";

test("the right-click menu opens at the pointer, stays on the screen and closes on a press elsewhere", async ({
  page,
}) => {
  await open(page);
  const menu = page.locator(".context-menu");
  const visit = page.getByRole("button", { name: /^Kiyomizu-dera/ });
  const at = (await visit.boundingBox())!;
  await page.mouse.move(at.x + 40, at.y + 12);
  await page.mouse.down({ button: "right" });
  await page.mouse.up({ button: "right" });
  await expect(menu).toBeVisible();
  const box = (await menu.boundingBox())!;
  expect(Math.abs(box.x - (at.x + 40))).toBeLessThan(4);
  expect(Math.abs(box.y - (at.y + 12))).toBeLessThan(4);
  await page.getByRole("button", { name: /^Fushimi Inari hike/ }).click({ button: "right" });
  await expect(menu).toHaveAccessibleName("Fushimi Inari hike");
  await page.getByRole("heading", { name: "Kyoto in Spring" }).click({ button: "right" });
  await expect(menu).toHaveCount(0);

  const scroll = (await page.locator(".ag-scroll").boundingBox())!;
  await page.mouse.click(scroll.x + scroll.width - 30, scroll.y + scroll.height - 20, { button: "right" });
  await expect(menu).toBeInViewport({ ratio: 1 });
  await menu.getByRole("button", { name: "New activity" }).click();
  const window = page.getByRole("group", { name: /^Choose activity for/ });
  await expect(window).toBeInViewport({ ratio: 1 });
  await expect(window.getByLabel("Name")).toBeFocused();
});

test("the menu key opens the menu, and Escape returns to the plan", async ({ page }) => {
  await open(page);
  const visit = page.getByRole("button", { name: /^Kiyomizu-dera/ });
  await visit.focus();
  await page.keyboard.press("Shift+F10");
  await expect(page.locator(".context-menu").getByRole("button", { name: "Edit" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(visit).toBeFocused();
});
