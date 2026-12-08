import { expect, test } from "@playwright/test";
import { agendaItems } from "../lib/model";
import { mergeEdit, moveEntry, updateTripDetails } from "../lib/planning";
import { sampleTrip } from "../lib/seed";

test("selects destination zones on create and edit without the browser's zone list", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(Intl, "supportedValuesOf", { value: undefined });
  });
  await page.goto("/");
  await page.getByRole("banner").getByRole("button", { name: "My trips" }).click();
  const form = page.getByRole("dialog");
  await form.getByRole("button", { name: "Create trip" }).click();
  await form.getByLabel("Trip name").fill("Himalayan weekend");
  await form.getByLabel("Destination", { exact: true }).fill("Kathmandu");
  await form.getByLabel("Start date").fill("2027-06-10");
  await form.getByLabel("End date").fill("2027-06-11");
  const zone = form.getByRole("combobox", { name: "Destination time zone" });
  await zone.fill("Kathmandu");
  await expect(form.getByRole("option", { name: "Asia/Kathmandu", exact: true })).toBeVisible();
  await zone.press("ArrowDown");
  await zone.press("Enter");
  await expect(zone).toHaveValue("Asia/Kathmandu");
  await form.getByRole("button", { name: "Create trip" }).click();
  await expect(page.getByText("Asia/Kathmandu local time")).toBeVisible();

  await page.getByRole("button", { name: "Edit trip", exact: true }).click();
  await expect(zone).toHaveValue("Asia/Kathmandu");
  await zone.fill("Australia Lord Howe");
  await form.getByRole("option", { name: "Australia/Lord_Howe", exact: true }).click();
  await form.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Australia/Lord Howe local time")).toBeVisible();
  await page.reload();
  await expect(page.getByText("Australia/Lord Howe local time")).toBeVisible();
});

test("zone edits preserve scheduled clock times and cannot merge with stale scheduling", () => {
  const timeZone = "America/Edmonton";
  const rezoned = updateTripDetails(sampleTrip, { ...sampleTrip, timeZone });
  const saved = mergeEdit(sampleTrip, rezoned, sampleTrip);
  expect(saved.timeZone).toBe(timeZone);
  const schedule = (trip: typeof sampleTrip) => agendaItems(trip).map((item) => [item.date, item.time, item.endTime]);
  expect(schedule(saved)).toEqual(schedule(sampleTrip));
  for (const record of [...saved.visits, ...saved.blocks, ...saved.splits]) {
    expect(record.time.start.zone).toBe(timeZone);
    expect(record.time.end.zone).toBe(timeZone);
  }

  const existing = sampleTrip.visits[0];
  const moved = moveEntry(sampleTrip, existing.id, sampleTrip.startDate, "18:00");
  expect(() => mergeEdit(sampleTrip, moved, saved)).toThrow(/another session/);
  expect(() => mergeEdit(sampleTrip, rezoned, mergeEdit(sampleTrip, moved, sampleTrip))).toThrow(/another session/);

  const added = moveEntry(sampleTrip, sampleTrip.activities[0].id, sampleTrip.startDate, "18:00");
  expect(() => mergeEdit(sampleTrip, rezoned, mergeEdit(sampleTrip, added, sampleTrip))).toThrow(/another session/);
});
