import { expect, type Locator, type Page } from "@playwright/test";
import { line, open, test } from "./app";

test.use({ reducedMotion: "reduce" });

/** Takes CSS anchor positioning away, which browsers from before 2026 may lack. */
async function withoutAnchors(page: Page) {
  await page.addInitScript(() => {
    const supports = CSS.supports.bind(CSS);
    CSS.supports = (...query: string[]) =>
      !query[0]!.startsWith("anchor-name") && supports(...(query as [string]));
  });
  await page.route("**/*.css*", async (route) => {
    const response = await route.fetch();
    const css = (await response.text())
      .replace(/@supports not \(anchor-name: ?--a\)/g, "@media all")
      .replace(/(anchor-name|position-anchor|position-try-fallbacks|position-visibility):[^;}]*/g, "")
      .replace(/[\w-]+:[^;{}]*\banchor(-size)?\([^;{}]*/g, "");
    await route.fulfill({ response, body: css });
  });
}

async function inTheMiddle(page: Page, window: Locator) {
  await expect(window).toBeVisible();
  const { x, y, width, height } = (await window.boundingBox())!;
  const { width: right, height: bottom } = page.viewportSize()!;
  expect(Math.abs(x * 2 + width - right)).toBeLessThan(3);
  expect(Math.abs(y * 2 + height - bottom)).toBeLessThan(3);
}

for (const [device, size] of [
  ["desktop", { width: 1440, height: 900 }],
  ["phone", { width: 390, height: 780 }],
] as const)
  test(`without anchor positioning, small windows open in the middle on a ${device}`, async ({ page }) => {
    await withoutAnchors(page);
    await page.setViewportSize(size);
    await open(page);
    await page
      .getByRole("button", { name: /^Morning coffee,/ })
      .first()
      .click();
    await line(page, "Notes").click();
    await inTheMiddle(page, page.locator(".detail-window"));
    await page.keyboard.press("Escape");
    await line(page, "Address").click();
    const field = page.locator(".detail-window").getByRole("combobox", { name: /^Region/ });
    await field.fill("");
    await field.press("ArrowDown");
    const list = page.locator(".search-field-list");
    await expect(list).toBeVisible();
    const [above, below] = [(await field.boundingBox())!, (await list.boundingBox())!];
    expect(below.y - above.y - above.height).toBeLessThan(8);
    expect(below.y).toBeGreaterThan(above.y);
    const choice = list.getByRole("option").last();
    const { x, y, width, height } = (await choice.boundingBox())!;
    const shown = await choice.evaluate(
      (option, [x, y]) => option.contains(document.elementFromPoint(x!, y!)),
      [x + width / 2, y + height / 2],
    );
    expect(shown).toBe(true);
  });

test("without anchor positioning, menus and the window behind a plus open in the middle", async ({
  page,
}) => {
  await withoutAnchors(page);
  await open(page);
  await page.locator(".ag-add").first().click();
  await inTheMiddle(page, page.locator(".add-window:popover-open"));
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Activities", exact: true }).click();
  await page.getByRole("button", { name: /^Sort/ }).filter({ visible: true }).first().click();
  await inTheMiddle(page, page.locator(".view-menu:popover-open"));
});
