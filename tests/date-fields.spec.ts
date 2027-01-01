import { expect, type Locator, type Page } from "@playwright/test";
import { signIn, test } from "./app";

test.use({ reducedMotion: "reduce" });

const opened = (field: Locator) => field.evaluate((input) => input.matches(":open"));

async function pressEverywhere(page: Page, field: Locator, press: (x: number, y: number) => Promise<void>) {
  const { x, y, width, height } = (await field.boundingBox())!;
  for (const across of [20, width / 2, width - 16]) {
    await press(x + across, y + height / 2);
    await expect.poll(() => opened(field)).toBe(true);
    await page.keyboard.press("Escape");
    await expect.poll(() => opened(field)).toBe(false);
  }
}

for (const [device, use] of [
  ["desktop", { viewport: { width: 1440, height: 900 } }],
  ["phone", { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }],
] as const)
  test.describe(device, () => {
    test.use(use);
    const press = (page: Page) => (x: number, y: number) =>
      device === "phone" ? page.touchscreen.tap(x, y) : page.mouse.click(x, y);

    test(`the dates of a new trip open a calendar wherever they are pressed on a ${device}`, async ({
      page,
    }) => {
      await signIn(page);
      await page.getByRole("button", { name: "Create trip" }).click();
      const window = page.getByRole("dialog", { name: "Create a trip" });
      for (const name of ["Start date", "End date"])
        await pressEverywhere(page, window.getByLabel(name), press(page));
      const start = window.getByLabel("Start date");
      await start.click({ position: { x: 20, y: 15 } });
      await page.keyboard.press("ArrowRight");
      await page.keyboard.press("Enter");
      await expect(start).not.toHaveValue("");
      await expect(window.getByLabel("End date")).toHaveValue(await start.inputValue());
    });
  });
