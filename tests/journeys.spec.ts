import { expect } from "@playwright/test";
import { open, test } from "./app";

test("a flight abroad with a connection and an overnight leg", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "Transport", exact: true }).click();
  await page.getByRole("button", { name: "Add transport", exact: true }).click();
  const form = page.getByRole("dialog");
  for (const [i, [from, to, day, departure, arrivalDay, arrival]] of [
    ["HND", "LAX", "2027-04-07", "00:30", "2027-04-06", "18:30"],
    ["LAX", "JFK", "2027-04-06", "22:30", "2027-04-07", "06:45"],
  ].entries()) {
    if (i) await form.getByRole("button", { name: "Add connection" }).click();
    const leg = form.getByRole("group", { name: "Part " + (i + 1) });
    await leg.getByLabel("Transport mode").selectOption({ label: "Flight" });
    await leg.getByLabel("From airport").fill(from);
    await leg.getByLabel("To airport").fill(to);
    await leg.getByLabel("Departure date").fill(day);
    await leg.getByLabel("Departure time", { exact: true }).fill(departure);
    await leg.getByLabel("Arrival date").fill(arrivalDay);
    await leg.getByLabel("Arrival time", { exact: true }).fill(arrival);
  }
  await expect(form.locator("footer")).toContainText("LAX · 4h connection");
  await form.getByRole("button", { name: "Add transport" }).click();
  await expect(form).toHaveCount(0);

  await page.getByRole("button", { name: "Itinerary", exact: true }).click();
  await page.reload();
  const tuesday = page.locator('[data-ag-day="2027-04-06"]');
  const wednesday = page.locator('[data-ag-day="2027-04-07"]');
  await expect(tuesday.getByText("Lands at LAX")).toBeVisible();
  await expect(tuesday.getByText("Departs LAX")).toBeVisible();
  await expect(wednesday.getByText("Departs HND")).toBeVisible();
  await expect(wednesday.getByText("Lands at JFK")).toBeVisible();
  await expect(page.getByText("Tokyo → Los Angeles time")).toBeVisible();
  await expect(page.getByText("Los Angeles → New York time")).toBeVisible();
  // Everything after the landing reads the new clock and keeps its hour.
  await expect(wednesday.getByRole("button", { name: /^Fushimi Inari hike/ })).toHaveAccessibleName(
    /8:00–10:00 AM.*New York time/,
  );
  await tuesday.getByText("Lands at LAX").click();
  await expect(form.getByText("Departs · Apr 7 · 12:30 AM · Tokyo time")).toBeVisible();
  await expect(form.getByText("Arrives · Apr 6 · 6:30 PM · Los Angeles time")).toBeVisible();
});
