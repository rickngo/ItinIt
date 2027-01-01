import { expect, type Page } from "@playwright/test";
import { newRow } from "../lib/model";
import { addTravelers } from "../lib/planning";
import { sampleTrip } from "../lib/sampleTrip";
import { account, copyTrip, open, read, test, write } from "./app";
import { invite } from "./cloudFixture";
import { createTrip } from "./saving";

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
  await createTrip(owner, invited);
  await invite(owner, invited.id, account(page));
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page.getByText("“Porto” is now in My trips")).toBeVisible();
  expect(await page.locator(".ag-scroll").boundingBox()).toEqual(calendar);
});

test("a line follows every name when a friend chooses who they are", async ({ page }) => {
  await open(page);
  const owner = account(page) + 500_000;
  const copy = copyTrip(sampleTrip);
  const trip = addTravelers(
    copy,
    ["Alexis", "Amy"].map((name) => ({ ...newRow(copy), name })),
  );
  await createTrip(owner, trip);
  await invite(owner, trip.id, account(page));
  await page.goto("/trips/" + trip.id);
  const names = page
    .getByRole("dialog", { name: "Which traveler are you?" })
    .locator(".traveler-choices button");
  await expect(names.first()).toBeVisible();
  const lines = await names.evaluateAll((all) =>
    all.map((name) => {
      const { borderBottomStyle, borderBottomWidth, borderTopWidth } = getComputedStyle(name);
      return [borderTopWidth, borderBottomWidth, borderBottomStyle].join(" ");
    }),
  );
  expect(lines.length).toBeGreaterThan(1);
  expect(new Set(lines)).toEqual(new Set(["0px 1px solid"]));
});
