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
      test("keeps the day and draft, schedules a saved idea once and moves its visit", async ({
        page,
      }) => {
        await page.goto("/");
        const tab = (name: string) =>
          page
            .getByRole("navigation", { name: "Trip sections" })
            .getByRole("button", { name, exact: true })
            .click();
        const dialog = page.getByRole("dialog");
        const jump = page.getByLabel("Jump to day");
        if (phone) {
          await page.getByRole("button", { name: "Next day" }).click();
          await expect(jump).toHaveValue("2027-04-06");
        }
        await jump.selectOption("2027-04-08");
        await tab("Activities");
        const draft = page.getByLabel("New activity name");
        await page.getByLabel("Search activities").fill("studio");
        await draft.fill("Textile studio");
        await tab("Transport");
        await page
          .getByRole("button", { name: "Add leg", exact: true })
          .click();
        await expect(dialog.getByLabel("Day", { exact: true })).toHaveValue(
          "2027-04-08",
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
        await expect(dialog.getByLabel("Check-in")).toHaveValue("2027-04-08");
        await dialog
          .getByRole("button", { name: "Cancel", exact: true })
          .click();
        await tab("Activities");
        await expect(draft).toHaveValue("Textile studio");
        await expect(page.getByLabel("Search activities")).toHaveValue(
          "studio",
        );
        await draft.press("Enter");
        const row = page
          .locator(".library-entry")
          .filter({ has: page.getByText("Textile studio", { exact: true }) });
        await expect(row).toHaveCount(1);
        await row.getByRole("button", { name: "Schedule activity" }).click();
        await expect(dialog).toHaveAccessibleName(/Add to Thursday/);
        await expect(dialog.getByLabel("Set a time")).not.toBeChecked();
        await dialog.getByLabel("Set a time").check();
        await dialog.getByLabel("Start time").fill("16:30");
        await expect(dialog.getByLabel("End time")).toHaveValue("17:30");
        await dialog.getByRole("button", { name: "Add to Thursday" }).click();
        await expect(
          page
            .locator('[data-ag-day="2027-04-08"]')
            .getByRole("button", { name: /^Textile studio,/ }),
        ).toBeInViewport();
        await tab("Activities");
        await expect(row).toContainText(/Apr 8.*4:30 PM/);
        await row.getByRole("button", { name: "Move visit" }).click();
        await dialog.getByLabel("Day", { exact: true }).fill("2027-04-09");
        await dialog
          .getByRole("button", { name: "Save changes" })
          .press("Enter");
        await expect(jump).toHaveValue("2027-04-09");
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
        await tab("Activities");
        await expect(row).toHaveCount(1);
        await expect(
          row.getByRole("button", { name: "Move visit" }),
        ).toHaveCount(2);
        await row
          .getByRole("button", { name: "View on itinerary" })
          .last()
          .click();
        await expect(jump).toHaveValue("2027-04-09");
      });
    },
  );
}

test("a grid click uses the slot and the saved activity's duration; cancel leaves no visit", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Activities", exact: true }).click();
  const input = page.getByLabel("New activity name");
  await input.fill("Garden drawing");
  await input.press("Enter");
  await page
    .locator(".idea-card")
    .filter({ hasText: "Garden drawing" })
    .click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Suggested duration (minutes)").fill("45");
  await dialog.getByRole("button", { name: "Save changes" }).click();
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
  await page.getByRole("button", { name: "Activities", exact: true }).click();
  const row = page
    .locator(".library-entry")
    .filter({ has: page.getByText("Kyoto Railway Museum", { exact: true }) });
  await row.getByRole("button", { name: "Schedule activity" }).click();
  const dialog = page.getByRole("dialog");
  await dialog
    .getByLabel("Find a saved activity or enter a new name")
    .fill("Garden visit");
  await dialog.getByRole("button", { name: "Add to Monday" }).click();
  await page.getByRole("button", { name: "Activities", exact: true }).click();
  await expect(row).toHaveCount(1);
  await expect(
    page
      .locator(".library-entry")
      .filter({ hasText: "Garden visit" })
      .getByRole("button", { name: "Move visit" }),
  ).toHaveCount(1);
});
