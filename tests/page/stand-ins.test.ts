import { expect, test } from "vitest";
import { popUpBehavior, realPopUps } from "../popUps";

test("pop-ups and dialogs do what a real browser does", async () => {
  expect(await popUpBehavior()).toEqual(realPopUps);
});
