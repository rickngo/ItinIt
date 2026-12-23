import { expect, type Page } from "@playwright/test";
import { open, read, test } from "./app";
import { validateTrip, type Trip } from "../lib/model";
import { sampleTrip } from "../lib/sampleTrip";

const button = (p: Page, name: string) => p.getByRole("button", { name, exact: true });
const event = (p: Page, name: string) => p.locator(".ag-event").filter({ hasText: name });
const active = (p: Page) => p.locator(".activity-panel:visible");
async function openPlanner(page: Page, trip?: Trip) {
  await open(page, trip);
  await expect(page.locator(".save-state")).toHaveText("Saved");
}

test("retains a visit note across all three themes, dark mode, a paused draft and a saved reload", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await openPlanner(page);
  await event(page, "Morning coffee").click();
  const notes = active(page).getByLabel("Visit notes");
  const text = "Meet at the north gate";
  await notes.fill(text);
  const persisted = async () => JSON.stringify(await read(page));
  const before = await persisted();
  const banner = () => page.locator(".trip-art").boundingBox();
  const initialBanner = await banner();
  for (const theme of ["Explorer", "Rosewood", "Daybreak"]) {
    await button(page, "Settings").click();
    await page.getByLabel("Theme", { exact: true }).selectOption({ label: theme });
    await button(page, theme === "Rosewood" ? "Dark" : "Light").click();
    await button(page, "Close settings").click();
    await expect(page.locator("html")).toHaveAttribute("data-design", theme.toLowerCase());
    await expect(notes).toHaveValue(text);
    await expect(page.locator(".save-state")).toHaveText("Editing");
  }
  await button(page, "Close panel").click();
  await button(page, "Transport").click();
  await expect(button(page, "Resume")).toHaveAccessibleDescription(/Morning coffee/);
  expect(await banner()).toEqual(initialBanner);
  expect(await persisted()).toBe(before);
  await button(page, "Resume").press("Enter");
  await expect(notes).toHaveValue(text);
  await button(page, "Save changes").click();
  await expect(page.locator(".save-state")).toHaveText("Saved");
  await page.reload();
  await event(page, "Morning coffee").click();
  await expect(notes).toHaveValue(text);
});

test("keeps a right-edge visit visible through Resume and returns keyboard focus on Cancel", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await openPlanner(page);
  const picnic = event(page, "Picnic by the canal").locator(".ag-event-title");
  await picnic.press("Enter");
  await expect(picnic).toBeInViewport({ ratio: 0.98 });
  await active(page).getByLabel("Visit notes").fill("Meet by the bridge");
  await button(page, "Activities").click();
  await button(page, "Resume").press("Enter");
  await expect(picnic).toBeInViewport({ ratio: 0.98 });
  await button(page, "Cancel").press("Enter");
  await expect(picnic).toBeFocused();
});

test("keeps a reference with its own alternative while weighing another booking", async ({ page }) => {
  await openPlanner(page);
  await event(page, "Pottery studio visit").click();
  const panel = active(page);
  await button(page, "Add options").click();
  await panel.getByLabel("Add a saved activity").selectOption({ label: "Morning coffee" });
  await panel.getByText("Notes & booking", { exact: true }).click();
  const choice = panel.getByLabel("Booked option");
  const reference = panel.getByLabel("Booking reference");
  await reference.fill("STUDIO-42");
  await choice.selectOption({ label: "Morning coffee" });
  await expect(reference).toHaveValue("");
  await choice.selectOption({ label: "Pottery studio visit" });
  await expect(reference).toHaveValue("STUDIO-42");
  await button(page, "Save changes").click();
  await expect(panel).toBeHidden();
  await page.reload();
  const trip = await read(page);
  const booked = trip.visits.flatMap((v) => v.bookings).find((b) => b.reference === "STUDIO-42");
  expect(booked?.activityId).toBe(trip.activities.find((a) => a.name === "Pottery studio visit")!.id);
});

test("preserves both saved confirmations after inspecting a booked backup", async ({ page }) => {
  const trip = structuredClone(sampleTrip);
  const idFor = (name: string) => trip.activities.find((a) => a.name === name)!.id;
  const studio = idFor("Pottery studio visit");
  const coffee = idFor("Morning coffee");
  const visit = trip.visits.find((v) => v.bookings.some((b) => b.activityId === studio))!;
  visit.plan = {
    kind: "choice",
    label: "Birthday outing",
    primaryActivityId: null,
    candidateActivityIds: [studio, coffee],
  };
  visit.bookings = [
    { activityId: studio, reference: "STUDIO-42", ticketTime: visit.time },
    { activityId: coffee, reference: "CAFE-22", ticketTime: visit.time },
  ];
  validateTrip(trip);
  await openPlanner(page, trip);
  await event(page, "Birthday outing").click();
  const panel = active(page);
  const choice = panel.getByLabel("Booked option");
  if (!(await choice.isVisible())) await panel.getByText("Notes & booking", { exact: true }).click();
  await choice.selectOption({ label: "Morning coffee" });
  await expect(panel.getByLabel("Booking reference")).toHaveValue("CAFE-22");
  await choice.selectOption({ label: "Pottery studio visit" });
  await panel.getByLabel("Visit notes").fill("Meet after lunch");
  await button(page, "Save changes").click();
  await expect(panel).toBeHidden();
  await page.reload();
  const saved = (await read(page)).visits.find((v) => v.id === visit.id)!;
  expect(saved.notes).toBe("Meet after lunch");
  expect(saved.bookings).toEqual(visit.bookings);
});

test("keeps all three paused edits reachable, including notes entered before closing", async ({ page }) => {
  await openPlanner(page);
  for (const title of ["Morning coffee", "Fushimi Inari hike", "Picnic by the canal"]) {
    await event(page, title).click();
    await active(page)
      .getByLabel("Visit notes")
      .fill("Bring cash for " + title);
  }
  await button(page, "Close panel").click();
  await button(page, "Transport").click();
  await expect(button(page, "Resume")).toHaveAccessibleDescription("3 unsaved drafts");
  await button(page, "Resume").click();
  const drafts = active(page).getByLabel("Unsaved drafts");
  for (const [resumed, next] of [
    ["Picnic", "Morning"],
    ["Morning", "Fushimi"],
    ["Fushimi", "Picnic"],
  ]) {
    await expect(active(page).getByLabel("Visit notes")).toHaveValue(new RegExp(resumed));
    await expect(drafts.locator("option")).toHaveCount(2);
    const option = await drafts.locator("option").filter({ hasText: next }).getAttribute("value");
    await drafts.selectOption(option);
    await button(page, "Resume").click();
  }
  await expect(active(page).getByLabel("Visit notes")).toHaveValue("Bring cash for Picnic by the canal");
  await button(page, "Cancel").click();
  await expect(button(page, "Resume")).toHaveAccessibleDescription("2 unsaved drafts");
});

test("closing a stay leaves nothing behind, and unsaved work or a message never moves the calendar", async ({
  page,
}) => {
  await openPlanner(page);
  const top = async () => (await page.locator(".ag-scroll").boundingBox())!.y;
  const undo = async () => (await button(page, "Undo").boundingBox())!.x;
  const before = [await top(), await undo()];
  const stay = page.locator(".ag-stay-group button").first();
  await stay.click();
  await expect(active(page)).toBeVisible();
  await button(page, "Close panel").click();
  await expect(active(page)).toHaveCount(0);
  await expect(button(page, "Resume")).toHaveCount(0);
  await event(page, "Morning coffee").click();
  await active(page).getByLabel("Visit notes").fill("Bring cash");
  await stay.click();
  await expect(active(page).locator(".paused-drafts")).toContainText("Morning coffee");
  await button(page, "Close panel").click();
  await expect(button(page, "Resume")).toBeVisible();
  expect([await top(), await undo()]).toEqual(before);
});

test("flags the original reservation in the saved result, both agenda views, the day overview and Activities", async ({
  page,
}) => {
  await openPlanner(page);
  const pottery = event(page, "Pottery studio visit").locator(".ag-event-title");
  await pottery.press("Enter");
  await active(page).getByLabel("Day", { exact: true }).fill("2027-04-08");
  await button(page, "Save changes").press("Enter");
  await button(page, "Confirm move").press("Enter");
  await expect(pottery).toBeFocused();
  await expect(page.locator(".saved-feedback")).toContainText(/Apr 8.*Reserved for Apr 7/);
  await page.reload();
  await expect(pottery).toHaveAccessibleName(/Check booking.*Apr 7.*2:00 PM.*3:30 PM/);
  const mark = pottery.getByRole("img", { name: /Check booking.*Apr 7/ });
  await mark.hover();
  await expect(page.locator(".hint")).toHaveText(/Check booking.*Apr 7/);
  await page.locator('[data-ag-header="2027-04-08"] button.ag-place').click();
  await expect(
    page.locator(".day-places:popover-open").getByRole("button").filter({ hasText: "Pottery studio visit" }),
  ).toContainText(/Check booking.*Booked for Apr 7.*2:00 PM.*3:30 PM/);
  await page.keyboard.press("Escape");
  await button(page, "List").click();
  await expect(mark).toBeVisible();
  await button(page, "Activities").click();
  await expect(page.locator(".activity-row").filter({ hasText: "Pottery studio visit" })).toContainText(
    /Apr 8.*Check booking/,
  );
});

test("puts keyboard entry and validation recovery on the relevant field", async ({ page }) => {
  await openPlanner(page);
  await button(page, "New activity").press("Enter");
  const quick = page.locator(".quick-activity input");
  await quick.fill("Kyoto evening market");
  await quick.press("Enter");
  const form = active(page);
  await expect(form.getByLabel("Name", { exact: true })).toBeFocused();
  await form.getByText("More", { exact: true }).click();
  const duration = form.getByLabel("Usual duration (min)");
  await duration.fill("0");
  await expect(duration).toHaveAccessibleDescription(/Usual duration must be/);
  await button(page, "Stays").click();
  await button(page, "Review edits").click();
  await expect(duration).toBeFocused();
  await duration.fill("75");
  await expect(page.locator(".save-state")).toHaveText("Saved");
  await page.reload();
  const trip = await read(page);
  expect(trip.activities.find((a) => a.name === "Kyoto evening market")?.suggestedDuration).toBe(75);
});

test("a usual duration can be cleared without the form jumping, and its visits then last an hour", async ({
  page,
}) => {
  await openPlanner(page);
  await button(page, "New activity").press("Enter");
  const quick = page.locator(".quick-activity input");
  await quick.fill("Kyoto evening market");
  await quick.press("Enter");
  const form = active(page);
  await form.getByText("More", { exact: true }).click();
  const duration = form.getByLabel("Usual duration (min)");
  await duration.fill("75");
  await expect(form.getByText("Usual duration saved")).toBeVisible();
  await page.reload();
  await button(page, "Activities").click();
  await page.locator(".activity-title").filter({ hasText: "Kyoto evening market" }).click();
  await expect(duration).toHaveValue("75");
  await duration.fill("");
  await expect(form.getByText("Usual duration saved")).toBeVisible();
  await expect(duration).toBeVisible();
  const trip = await read(page);
  expect(trip.activities.find((a) => a.name === "Kyoto evening market")?.suggestedDuration).toBeUndefined();
  await form.getByRole("button", { name: "Add to itinerary" }).click();
  await page.getByLabel("Start time", { exact: true }).fill("09:00");
  await expect(page.getByLabel("End time", { exact: true })).toHaveValue("10:00");
});

test("keeps Custom keyboard controls above Apply at laptop zoom with the editor open", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 640 });
  await openPlanner(page);
  await event(page, "Morning coffee").click();
  await button(page, "Settings").press("Enter");
  await button(page, "Card style").press("Enter");
  await button(page, "Custom").press("Enter");
  const fields = page.locator(".ag-fields input");
  await expect(fields).toHaveCount(6);
  for (const input of await fields.all()) {
    await page.keyboard.press("Tab");
    await expect(input).toBeFocused();
    await expect(input).toBeInViewport({ ratio: 1 });
    const box = (await input.boundingBox())!;
    expect(box.y + box.height).toBeLessThan((await button(page, "Apply").boundingBox())!.y);
  }
  await page.keyboard.press("Escape");
  await expect(button(page, "Settings")).toBeFocused();
});

test("pauses a stay comparison on close and discards it only with Cancel", async ({ page }) => {
  await openPlanner(page);
  await button(page, "Stays").click();
  const night = page.locator('[data-night="2027-04-05"]').getByRole("button").first();
  await night.click();
  const checkout = active(page).getByLabel("Checkout");
  await checkout.fill("2027-04-08");
  await button(page, "Compare hotels").click();
  await active(page).getByLabel("Another hotel").fill("Bay House");
  await button(page, "Add option").click();
  await button(page, "Close panel").click();
  await expect(button(page, "Resume")).toBeFocused();
  await button(page, "Resume").press("Enter");
  await expect(checkout).toHaveValue("2027-04-08");
  await expect(page.getByLabel("Compare hotels", { exact: true })).toContainText("Bay House");
  await button(page, "Cancel").click();
  await expect(button(page, "Resume")).toHaveCount(0);
  await night.click();
  await expect(checkout).toHaveValue("2027-04-10");
  await expect(active(page)).not.toContainText("Bay House");
});
