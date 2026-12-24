import { expect, type Page } from "@playwright/test";
import { open, test } from "./app";
import { addDays, type Trip } from "../lib/model";
import { sampleTrip } from "../lib/sampleTrip";

const day = sampleTrip.startDate;
const button = (p: Page, name: string) => p.getByRole("button", { name, exact: true });
const panel = (p: Page) => p.locator(".stay-panel:visible");
const night = (p: Page, n = 0) => p.locator('[data-night="' + addDays(day, n) + '"]');
async function openStays(p: Page, trip?: Trip) {
  await open(p, trip);
  await button(p, "Stays").click();
}
const bare: Trip = { ...sampleTrip, stays: [] };

test("drops a saved property, moves and resizes both edges, and schedules a visit without changing policy", async ({
  page,
}) => {
  await openStays(page, bare);
  const row = page.locator(".idea-card").filter({ hasText: "Hana House" });
  await row.click();
  await page.getByLabel("Hotel check-in").fill("14:00");
  await page.getByLabel("Hotel checkout").fill("10:00");
  await expect(page.locator(".activity-feedback")).toContainText("saved");
  await button(page, "Close panel").click();
  // A stay can't be dragged while an earlier change is still saving.
  const saved = () => expect(page.locator(".save-state")).toHaveText("Saved");
  await saved();
  await row.dragTo(night(page));
  const edit = panel(page);
  await edit.getByLabel("Checkout").fill("2027-04-07");
  await edit.getByRole("button", { name: "Add stay" }).click();
  await saved();
  await night(page).getByRole("button").dragTo(night(page, 2));
  await expect(edit.getByLabel("Checkout")).toHaveValue("2027-04-09");
  await button(page, "Save changes").click();
  await saved();
  await night(page, 2).locator(".start").dragTo(night(page, 1));
  await expect(edit.getByLabel("Check-in")).toHaveValue("2027-04-06");
  await button(page, "Save changes").click();
  await saved();
  await night(page, 3).locator(".end").dragTo(night(page, 2));
  await expect(edit.getByLabel("Checkout")).toHaveValue("2027-04-08");
  await edit.getByText(/Arrival, departure/).click();
  await edit.getByLabel("Planned arrival").fill("17:30");
  await button(page, "Save changes").click();
  await saved();
  await night(page, 1).getByRole("button").click();
  await edit.getByText(/Arrival, departure/).click();
  await expect(edit).toContainText("Hotel policy · In 2:00 PM · Out 10:00 AM");
  await button(page, "Schedule check-in").click();
  await expect(page.getByLabel("Start time")).toHaveValue("17:30");
  await expect(page.getByLabel("End time")).toHaveValue("17:45");
  await button(page, "Add visit").click();
  await expect(page.locator(".ag-event").filter({ hasText: "Check In" })).toBeVisible();
});
