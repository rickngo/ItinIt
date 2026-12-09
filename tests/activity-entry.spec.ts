import { expect, test } from "@playwright/test";

for (const phone of [false, true]) {
  test.describe(
    phone ? "phone activity entry" : "desktop activity entry",
    () => {
      test.use({
        viewport: phone
          ? { width: 390, height: 844 }
          : { width: 1440, height: 900 },
        hasTouch: phone,
        isMobile: phone,
        reducedMotion: "reduce",
      });
      test("saves list entries by name and makes optional details and cancel clear", async ({ page }) => {
        await page.goto("/");
        for (const [tab, noun, detailName, title, saveLabel] of [
          ["Activities", "activity", "Museum tour", "Save an activity", "Save activity"],
          ["Accommodation", "hotel", "City inn", "Save a hotel", "Save hotel"],
          ["Transport", "transport mode", "City shuttle", "Save a transport mode", "Save transport mode"],
        ]) {
          await page.getByRole("navigation", { name: "Trip sections" })
            .getByRole("button", { name: tab, exact: true }).click();
          const library = page.locator(".ideas.full");
          const header = library.locator(".shelf-heading");
          const add = header.getByRole("button", { name: `New ${noun}` });
          await expect(add).toHaveText("New");
          await expect(add).toHaveClass(/\bprimary\b/);
          await expect(header.getByRole("group", { name: "Library layout" })).toBeVisible();
          await expect(library.getByLabel("Filter by planning status")).toHaveCount(0);
          await expect(library.locator(".column-status, .library-quick-add")).toHaveCount(0);
          const filters = library.locator(".library-filters");
          const controls = await filters.locator("select, input").evaluateAll(
            (elements) => elements.map((element) => (element.closest(".search-input") ?? element).getBoundingClientRect().top),
          );
          expect(controls).toHaveLength(noun === "transport mode" ? 1 : 3);
          expect(Math.max(...controls) - Math.min(...controls)).toBeLessThan(1);
          await add.click();
          const dialog = page.getByRole("dialog", { name: title });
          const name = dialog.getByRole("textbox", { name: "Name", exact: true });
          await expect(name).toHaveAttribute("required", "");
          await dialog.getByText("Optional details", { exact: true }).click();
          if (noun === "transport mode") {
            await expect(dialog.getByLabel("Region", { exact: true })).toHaveCount(0);
            await expect(dialog.getByLabel("Location", { exact: true })).toHaveCount(0);
          } else {
            await expect(dialog.getByLabel("Region", { exact: true })).toBeVisible();
          }
          await name.fill(detailName);
          await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
          await expect(library.getByText(detailName, { exact: true })).toHaveCount(0);
          await add.click();
          await name.fill(detailName);
          await dialog.getByRole("button", { name: saveLabel, exact: true }).click();
          await expect(library.getByText(detailName, { exact: true })).toBeVisible();
          await library.locator(".idea-card").filter({ hasText: detailName }).click();
          const edit = page.getByRole("dialog", { name: "Edit item" });
          const nameMark = edit.locator("label").filter({
            has: page.getByRole("textbox", { name: "Name", exact: true }),
          }).locator(".required-mark");
          expect(await nameMark.evaluate((mark) => getComputedStyle(mark, "::after").content)).toBe('"*"');
          await expect(edit.getByLabel("Categories", { exact: true })).toHaveCount(0);
          await expect(edit.locator("footer").getByRole("button", { name: "Add to itinerary" })).toBeVisible();
          const trash = edit.locator("header").getByRole("button", { name: "Delete from library" });
          await expect(trash).toHaveText("");
          await trash.click();
          const confirm = page.getByRole("dialog", { name: "Delete from library" });
          await confirm.getByRole("button", { name: "Cancel" }).click();
          await expect(edit).toBeVisible();
          await trash.click();
          await confirm.getByRole("button", { name: "Confirm delete" }).click();
          await expect(edit).toHaveCount(0);
          await expect(library.getByText(detailName, { exact: true })).toHaveCount(0);
        }
        await page.getByRole("button", { name: "Itinerary", exact: true }).click();
        const agenda = page.getByRole("region", { name: /daily agenda/ });
        await expect(agenda.getByRole("button", { name: /Museum tour|City inn|City shuttle/ })).toHaveCount(0);
      });

      test("keeps the day and search, schedules a saved idea and moves its visit", async ({
        page,
      }) => {
        await page.goto("/");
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
        await page
          .getByRole("button", { name: "Add leg", exact: true })
          .click();
        await expect(dialog.getByLabel("Departure date")).toHaveValue(
          "2027-04-06",
        );
        await dialog
          .getByLabel("Transport mode")
          .selectOption({ label: "Flight" });
        await expect(
          dialog.getByLabel("Departure airport (IATA code)"),
        ).toBeVisible();
        await dialog
          .getByRole("button", { name: "Cancel", exact: true })
          .click();
        await tab("Accommodation");
        await page
          .getByRole("button", { name: "Add stay", exact: true })
          .click();
        await expect(dialog.getByLabel("Check-in")).toHaveValue("2027-04-06");
        await dialog
          .getByRole("button", { name: "Cancel", exact: true })
          .click();
        await tab("Activities");
        await expect(page.getByLabel("Search activities")).toHaveValue(
          "studio",
        );
        await page.getByRole("button", { name: "New activity" }).click();
        await dialog.getByLabel("Name", { exact: true }).fill("Textile studio");
        await dialog.getByRole("button", { name: "Save activity" }).click();
        const row = page
          .locator(".library-entry")
          .filter({ has: page.getByText("Textile studio", { exact: true }) });
        await expect(row).toHaveCount(1);
        await row.locator(".idea-card").click();
        await dialog.getByRole("button", { name: "Add to itinerary" }).click();
        await expect(dialog.getByLabel("Day", { exact: true })).toHaveValue("2027-04-06");
        await dialog.getByLabel("Start time").fill("16:30");
        await expect(dialog.getByLabel("End time")).toHaveValue("17:30");
        await dialog.getByRole("button", { name: "Add visit", exact: true }).click();
        const firstVisit = page.locator('[data-ag-day="2027-04-06"]')
          .getByRole("button", { name: /^Textile studio,/ });
        await expect(firstVisit).toBeInViewport();
        await firstVisit.click();
        await dialog.getByLabel("Day", { exact: true }).fill("2027-04-09");
        await dialog
          .getByRole("button", { name: "Save changes" })
          .press("Enter");
        await expect(
          page
            .locator('[data-ag-day="2027-04-09"]')
            .getByRole("button", { name: /^Textile studio,/ }),
        ).toBeInViewport();
        await page
          .getByRole("button", { name: "Add an activity on 2027-04-09" })
          .click();
        await dialog
          .getByLabel("Find a saved activity or enter a new name")
          .fill("textile studio");
        await expect(
          dialog.getByText("From your saved activities"),
        ).toBeVisible();
        await dialog.getByRole("button", { name: "Add to Friday" }).click();
        await page.reload();
        await expect(
          page.locator('[data-ag-day="2027-04-09"]')
            .getByRole("button", { name: /^Textile studio,/ }),
        ).toHaveCount(1);
        await expect(
          page.getByRole("region", { name: /daily agenda/ })
            .getByRole("button", { name: "Textile studio", exact: true }),
        ).toHaveCount(1);
        await tab("Activities");
        const library = page.locator(".activity-library.full");
        const planned = library.locator("details").filter({
          has: page.locator("summary", { hasText: /^Planned/ }),
        });
        await expect(planned).not.toHaveAttribute("open");
        await planned.locator("summary").press("Enter");
        await expect(row).toBeVisible();
        await expect(row).toHaveCount(1);
        await expect(planned.getByText("Textile studio", { exact: true })).toBeVisible();
        await expect(row).not.toContainText(/Apr 9|4:30 PM/);
        await expect(
          row.getByRole("button", { name: /Move visit|View on itinerary|Add another visit|Schedule activity/ }),
        ).toHaveCount(0);
      });
    },
  );
}

test("a grid click uses the slot and the saved activity's duration; cancel leaves no visit", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Activities", exact: true }).click();
  await page.getByRole("button", { name: "New activity" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Name", { exact: true }).fill("Garden drawing");
  await dialog.getByText("Optional details", { exact: true }).click();
  await dialog.getByLabel("Suggested duration (minutes)").fill("45");
  await dialog.getByRole("button", { name: "Save activity" }).click();
  await page.getByRole("button", { name: "Itinerary", exact: true }).click();
  const day = page.locator('[data-ag-day="2027-04-07"]');
  const tick = page
    .getByText("4 PM", { exact: true })
    .and(page.locator(".ag-tick"));
  await tick.scrollIntoViewIfNeeded();
  const tickBox = (await tick.boundingBox())!,
    dayBox = (await day.boundingBox())!;
  await page.mouse.click(dayBox.x + 14, tickBox.y + 4);
  await expect(dialog.getByLabel("Set a time")).toBeChecked();
  await expect(dialog.getByLabel("Start time")).toHaveValue("16:00");
  await dialog
    .getByLabel("Find a saved activity or enter a new name")
    .fill("Garden draw");
  await dialog
    .getByRole("button", { name: "Garden drawing", exact: true })
    .click();
  await expect(dialog.getByLabel("End time")).toHaveValue("16:45");
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(
    day.getByRole("button", { name: /^Garden drawing,/ }),
  ).toHaveCount(0);
});

test("typing a new name when scheduling an existing idea leaves the saved idea unchanged", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Add an activity on 2027-04-05", exact: true }).click();
  const dialog = page.getByRole("dialog");
  const name = dialog.getByLabel("Find a saved activity or enter a new name");
  await name.fill("Kyoto Railway Museum");
  await expect(dialog.getByText("From your saved activities")).toBeVisible();
  await name.fill("Garden visit");
  await dialog.getByRole("button", { name: "Add to Monday" }).click();
  await expect(
    page.getByRole("region", { name: /daily agenda/ })
      .getByRole("button", { name: "Garden visit", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Activities", exact: true }).click();
  await expect(page.getByText("Kyoto Railway Museum", { exact: true })).toBeVisible();
});
