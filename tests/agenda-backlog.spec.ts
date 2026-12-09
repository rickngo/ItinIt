import { expect, test, type Page } from "@playwright/test";

async function addTimedActivity(
  page: Page,
  name: string,
  start: string,
  end: string,
) {
  await page.getByRole("button", { name: /^Add activity ·/ }).click();
  await page.getByRole("button", { name: "More options" }).click();
  const editor = page.getByRole("dialog", { name: "Add itinerary item" });
  await editor.getByLabel("Name", { exact: true }).fill(name);
  await editor.getByRole("button", { name: "Timed", exact: true }).click();
  await editor.getByLabel("Start time").fill(start);
  await editor.getByLabel("End time").fill(end);
  return editor;
}

test("names overlapping commitments and preserves the draft for adjustment", async ({
  page,
}) => {
  await page.goto("/");
  const editor = await addTimedActivity(page, "Market tasting", "13:15", "15:15");
  await editor.getByRole("button", { name: "Add item" }).click();
  const warning = page.getByRole("dialog", { name: "Overlapping commitments" });
  await expect(warning.getByRole("listitem")).toHaveText([
    /Lunch at Nishiki Market/,
    /Explore Gion/,
  ]);

  await warning.getByRole("button", { name: "Adjust time" }).click();
  await expect(editor.getByLabel("Name", { exact: true })).toHaveValue(
    "Market tasting",
  );
  await expect(editor.getByLabel("Start time")).toHaveValue("13:15");
  await editor.getByLabel("Start time").fill("15:00");
  await editor.getByLabel("End time").fill("15:25");
  await editor.getByRole("button", { name: "Add item" }).click();
  await expect(warning.getByRole("listitem")).toHaveText([/Explore Gion/]);
  await warning.getByRole("button", { name: "Keep overlap" }).click();
  await expect(editor).toHaveCount(0);
  await page.reload();
  await expect(
    page.getByRole("button", { name: /Market tasting.*Time conflict/ }),
  ).toBeVisible();
});

test("opens a timed draft when adjusting an overlapping drop from the library", async ({
  page,
}) => {
  await page.goto("/");
  const card = page.locator("aside .idea-card").filter({ hasText: "Kyoto Railway Museum" });
  const day = page.locator('[data-ag-day="2027-04-05"]');
  await card.dragTo(day, {
    sourcePosition: { x: 10, y: 6 },
    targetPosition: { x: 35, y: (10 - 7) * 68 + 12 },
  });
  const warning = page.getByRole("dialog", { name: "Overlapping commitments" });
  await expect(warning.getByRole("listitem")).toHaveText([/Kiyomizu-dera/]);
  await warning.getByRole("button", { name: "Adjust time" }).click();
  const editor = page.getByRole("dialog", { name: "Add itinerary item" });
  await expect(editor.getByLabel("Name", { exact: true })).toHaveValue("Kyoto Railway Museum");
  await expect(editor.getByLabel("Start time")).toHaveValue("10:00");
  await editor.getByLabel("Start time").fill("11:30");
  await editor.getByLabel("End time").fill("12:30");
  await editor.getByRole("button", { name: "Add item" }).click();
  await expect(
    day.getByRole("button", { name: /Kyoto Railway Museum.*11:30 AM–12:30 PM/ }),
  ).toBeVisible();
});

test("keeps a region title readable when its visit starts at the same time", async ({
  page,
}) => {
  await page.goto("/");
  const title = "Afternoon around the old market";
  await page.getByRole("button", { name: /^Add activity ·/ }).click();
  await page.getByRole("button", { name: "More options" }).click();
  const editor = page.getByRole("dialog", { name: "Add itinerary item" });
  await editor.getByLabel("Name", { exact: true }).fill(title);
  await editor.getByRole("combobox", { name: "Type", exact: true }).selectOption({
    label: "Region block",
  });
  await editor.getByLabel("Region", { exact: true }).fill("Shimogyo");
  await editor.getByLabel("Start time").fill("18:00");
  await editor.getByLabel("End time").fill("20:00");
  await editor.getByRole("button", { name: "Add item" }).click();

  const childEditor = await addTimedActivity(page, "Cooking class", "18:00", "19:00");
  await childEditor.getByRole("combobox", { name: "Region outing", exact: true }).selectOption({
    label: title,
  });
  await childEditor.getByRole("button", { name: "Add item" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const region = page.getByRole("button", { name: new RegExp(`^${title},`) });
  const label = region.locator(".ag-event-name");
  const visit = page.getByRole("button", { name: /Cooking class.*6:00/ });
  await expect(visit).toBeVisible();
  await expect(label).toBeVisible();
  const bounds = await label.boundingBox();
  const childBounds = await visit.boundingBox();
  expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(childBounds!.x);
  expect(await label.evaluate((name) => name.scrollWidth)).toBeLessThanOrEqual(
    bounds!.width + 1,
  );
});

test.describe("phone agenda", () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test("opens the shared legend by touch without page overflow", async ({
    page,
  }) => {
    await page.goto("/");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
    await page.getByRole("button", { name: "Activities", exact: true }).tap();
    const header = page.locator(".trip-view-tools");
    await expect(header.getByText("Saved on this device")).toBeVisible();
    await header.getByRole("button", { name: "Legend", exact: true }).tap();
    const legend = page.getByRole("dialog", { name: "Legend", exact: true });
    await expect(legend.getByRole("listitem")).toHaveText(["Activity", "Food & drink", "Hotel stay", "Transport"]);
    await legend.getByRole("button", { name: "Category colors" }).tap();
    await expect(page.getByRole("dialog", { name: "Category colors" })).toBeVisible();
  });
});

test("leaves the final night blank until a stay is explicitly added", async ({ page }) => {
  await page.goto("/");
  const finalDay = "2027-04-10";
  const finalNight = page.locator(`[data-ag-overnight="${finalDay}"]`);
  await expect(finalNight).toBeEmpty();
  await page.getByRole("button", { name: "Accommodation", exact: true }).click();
  await page.getByRole("button", { name: "Add stay", exact: true }).click();
  const editor = page.getByRole("dialog", { name: "Add itinerary item" });
  await editor.getByLabel("Name", { exact: true }).fill("Airport hotel");
  await editor.getByLabel("Check-in").fill(finalDay);
  await editor.getByRole("button", { name: "Add stay" }).click();
  await page.getByRole("button", { name: "Itinerary", exact: true }).click();
  await expect(finalNight.getByRole("button", { name: "Airport hotel" })).toBeVisible();
});

test("keeps activity sidebar groups independently expandable", async ({ page }) => {
  await page.goto("/");
  const sidebar = page.locator("aside");
  const unplanned = sidebar.locator("details").filter({ has: page.locator("summary", { hasText: /^Unplanned/ }) });
  const planned = sidebar.locator("details").filter({ has: page.locator("summary", { hasText: /^Planned/ }) });
  const reusable = sidebar.locator("details").filter({ has: page.locator("summary", { hasText: /^Reusable$/ }) });
  await expect(unplanned).toHaveAttribute("open", "");
  await expect(planned).not.toHaveAttribute("open");
  await expect(reusable).not.toHaveAttribute("open");
  await unplanned.locator("summary").press("Enter");
  await planned.locator("summary").click();
  await expect(unplanned).not.toHaveAttribute("open");
  await expect(planned.getByRole("button", { name: /^Heritage Kiyomizu-dera/ })).toBeVisible();
  await reusable.locator("summary").click();
  await expect(reusable.getByRole("button", { name: /Freshen Up/ })).toBeVisible();
});

test("schedules an overnight leg from the itinerary and shows its full span after reopening", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Jump to day").selectOption("2027-04-09");
  await page.getByRole("button", { name: "Add transport", exact: true }).click();
  const editor = page.getByRole("dialog", { name: "Add transport leg" });
  const mode = editor.getByLabel("Transport mode");
  await expect(mode.locator("optgroup[label='Transport presets'] option")).toHaveText(
    ["Flight", "Train", "Bus", "Car", "Ferry", "Walk"],
  );
  await mode.selectOption({ label: "Walk" });
  await expect(editor.getByLabel("Name", { exact: true })).toHaveCount(0);
  await expect(editor.getByLabel("From", { exact: true })).toHaveValue("");
  await expect(editor.getByLabel("To", { exact: true })).toHaveValue("");
  await expect(editor.getByLabel("Departure date")).toHaveValue("2027-04-09");
  await editor.getByLabel("From", { exact: true }).fill("North station");
  await editor.getByLabel("To", { exact: true }).fill("South station");
  await editor.getByLabel("Departure time", { exact: true }).fill("23:00");
  await editor.getByLabel("Arrival date").fill("2027-04-10");
  await editor.getByLabel("Arrival time", { exact: true }).fill("02:00");
  await editor.getByRole("button", { name: "Add leg" }).click();
  await expect(editor).toHaveCount(0);

  await page.reload();
  const first = page.locator('[data-ag-day="2027-04-09"] [data-leg-segment="first"]');
  const last = page.locator('[data-ag-day="2027-04-10"] [data-leg-segment="last"]');
  await expect(first.getByRole("button")).toHaveAccessibleName(/North station → South station.*11:00 PM.*2:00 AM.*3h/);
  await expect(first.getByText("3h", { exact: true })).toBeVisible();
  await expect(first).toHaveCSS("height", "64px");
  await expect(last).toHaveCSS("height", "132px");
  await last.getByRole("button").click();
  await expect(page.getByRole("dialog").getByLabel("Transport mode").locator("option:checked")).toHaveText("Walk");
});
