import { expect, test } from "@playwright/test";
import { popUpBehavior, realPopUps } from "./popUps";

test("pop-ups and dialogs do what the tests in a simulated page count on", async ({ page }) => {
  await page.setContent("<!doctype html><title>Pop-ups</title>");
  expect(await page.evaluate(popUpBehavior)).toEqual(realPopUps);
});
