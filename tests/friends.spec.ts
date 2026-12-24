import { expect, type Page } from "@playwright/test";
import { sampleTrip } from "../lib/sampleTrip";
import { account, copyTrip, open, read, test, write } from "./app";
import { email, rpc } from "./cloudFixture";

const visit = (page: Page, name: string) =>
  page.locator(".ag-scroll").getByRole("button", { name: new RegExp("^" + name + ",") });

test("a friend's change and an invitation never move the calendar, also not under a drag", async ({
  page,
}) => {
  await open(page);
  const box = (await visit(page, "Morning coffee").boundingBox())!;
  const calendar = await page.locator(".ag-scroll").boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + 8);
  await page.mouse.down();
  const trip = await read(page);
  const activities = trip.activities.map((a) =>
    a.name === "Bamboo grove walk" ? { ...a, name: "Bamboo at dawn" } : a,
  );
  await write(page, { ...trip, activities });
  await page.waitForTimeout(700);
  await expect(visit(page, "Bamboo at dawn")).toHaveCount(0);
  await page.mouse.up();
  await expect(visit(page, "Bamboo at dawn")).toBeVisible();

  const invited = { ...copyTrip(sampleTrip), title: "Porto" };
  const owner = account(page) + 500_000;
  await rpc(owner, "save_trip", invited, null);
  await rpc(owner, "invite_editor", invited.id, email(account(page)));
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page.getByText("“Porto” is now in My trips")).toBeVisible();
  expect(await page.locator(".ag-scroll").boundingBox()).toEqual(calendar);
});
