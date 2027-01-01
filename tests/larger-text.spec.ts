import { expect, type Page } from "@playwright/test";
import { open, test } from "./app";

const larger = (page: Page) =>
  page.addInitScript(() =>
    document.addEventListener("DOMContentLoaded", () => {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(":root { font-size: 150% }");
      document.adoptedStyleSheets.push(sheet);
    }),
  );

const sizes = (page: Page) =>
  page.evaluate(() => {
    const size = (selector: string) => document.querySelector(selector)!.getBoundingClientRect();
    return {
      hour: size(".ag-tick").height,
      day: size("[data-ag-day]").width,
      overflowing: [...document.querySelectorAll<HTMLElement>(".ag-tick, .tabs button")]
        .filter((label) => label.scrollWidth > label.clientWidth || label.getClientRects().length > 1)
        .map((label) => label.innerText),
    };
  });

test("the calendar grows with larger text", async ({ page, context }) => {
  await open(page);
  await expect(page.locator(".ag-event").first()).toBeVisible();
  const normal = await sizes(page);
  const other = await context.newPage();
  await larger(other);
  await open(other);
  await expect(other.locator(".ag-event").first()).toBeVisible();
  const grown = await sizes(other);
  expect(grown.hour).toBeCloseTo(normal.hour * 1.5, 0);
  expect(grown.day).toBeGreaterThan(normal.day * 1.2);
  expect(grown.overflowing).toEqual([]);
});
