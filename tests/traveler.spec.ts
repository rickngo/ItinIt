import { expect, test, type Locator, type Page } from "@playwright/test";

const firstDay = "2027-05-05";
const secondDay = "2027-05-06";
const thirdDay = "2027-05-07";
const fourthDay = "2027-05-08";

function dialog(page: Page) {
  return page.getByRole("dialog");
}

function calendarDay(page: Page, date: string) {
  return page.locator(`[data-ag-day="${date}"]`);
}

async function openTrips(page: Page) {
  await page
    .getByRole("banner")
    .getByRole("button", { name: "My trips" })
    .click();
}

async function createTrip(page: Page, name: string) {
  await openTrips(page);
  await dialog(page).getByRole("button", { name: "Create trip" }).click();
  await dialog(page).getByLabel("Trip name").fill(name);
  await dialog(page)
    .getByLabel("Destination", { exact: true })
    .fill("Lisbon, Portugal");
  await dialog(page).getByLabel("Start date").fill(firstDay);
  await dialog(page).getByLabel("End date").fill(fourthDay);
  await dialog(page).getByLabel("Destination time zone").fill("Europe/Lisbon");
  await dialog(page).getByRole("button", { name: "Create trip" }).click();
  await expect(page.getByRole("heading", { name })).toBeVisible();
}

async function dragToTime(
  page: Page,
  source: Locator,
  date: string,
  hourLabel: string,
  halfHour = false,
) {
  const target = calendarDay(page, date);
  const tick = page
    .getByText(hourLabel, { exact: true })
    .and(page.locator(".ag-tick"));
  await expect(source).toBeVisible();
  await tick.scrollIntoViewIfNeeded();
  await source.hover();
  const sourceBox = (await source.boundingBox())!;
  const targetBox = (await target.boundingBox())!;
  const tickBox = (await tick.boundingBox())!;
  const x = targetBox.x + targetBox.width / 2;
  const y = tickBox.y + (halfHour ? tickBox.height / 2 : 0) + 4;
  await page.mouse.down();
  await page.mouse.move(
    sourceBox.x + sourceBox.width / 2 + 8,
    sourceBox.y + sourceBox.height / 2,
    { steps: 4 },
  );
  await page.mouse.move(x, y, { steps: 12 });
  await page.mouse.move(x + 1, y);
  await page.mouse.up();
}

test("saves an idea, schedules repeat visits, and moves one by drag and keyboard", async ({
  page,
}) => {
  await page.goto("/");
  await createTrip(page, "Lisbon museums");
  await expect(page.getByText("Europe/Lisbon local time")).toBeVisible();

  await page
    .getByRole("button", { name: "Add activity to library", exact: true })
    .click();
  await dialog(page).getByLabel("Name", { exact: true }).fill("Tile museum");
  await dialog(page).getByLabel("Location").fill("Rua da Madre de Deus");
  await dialog(page).getByRole("button", { name: "Save activity" }).click();

  const idea = page
    .locator("aside")
    .getByRole("button", { name: /Tile museum/ });
  await dragToTime(page, idea, firstDay, "1 PM", true);
  const firstVisit = calendarDay(page, firstDay).getByRole("button", {
    name: /Tile museum.*1:30–2:30 PM/,
  });
  await expect(firstVisit).toBeVisible();
  await expect(idea).toContainText(/planned/i);

  await dragToTime(page, idea, secondDay, "10 AM");
  const morningVisit = calendarDay(page, secondDay).getByRole("button", {
    name: /Tile museum.*10:00–11:00 AM/,
  });
  await expect(morningVisit).toBeVisible();

  await dragToTime(page, firstVisit, secondDay, "2 PM");
  await expect(firstVisit).toHaveCount(0);
  const afternoonVisit = calendarDay(page, secondDay).getByRole("button", {
    name: /Tile museum.*2:00–3:00 PM/,
  });
  await expect(afternoonVisit).toBeVisible();

  const move = afternoonVisit
    .locator("..")
    .getByRole("button", { name: "Move Tile museum", exact: true });
  await move.focus();
  await move.press("Enter");
  await expect(dialog(page)).toBeVisible();
  await dialog(page).getByLabel("Day", { exact: true }).fill(thirdDay);
  await dialog(page)
    .getByRole("button", { name: "Save changes" })
    .press("Enter");
  await expect(
    calendarDay(page, thirdDay).getByRole("button", {
      name: /Tile museum.*2:00–3:00 PM.*Rua da Madre de Deus/,
    }),
  ).toBeVisible();
  await expect(morningVisit).toBeVisible();

  await createTrip(page, "Another Lisbon trip");
  await expect(page.getByText("Tile museum", { exact: true })).toHaveCount(0);
  await openTrips(page);
  await dialog(page)
    .getByRole("button", { name: /Lisbon museums/ })
    .click();
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Lisbon museums" }),
  ).toBeVisible();
  await expect(
    calendarDay(page, thirdDay).getByRole("button", {
      name: /Tile museum.*2:00–3:00 PM/,
    }),
  ).toBeVisible();
});

test("keeps alternatives undecided until a primary is chosen", async ({
  page,
}) => {
  await page.goto("/");
  await createTrip(page, "Lisbon lunch");
  await page.getByRole("button", { name: "Add activity", exact: true }).click();
  const editor = dialog(page);
  await editor.getByLabel("Name", { exact: true }).fill("Group lunch");
  await editor
    .getByRole("combobox", { name: "Type", exact: true })
    .selectOption({ label: "Alternatives" });
  await editor.getByLabel("Start time").fill("12:00");
  await editor.getByLabel("End time").fill("13:00");
  for (const option of ["Market hall", "Garden cafe"]) {
    await editor.getByRole("button", { name: "Add a new option" }).click();
    await editor
      .getByLabel(/^Option [1-9]/)
      .last()
      .fill(option);
  }
  const primaryChoice = editor.getByRole("combobox", {
    name: "Primary choice",
    exact: true,
  });
  await expect(primaryChoice.locator("option:checked")).toHaveText("Undecided");
  await editor.getByRole("button", { name: "Add item" }).click();
  const slot = calendarDay(page, firstDay);
  const lunch = slot.getByRole("button", {
    name: /Group lunch.*12:00–1:00 PM/,
  });
  await expect(lunch).toBeVisible();
  await lunch.click();
  await primaryChoice.selectOption({ label: "Garden cafe" });
  await editor.getByRole("button", { name: "Save changes" }).click();
  await page.reload();
  const chosen = slot.getByRole("button", {
    name: /Garden cafe.*12:00–1:00 PM/,
  });
  await expect(chosen).toBeVisible();
  await chosen.click();
  await expect(
    primaryChoice.getByRole("option", { name: "Market hall" }),
  ).toHaveCount(1);
  await expect(primaryChoice.locator("option:checked")).toHaveText(
    "Garden cafe",
  );
});

test("keeps an after-midnight visit in the previous evening's agenda", async ({
  page,
}) => {
  await page.goto("/");
  await createTrip(page, "Lisbon after dark");
  await page.getByRole("button", { name: "Add activity", exact: true }).click();
  const editor = dialog(page);
  await editor.getByLabel("Name", { exact: true }).fill("Late tram");
  await editor.getByRole("button", { name: "Timed", exact: true }).click();
  await editor.getByLabel("Start time").fill("00:30");
  await editor.getByLabel("End time").fill("01:15");
  await editor.getByLabel("Starts after midnight").check();
  await editor.getByRole("button", { name: "Add item" }).click();
  await expect(
    calendarDay(page, firstDay).getByRole("button", {
      name: /Late tram.*12:30 AM.*1:15 AM/,
    }),
  ).toBeVisible();
  await expect(
    calendarDay(page, secondDay).getByRole("button", { name: /Late tram/ }),
  ).toHaveCount(0);
});

test("preserves a newer edit and keeps the competing draft available", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await createTrip(page, "Lisbon edits");
  await page
    .getByRole("button", { name: "Add activity to library", exact: true })
    .click();
  await dialog(page).getByLabel("Name", { exact: true }).fill("Viewpoint");
  await dialog(page).getByRole("button", { name: "Save activity" }).click();

  const other = await context.newPage();
  await other.goto("/");
  for (const tab of [page, other]) {
    await tab
      .locator("aside")
      .getByRole("button", { name: /Viewpoint/ })
      .click();
  }
  await dialog(page)
    .getByLabel("Name", { exact: true })
    .fill("Sunset viewpoint");
  await dialog(page).getByRole("button", { name: "Save changes" }).click();
  await expect(
    page.locator("aside").getByRole("button", { name: /Sunset viewpoint/ }),
  ).toBeVisible();

  await dialog(other)
    .getByLabel("Name", { exact: true })
    .fill("Morning viewpoint");
  await dialog(other).getByRole("button", { name: "Save changes" }).click();
  await expect(dialog(other).getByRole("alert")).toContainText(
    /changed in another/i,
  );
  await expect(dialog(other).getByLabel("Name", { exact: true })).toHaveValue(
    "Morning viewpoint",
  );
  await other.reload();
  await expect(
    other.locator("aside").getByRole("button", { name: /Sunset viewpoint/ }),
  ).toBeVisible();
});

test("moves a region outing with booked and untimed stops and remembers the warning preference", async ({
  page,
}) => {
  await page.goto("/");
  await createTrip(page, "Explore Alfama");
  const editor = dialog(page);
  const add = page.getByRole("button", { name: "Add activity", exact: true });
  await add.click();
  await editor.getByLabel("Name", { exact: true }).fill("Alfama outing");
  await editor
    .getByRole("combobox", { name: "Type", exact: true })
    .selectOption({ label: "Region block" });
  await editor.getByLabel("Region", { exact: true }).fill("Alfama");
  await editor.getByLabel("Start time").fill("13:00");
  await editor.getByLabel("End time").fill("16:00");
  await editor.getByRole("button", { name: "Add item" }).click();

  await add.click();
  await editor.getByLabel("Name", { exact: true }).fill("Tile workshop");
  await editor.getByRole("button", { name: "Timed", exact: true }).click();
  await editor
    .getByRole("combobox", { name: "Region outing", exact: true })
    .selectOption({ label: "Alfama outing" });
  await editor.getByLabel("Start time").fill("14:00");
  await editor.getByLabel("End time").fill("14:45");
  await editor.getByText(/notes.*booking/i).click();
  await editor.getByLabel("Booked", { exact: true }).check();
  await editor.getByRole("button", { name: "Add item" }).click();

  await add.click();
  await editor.getByLabel("Name", { exact: true }).fill("Browse bookshops");
  await editor.getByRole("button", { name: "Anytime", exact: true }).click();
  await editor
    .getByRole("combobox", { name: "Region outing", exact: true })
    .selectOption({ label: "Alfama outing" });
  await editor.getByRole("button", { name: "Add item" }).click();

  const firstDayOuting = calendarDay(page, firstDay).getByRole("button", {
    name: /Alfama outing.*1:00–4:00 PM/,
  });
  const firstDayWorkshop = calendarDay(page, firstDay).getByRole("button", {
    name: /Tile workshop.*2:00–2:45 PM/,
  });
  await expect(firstDayWorkshop).toBeVisible();
  await dragToTime(page, firstDayOuting, secondDay, "2 PM");
  await expect(editor).toContainText(/1 (timed )?visit/i);
  await expect(editor).toContainText(/book/i);
  await editor.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(firstDayWorkshop).toBeVisible();

  await dragToTime(page, firstDayOuting, secondDay, "2 PM");
  await editor.getByLabel(/Don.t warn me again/i).check();
  await editor.getByRole("button", { name: "Move block", exact: true }).click();
  const secondDayOuting = calendarDay(page, secondDay).getByRole("button", {
    name: /Alfama outing.*2:00–5:00 PM/,
  });
  const secondDayWorkshop = calendarDay(page, secondDay).getByRole("button", {
    name: /Tile workshop.*3:00–3:45 PM/,
  });
  await expect(secondDayWorkshop).toBeVisible();

  await page
    .getByRole("button", {
      name: `Add an activity on ${firstDay}`,
      exact: true,
    })
    .click();
  await editor.getByLabel("Name", { exact: true }).fill("Gallery tour");
  await editor.getByRole("button", { name: "Timed", exact: true }).click();
  await editor.getByLabel("Start time").fill("14:15");
  await editor.getByLabel("End time").fill("15:00");
  await editor.getByRole("button", { name: "Add item" }).click();

  await page.reload();
  await dragToTime(page, secondDayOuting, firstDay, "1 PM");
  await expect(firstDayWorkshop).toBeVisible();
  await expect(firstDayWorkshop).toHaveAccessibleName(/Time conflict/i);
  await expect(secondDayWorkshop).toHaveCount(0);
  await expect(editor).toHaveCount(0);
  await calendarDay(page, firstDay)
    .getByRole("button", { name: /suggestions/i })
    .click();
  await expect(
    calendarDay(page, firstDay).getByText("Browse bookshops"),
  ).toBeVisible();
});

test.describe("phone", () => {
  test.use({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });

  test("starts with the agenda and edits both nights of a stay in one action", async ({
    page,
  }) => {
    await page.goto("/");
    await createTrip(page, "Lisbon weekend");
    await expect(
      page.getByRole("heading", { name: "Trip agenda" }),
    ).toBeVisible();
    const firstHeader = page.locator(`[data-ag-header="${firstDay}"]`);
    const secondHeader = page.locator(`[data-ag-header="${secondDay}"]`);
    await expect(firstHeader).toBeInViewport({ ratio: 0.9 });
    await page.getByRole("button", { name: "Next day" }).tap();
    await expect(secondHeader).toBeInViewport({ ratio: 0.9 });

    await page.getByRole("button", { name: "Add activity", exact: true }).tap();
    await dialog(page)
      .getByLabel("Name", { exact: true })
      .fill("Alfama Guesthouse");
    await dialog(page)
      .getByRole("combobox", { name: "Category", exact: true })
      .selectOption({ label: "Stay" });
    await dialog(page).getByLabel("Check-in").fill(firstDay);
    await dialog(page).getByLabel("Checkout").fill(thirdDay);
    await dialog(page).getByRole("button", { name: "Add item" }).tap();
    const nights = page.getByRole("button", {
      name: "Alfama Guesthouse",
      exact: true,
    });
    await expect(nights).toHaveCount(2);

    await nights.first().tap();
    await dialog(page).getByLabel("Check-in").fill(secondDay);
    await dialog(page).getByLabel("Checkout").fill(fourthDay);
    await dialog(page).getByRole("button", { name: "Save changes" }).tap();
    await page.reload();
    await expect(nights).toHaveCount(2);
    await nights.first().tap();
    await expect(dialog(page).getByLabel("Check-in")).toHaveValue(secondDay);
    await expect(dialog(page).getByLabel("Checkout")).toHaveValue(fourthDay);
  });
});
