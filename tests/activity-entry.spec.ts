import { expect } from "@playwright/test";
import { failNextSave, open, test } from "./app";

test.describe("saved entries", () => {
  test.use({ reducedMotion: "reduce" });
  test("saves list entries by name and makes optional details and cancel clear", async ({ page }) => {
    await open(page);
    for (const [tab, noun, detailName, title, saveLabel] of [
      ["Stays", "hotel", "City inn", "Save a hotel", "Save hotel"],
      ["Transport", "transport mode", "City shuttle", "Save a transport mode", "Save transport mode"],
    ]) {
      await page
        .getByRole("navigation", { name: "Trip sections" })
        .getByRole("button", { name: tab, exact: true })
        .click();
      if (noun === "transport mode") {
        await page.getByRole("button", { name: "Add transport", exact: true }).click();
        const modes = page.getByLabel("Transport mode");
        const mode = page.getByRole("dialog", { name: /transport mode/i });
        await modes.selectOption("new");
        await mode.getByText("Optional details").click();
        await expect(mode.getByLabel("Region", { exact: true })).toHaveCount(0);
        await mode.getByLabel("Name", { exact: true }).fill(detailName);
        await mode.getByRole("button", { name: "Cancel" }).click();
        await expect(modes.locator("option", { hasText: detailName })).toHaveCount(0);
        await modes.selectOption("new");
        await mode.getByLabel("Name", { exact: true }).fill(detailName);
        await mode.getByRole("button", { name: saveLabel }).click();
        await page.getByRole("button", { name: "Edit mode" }).click();
        await mode.getByRole("button", { name: "Delete mode" }).click();
        await mode.getByRole("button", { name: "Delete", exact: true }).click();
        await expect(modes.locator("option", { hasText: detailName })).toHaveCount(0);
        await page.getByRole("button", { name: "Cancel", exact: true }).click();
        continue;
      }
      const library = page.locator(".ideas.full");
      const header = library.locator(".shelf-heading");
      const add = header.getByRole("button", { name: `New ${noun}` });
      await expect(add).toHaveText("New hotel");
      await expect(add).toHaveClass(/\bprimary\b/);
      await expect(library.getByRole("group", { name: "Layout" })).toBeVisible();
      await expect(library.getByLabel("Filter by planning status")).toHaveCount(0);
      await expect(library.locator(".column-status, .library-quick-add")).toHaveCount(0);
      // Search, filters and sort share one toolbar row.
      const controls = await library
        .locator(".hotel-tools")
        .locator(".search-input, .view-menu-button, .library-sort")
        .evaluateAll((elements) =>
          elements.map((el) => el.getBoundingClientRect()).map((r) => r.top + r.height / 2),
        );
      expect(controls).toHaveLength(3);
      expect(Math.max(...controls) - Math.min(...controls)).toBeLessThan(1);
      await add.click();
      const dialog = page.getByRole("dialog", { name: title });
      const name = dialog.getByRole("textbox", { name: "Name", exact: true });
      await expect(name).toHaveAttribute("required", "");
      await expect(dialog.getByLabel("Region", { exact: true })).toBeVisible();
      await name.fill(detailName);
      await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
      await expect(library.getByText(detailName, { exact: true })).toHaveCount(0);
      await add.click();
      await name.fill(detailName);
      await dialog.getByRole("button", { name: saveLabel, exact: true }).click();
      await expect(library.getByText(detailName, { exact: true })).toBeVisible();
      await library.locator(".idea-card").filter({ hasText: detailName }).click();
      const edit = page.getByRole("dialog", { name: "Hotel details" });
      const nameMark = edit
        .locator("label")
        .filter({
          has: page.getByRole("textbox", { name: "Name", exact: true }),
        })
        .locator(".required-mark");
      expect(await nameMark.evaluate((mark) => getComputedStyle(mark, "::after").content)).toBe('"*"');
      await expect(edit.getByLabel("Categories", { exact: true })).toHaveCount(0);
      await expect(edit.locator("footer").getByRole("button", { name: "Add to itinerary" })).toBeVisible();
      const trash = edit.locator("header").getByRole("button", { name: "Delete from library" });
      await expect(trash).toHaveText("");
      await trash.click();
      const confirm = page.getByRole("dialog", { name: /^Delete / });
      await confirm.getByRole("button", { name: "Cancel" }).click();
      await expect(edit).toBeVisible();
      await trash.click();
      await confirm.getByRole("button", { name: "Delete" }).click();
      await expect(edit).toHaveCount(0);
      await expect(library.getByText(detailName, { exact: true })).toHaveCount(0);
    }
    await page.getByRole("button", { name: "Itinerary", exact: true }).click();
    const agenda = page.getByRole("region", { name: /daily agenda/ });
    await expect(agenda.getByRole("button", { name: /Museum tour|City inn|City shuttle/ })).toHaveCount(0);
  });

  test("keeps the day and search, schedules a saved idea and moves its visit", async ({ page }) => {
    await open(page);
    const tab = (name: string) =>
      page
        .getByRole("navigation", { name: "Trip sections" })
        .getByRole("button", { name, exact: true })
        .click();
    const dialog = page.getByRole("dialog");
    await page.getByRole("button", { name: "Next day" }).click();
    await expect(page.locator('[data-ag-header="2027-04-06"]')).toBeInViewport({ ratio: 0.9 });
    await tab("Activities");
    await page.getByLabel("Search activities").fill("studio");
    await tab("Transport");
    await page.getByRole("button", { name: "Add transport", exact: true }).click();
    await expect(dialog.getByLabel("Departure date")).toHaveValue("2027-04-06");
    await dialog.getByLabel("Transport mode").selectOption({ label: "Flight" });
    await expect(dialog.getByLabel("From airport")).toBeVisible();
    await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
    await tab("Stays");
    await page.getByRole("button", { name: "Add stay", exact: true }).click();
    await expect(dialog.getByLabel("Check-in")).toHaveValue("2027-04-06");
    await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
    await tab("Activities");
    await expect(page.getByLabel("Search activities")).toHaveValue("studio");
    await page.getByRole("button", { name: "New activity" }).click();
    await page.getByLabel("Activity name").fill("Textile studio");
    await page.getByRole("button", { name: "Add", exact: true }).click();
    const row = page.locator(".activity-row").filter({ hasText: "Textile studio" });
    await expect(page.locator(".activity-panel")).toBeVisible();
    await page.getByRole("button", { name: "Add to itinerary" }).click();
    await expect(dialog).toHaveAttribute("aria-modal", "false");
    await expect(dialog.getByLabel("Day", { exact: true })).toHaveValue("2027-04-06");
    await dialog.getByLabel("Start time").fill("16:30");
    await expect(dialog.getByLabel("End time")).toHaveValue("17:30");
    await dialog.getByRole("button", { name: "Add visit", exact: true }).click();
    const firstVisit = page
      .locator('[data-ag-day="2027-04-06"]')
      .getByRole("button", { name: /^Textile studio,/ });
    await expect(firstVisit).toBeInViewport();
    await firstVisit.click();
    await dialog.getByLabel("Day", { exact: true }).fill("2027-04-09");
    await dialog.getByRole("button", { name: "Save changes" }).press("Enter");
    await expect(
      page.locator('[data-ag-day="2027-04-09"]').getByRole("button", { name: /^Textile studio,/ }),
    ).toBeInViewport();
    await page.getByRole("button", { name: "Add an activity on 2027-04-09" }).click();
    await dialog.getByLabel("Activity").fill("textile studio");
    await expect(dialog.getByText("From your saved activities")).toBeVisible();
    await dialog.getByRole("button", { name: "Add to Friday" }).click();
    await page.reload();
    await expect(
      page.locator('[data-ag-day="2027-04-09"]').getByRole("button", { name: /^Textile studio,/ }),
    ).toHaveCount(1);
    await expect(
      page
        .getByRole("region", { name: /daily agenda/ })
        .getByRole("button", { name: "Textile studio", exact: true }),
    ).toHaveCount(1);
    await tab("Activities");
    await expect(row).toHaveCount(1);
    await expect(row.getByText("2 visits")).toBeVisible();
    await expect(row.getByRole("button", { name: "Add another visit to Textile studio" })).toBeVisible();
    await row.getByText("2 visits").click();
    await expect(page.locator(".visit-line")).toHaveText([/Apr 9.*4:30 PM/, /Apr 9.*Anytime/]);
  });
});

test("a grid click uses the slot and the saved activity's duration; cancel leaves no visit", async ({
  page,
}) => {
  await open(page);
  await page.getByRole("button", { name: "Activities", exact: true }).click();
  await page.getByRole("button", { name: "New activity" }).click();
  const dialog = page.getByRole("dialog");
  await page.getByLabel("Activity name").fill("Garden drawing");
  await page.getByLabel("Activity name").press("Enter");
  await page.getByText("More", { exact: true }).click();
  await expect(page.getByLabel("Usual duration (min)")).toHaveValue("");
  await page.getByLabel("Usual duration (min)").fill("45");
  await expect(page.getByText("Usual duration saved")).toBeVisible();
  await page.getByRole("button", { name: "Itinerary", exact: true }).click();
  const day = page.locator('[data-ag-day="2027-04-07"]');
  const tick = page.getByText("4 PM", { exact: true }).and(page.locator(".ag-tick"));
  await tick.scrollIntoViewIfNeeded();
  const tickBox = (await tick.boundingBox())!,
    dayBox = (await day.boundingBox())!;
  await page.mouse.click(dayBox.x + 14, tickBox.y + 4);
  await expect(dialog.getByLabel("Set a time")).toBeChecked();
  await expect(dialog.getByLabel("Start time")).toHaveValue("16:00");
  await dialog.getByLabel("Activity").fill("Garden draw");
  await dialog.getByRole("button", { name: "Garden drawing", exact: true }).click();
  await expect(dialog.getByLabel("End time")).toHaveValue("16:45");
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(day.getByRole("button", { name: /^Garden drawing,/ })).toHaveCount(0);
});

test("typing a new name when scheduling an existing idea leaves the saved idea unchanged", async ({
  page,
}) => {
  await open(page);
  await page.getByRole("button", { name: "Add an activity on 2027-04-05", exact: true }).click();
  const dialog = page.getByRole("dialog");
  const name = dialog.getByLabel("Activity");
  await name.fill("Kyoto Railway Museum");
  await expect(dialog.getByText("From your saved activities")).toBeVisible();
  await name.fill("Garden visit");
  await dialog.getByRole("button", { name: "Add to Monday" }).click();
  await expect(
    page
      .getByRole("region", { name: /daily agenda/ })
      .getByRole("button", { name: "Garden visit", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Activities", exact: true }).click();
  await expect(page.getByText("Kyoto Railway Museum", { exact: true })).toBeVisible();
});

test("pins new names once above filtered results and keeps selection, filters and keyboard editing independent", async ({
  page,
}) => {
  await open(page);
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  await button("Activities").click();
  const search = page.getByLabel("Search activities");
  await search.fill("Kamo");
  await button("Filters").click();
  await page.locator(".view-menu:popover-open summary").filter({ hasText: "Subcategory" }).click();
  await page.getByRole("checkbox", { name: "Outdoors", exact: true }).check();
  await button("Filters · 1").click();
  await button("Sort by Activity").click();
  const names = page.locator(".activity-title strong");
  for (const name of ["Pottery lesson", "Tea ceremony"]) {
    await button("New activity").click();
    const input = page.locator(".quick-activity input");
    await input.fill(name);
    if (name.startsWith("Tea")) await button("Add").click();
    else await input.press("Enter");
    await expect(input).toHaveCount(0);
    const details = page.getByRole("complementary", { name: "Activity details" });
    await expect(details.getByLabel("Name", { exact: true })).toHaveValue(name);
  }
  await expect(names).toHaveText(["Tea ceremony", "Pottery lesson", "Evening on the Kamo River"]);
  await expect(page.getByText("Outside current filters")).toHaveCount(2);
  await page.locator(".activity-title").first().press("ArrowDown");
  await expect(page.locator(".activity-panel:visible").getByLabel("Name", { exact: true })).toHaveValue(
    "Pottery lesson",
  );
  await page.getByLabel("Address", { exact: true }).fill("Near the river");
  await page.locator(".activity-title").nth(1).press("ArrowUp");
  await page.getByLabel("Address", { exact: true }).fill("By the park");
  await expect(page.locator(".save-state")).toHaveText("Saved");
  await button("Dismiss").click();
  await expect(names).toHaveText(["Evening on the Kamo River"]);
  await expect(search).toHaveValue("Kamo");
  await expect(button("Filters · 1")).toBeVisible();
  await button("Filters · 1").click();
  await button("Clear all").click();
  await button("Filters").click();
  await expect(page.getByLabel("Sort activities")).toHaveValue("name-");
  await search.fill("Pottery lesson");
  await names.first().click();
  await expect(page.getByLabel("Address", { exact: true })).toHaveValue("Near the river");
  await button("Rename Pottery lesson").click();
  const rename = page.getByLabel("Name for Pottery lesson", { exact: true });
  await rename.fill("Pottery lesson II");
  await rename.press("Enter");
  await expect(page.locator(".activity-feedback")).toContainText("Name saved");
  await button("Undo").click();
  await expect(names).toHaveText(["Pottery lesson"]);
  await button("Close panel").click();
  await button("Card view").click();
  await button("New activity").click();
  await page.locator(".quick-activity input").fill("Garden");
  await button("Add").click();
  await expect(names).toHaveText(["Garden", "Pottery lesson"]);
  await button("Itinerary").click();
  await button("Activities").click();
  await expect(names).toHaveText(["Pottery lesson"]);
});

test("autosave retains failed research across row changes and retries the latest input", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "Activities", exact: true }).click();
  const row = page.locator(".activity-title").filter({ hasText: "Kiyomizu" });
  await row.click();
  const notes = page.getByLabel("Notes · shared across visits");
  await failNextSave(page, "Could not write to device");
  await notes.fill("Meet at the entrance");
  await expect(page.locator(".save-state")).toHaveText("Editing");
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Could not write");
  await expect(page.locator(".save-state")).toHaveText("Not saved");
  await page.locator(".activity-title").first().click();
  await page.getByRole("button", { name: "Review edits" }).click();
  await expect(notes).toHaveValue("Meet at the entrance");
  await page.getByRole("button", { name: "Retry" }).click();
  await expect(page.locator(".activity-feedback")).toContainText("Notes saved");
  await page.reload();
  await page.getByRole("button", { name: "Activities", exact: true }).click();
  await row.click();
  await expect(notes).toHaveValue("Meet at the entrance");
});

test("two visits keep separate dates, notes, bookings and times across a default change, draft switch and reload", async ({
  page,
}) => {
  await open(page);
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const first = page.locator(".activity-row").filter({ hasText: "Pottery studio visit" });
  const panel = page.locator(".activity-panel:visible");
  const day = page.getByLabel("Day", { exact: true });
  await button("Activities").click();
  await button("Add another visit to Pottery studio visit").click();
  await day.fill("2027-04-09");
  await page.getByLabel("Start time", { exact: true }).fill("17:00");
  await page.getByLabel("Visit notes").fill("Second visit");
  await page.locator(".activity-title").first().click();
  await button("Resume").click();
  await expect(page.getByLabel("Visit notes")).toHaveValue("Second visit");
  await button("Add visit").click();
  await expect(page.getByRole("button", { name: /Pottery studio visit.*5:00–6:00 PM/ })).toBeVisible();
  await button("Activities").click();
  await expect(first).toContainText("2 visits");
  await expect(first).toContainText("1 booked");
  await first.locator(".placement").click();
  await panel.getByText("More", { exact: true }).click();
  await panel.getByLabel("Usual duration (min)").fill("90");
  await panel.getByLabel("Notes · shared across visits").fill("Research");
  await expect(panel.locator(".activity-feedback")).toContainText("saved");
  const visits = page.locator(".visit-line");
  await expect(visits).toHaveText([/Apr 7.*2:00 PM–3:30 PM.*Booked/, /Apr 9.*5:00 PM–6:00 PM/]);
  await visits.first().getByText("Edit").click();
  await day.fill("2027-04-08");
  await page.getByLabel("Visit notes").fill("First visit");
  await button("Save changes").click();
  const review = page.locator(".booking-decision");
  await expect(review).toContainText(/Reserved for Apr 7.*New plan.*Apr 8/);
  await review.getByText("Cancel").click();
  await expect(day).toHaveValue("2027-04-08");
  await button("Cancel").click();
  await first.locator(".placement").click();
  await expect(visits.first()).toContainText("Apr 7");
  await visits.first().getByText("Edit").click();
  await day.fill("2027-04-08");
  await page.getByLabel("Visit notes").fill("First visit");
  await button("Save changes").click();
  await button("Confirm move").click();
  await expect(panel).toHaveCount(0);
  await page.reload();
  await button("Activities").click();
  await first.locator(".placement").click();
  await expect(panel.getByLabel("Notes · shared across visits")).toHaveValue("Research");
  await expect(visits).toHaveText([/Apr 8.*2:00 PM–3:30 PM.*Booked/, /Apr 9.*5:00 PM–6:00 PM/]);
  for (const [i, text] of ["First visit", "Second visit"].entries()) {
    await visits.nth(i).getByText("Edit").click();
    await expect(page.getByLabel("Visit notes")).toHaveValue(text);
    if (!i) await expect(panel).toContainText("Starts · Apr 7");
    await button("Activity details").click();
  }
  await button("Add to itinerary").click();
  await page.getByLabel("Start time").fill("09:00");
  await expect(page.getByLabel("End time")).toHaveValue("10:30");
});

test("filters by interest and status, groups, resizes and hides fields", async ({ page }) => {
  await open(page);
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  await button("Activities").click();
  await button("Interested in Kyoto Railway Museum").click();
  await button("Filters").click();
  const filters = page.getByRole("group", { name: "Filters", exact: true });
  for (const [facet, name] of [
    ["Interested travelers", "My interest"],
    ["Planning status", "Unplanned"],
    ["Interest count", "1 interested"],
  ]) {
    await filters.locator("summary").filter({ hasText: facet }).click();
    await filters.getByRole("checkbox", { name, exact: true }).check();
  }
  await expect(page.locator(".activity-title")).toHaveText(["Kyoto Railway Museum"]);
  await button("Filters · 3").click();
  await page.getByLabel("Group by").selectOption("status");
  await expect(page.getByRole("heading", { name: "Unplanned" })).toBeVisible();
  const name = page.locator(".activity-col-name");
  const width = (await name.boundingBox())!.width;
  await button("Resize Activity").press("ArrowRight");
  expect((await name.boundingBox())!.width).toBeGreaterThan(width);
  await button("Columns").click();
  const duration = page.locator(".activity-col-duration");
  await expect(duration).toHaveCount(0);
  await page.getByRole("checkbox", { name: "Usual duration", exact: true }).check();
  await expect(duration).toHaveText("—");
  await button("Reset columns").click();
  await expect(duration).toHaveCount(0);
});

test("schedules directly from the sidebar, recovers a failed visit and undoes just that placement", async ({
  page,
}) => {
  await open(page);
  const museum = page.locator("#planning-sidebar .idea-card").filter({ hasText: "Kyoto Railway Museum" });
  await page.getByRole("button", { name: "Schedule Kyoto Railway Museum" }).press("Enter");
  const panel = page.locator(".visit-panel:visible");
  await expect(panel.getByLabel("Start time")).toHaveValue("");
  await panel.getByLabel("Visit notes").fill("Bring sketchbook");
  await failNextSave(page, "Device full");
  const save = panel.getByRole("button", { name: "Add visit" });
  await save.press("Enter");
  await expect(panel.getByRole("alert")).toHaveText("Device full");
  await expect(page.locator(".save-state")).toHaveText("Not saved");
  await expect(save).toBeFocused();
  await expect(panel.getByLabel("Visit notes")).toHaveValue("Bring sketchbook");
  await page.keyboard.press("Enter");
  const placed = page
    .getByRole("region", { name: /daily agenda/ })
    .getByRole("button", { name: "Kyoto Railway Museum", exact: true });
  await expect(placed).toBeVisible();
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(placed).toHaveCount(0);
  await expect(museum).toBeVisible();
});

test("edits a General routine without moving existing visits or adding it to researched activities", async ({
  page,
}) => {
  await open(page);
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  await page
    .locator("#planning-sidebar summary")
    .filter({ hasText: /^Reusable/ })
    .click();
  await button("Manage").click();
  const panel = page.locator(".activity-panel");
  await panel.getByLabel("Name", { exact: true }).first().fill("Rest");
  await panel.getByLabel("Usual duration (min)").first().fill("40");
  await expect(panel.getByText(/Usual duration saved/)).toBeVisible();
  await button("Close panel").click();
  await page.reload();
  await page
    .locator("#planning-sidebar summary")
    .filter({ hasText: /^Reusable/ })
    .click();
  await page.getByRole("button", { name: /Rest.*40 min/ }).click();
  await expect(page.getByLabel("End time")).toHaveValue("09:40");
  await button("Cancel").click();
  await button("Activities").click();
  await expect(page.locator(".activity-title").filter({ hasText: "Rest" })).toHaveCount(0);
});

test("keeps keyboard focus and booking impact visible above the laptop footer", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await open(page);
  await page.getByRole("button", { name: "Activities", exact: true }).click();
  await page.locator(".activity-title").filter({ hasText: "Pottery studio" }).press("Enter");
  const panel = page.locator(".activity-panel:visible");
  await expect(panel.getByLabel("Name", { exact: true })).toBeFocused();
  await panel.getByLabel("Notes · shared across visits").focus();
  for (const key of ["Tab", "Tab", "Tab", "Tab", "Shift+Tab"]) {
    await page.keyboard.press(key);
    await expect
      .poll(() =>
        page.evaluate(() => {
          const node = document.activeElement!;
          const rect = node.getBoundingClientRect();
          return node.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.bottom - 3));
        }),
      )
      .toBe(true);
  }
  await expect(panel.getByRole("button", { name: /Edit visit · Apr 7/ })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(panel.getByLabel("Day", { exact: true })).toBeFocused();
  await panel.getByLabel("Day", { exact: true }).fill("2027-04-08");
  await expect(panel.locator(".plan-summary")).toBeInViewport({ ratio: 1 });
  const save = panel.getByRole("button", { name: "Save changes" });
  await save.press("Enter");
  const review = panel.locator(".booking-comparison");
  await expect(review).toBeInViewport({ ratio: 1 });
  await expect(review).toContainText(/Reserved for Apr 7.*New plan Apr 8/);
  await panel.locator(".booking-decision").getByText("Cancel").press("Enter");
  await expect(save).toBeFocused();
  await panel.getByRole("button", { name: "Cancel" }).click();
  const row = page.locator(".activity-title").filter({ hasText: "Pottery studio" });
  await row.press("F2");
  await page.keyboard.press("Enter");
  await expect(row).toBeFocused();
  await page.getByRole("button", { name: "New activity" }).click();
  const name = page.locator(".quick-activity input");
  await name.fill("Temple garden");
  await name.press("Enter");
  await expect(page.locator(".activity-title").filter({ hasText: "Temple garden" })).toBeFocused();
  const field = panel.getByLabel("Name", { exact: true });
  await field.clear();
  await expect(field).not.toHaveAttribute("placeholder", "Optional");
  await expect(panel.getByRole("alert")).toContainText("Enter an activity name");
});

test("cancels a quick name and requires confirmation to delete a saved activity", async ({ page }) => {
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const name = page.locator(".quick-activity input");
  const row = page.locator(".activity-row").filter({ hasText: "Garden tour" });
  await open(page);
  await button("Activities").click();
  await button("New activity").click();
  await expect(name).toHaveAttribute("required", "");
  await name.fill("Garden tour");
  await button("Cancel").click();
  await expect(row).toHaveCount(0);
  await button("New activity").click();
  await name.fill("Garden tour");
  await name.press("Enter");
  await button("Delete from library").click();
  await page.getByRole("dialog").getByText("Cancel").click();
  await expect(row).toBeVisible();
  await button("Delete from library").click();
  await button("Delete").click();
  await expect(row).toHaveCount(0);
  await page.reload();
  await button("Activities").click();
  await expect(button("New activity")).toBeEnabled();
  await expect(row).toHaveCount(0);
});

test("keeps the selection visible beside the details panel", async ({ page }) => {
  await page.setViewportSize({ width: 1152, height: 720 });
  await open(page);
  await page.getByRole("button", { name: "Activities", exact: true }).click();
  const row = page.locator(".activity-title").filter({ hasText: "Pottery studio" });
  await row.click();
  await expect(page.getByRole("button", { name: "Add to itinerary" })).toBeInViewport();
  await expect(row).toBeInViewport({ ratio: 1 });
});

test("puts the cursor in the visit field that an error is about", async ({ page }) => {
  await open(page);
  const panel = page.locator(".visit-panel:visible");
  const fails = async (save: string, field: string, error: RegExp) => {
    await panel.getByRole("button", { name: save, exact: true }).click();
    await expect(panel.getByRole("alert")).toContainText(error);
    const target = panel.locator('[data-field="' + field + '"]');
    await expect(target).toBeFocused();
    await expect(target).toHaveAccessibleDescription(error);
  };
  await page.getByRole("button", { name: /^Morning coffee,/ }).press("Enter");
  const day = panel.getByLabel("Day", { exact: true });
  const planned = await day.inputValue();
  await day.fill("2030-01-01");
  await fails("Save changes", "date", /Choose a day within this trip/);
  await day.fill(planned);
  await panel.getByLabel("End time").fill("");
  await fails("Save changes", "endTime", /Enter both a start and an end time/);
  await expect(day).toHaveAccessibleDescription("");
  await panel.getByLabel("Use dates and times from booking").check();
  await panel.getByLabel("Booking start time zone").fill("Nowhere");
  await fails("Save changes", "ticketStartZone", /valid time zone/);
});
