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

function savedItem(library: Locator, name: RegExp) {
  return library
    .getByRole("button", { name })
    .and(library.locator(".idea-card"));
}

async function saveLibraryItem(
  page: Page,
  noun: "activity" | "hotel" | "transport mode",
  title: string,
  subcategory?: string,
) {
  if (noun === "transport mode") {
    await page.getByRole("button",{name:"Add transport",exact:true}).click();
    await page.getByLabel("Transport mode").selectOption("new");
    const mode=page.getByRole("dialog",{name:"New transport mode"});
    await mode.getByLabel("Name",{exact:true}).fill(title);
    await mode.getByRole("button",{name:"Save transport mode"}).click();
    await expect(page.getByLabel("Transport mode",{exact:true}).locator("option:checked")).toHaveText(title);
    await page.getByRole("button",{name:"Cancel",exact:true}).click();
    return;
  }
  await page.getByRole("button", { name: `New ${noun}` }).click();
  if (noun === "activity") {
    const name = page.locator(".quick-activity input");
    await name.fill(title);
    await name.press("Enter");
    const panel = page.getByLabel("Activity details", { exact: true });
    await expect(panel.getByLabel("Activity name")).toHaveValue(title);
    if (subcategory) {
      await panel.getByLabel("Category", { exact: true }).selectOption({ label: "Food & drink" });
      await panel.getByLabel("Subcategory", { exact: true }).selectOption({ label: subcategory });
      await expect(panel.getByText(/Subcategory saved/)).toBeVisible();
    }
    await panel.getByRole("button", {name: "Close panel"}).click();
    return;
  }
  const editor = dialog(page);
  await editor.getByLabel("Name", { exact: true }).fill(title);
  await editor.getByRole("button", { name: `Save ${noun}`, exact: true }).click();
  await expect(editor).toHaveCount(0);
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
  const draggedBox = (await source
    .locator("xpath=ancestor-or-self::*[@draggable='true'][1]")
    .boundingBox())!;
  const grabOffset = sourceBox.y + sourceBox.height / 2 - draggedBox.y;
  const targetBox = (await target.boundingBox())!;
  const tickBox = (await tick.boundingBox())!;
  const x = targetBox.x + targetBox.width / 2;
  const y = tickBox.y + (halfHour ? tickBox.height / 2 : 0) + 4 + grabOffset;
  await page.mouse.down();
  await page.mouse.move(
    sourceBox.x + sourceBox.width / 2 + 8,
    sourceBox.y + sourceBox.height / 2,
    { steps: 4 },
  );
  await page.mouse.move(x, y, { steps: 12 });
  await page.mouse.move(x + 1, y);
  await expect(target.locator(".ag-drop-line")).toHaveText(
    hourLabel.replace(" ", halfHour ? ":30 " : ":00 "),
  );
  const badge = target.locator(".ag-drop-line span");
  const line = target.locator(".ag-drop-line");
  const [badgeBox, lineBox] = await Promise.all([
    badge.boundingBox(),
    line.boundingBox(),
  ]);
  expect(badgeBox!.y + badgeBox!.height).toBeLessThanOrEqual(lineBox!.y + 1);
  await expect(badge).toHaveCSS("background-color", /rgba\(.+, 0\.\d+\)/);
  await page.mouse.up();
}

test("saves an idea, schedules repeat visits, and moves one by drag and keyboard", async ({
  page,
}) => {
  await page.goto("/");
  await createTrip(page, "Lisbon museums");
  await expect(page.getByText("Europe/Lisbon local time")).toBeVisible();

  await page
    .getByRole("button", { name: "New activity", exact: true })
    .click();
  await page.getByLabel("Activity name").fill("Tile museum");
  await page.getByLabel("Activity name").press("Enter");
  const panel = page.getByLabel("Activity details", { exact: true });
  await panel.getByLabel("Address").fill("Rua da Madre de Deus");
  await panel.getByLabel("Duration (min)").fill("75");
  await expect(panel.getByText(/saved/)).toBeVisible();
  await panel.getByRole("button", {name: "Close panel"}).click();

  const idea = savedItem(page.locator("aside"), /Tile museum/);
  await dragToTime(page, idea, firstDay, "1 PM", true);
  const firstVisit = calendarDay(page, firstDay).getByRole("button", {
    name: /Tile museum.*1:30–2:45 PM/,
  });
  await expect(firstVisit).toBeVisible();
  await expect(idea).toHaveCount(0);
  await page.locator("aside summary").filter({ hasText: /^Scheduled/ }).click();
  await expect(idea).toBeVisible();

  await dragToTime(page, idea, secondDay, "10 AM");
  const morningVisit = calendarDay(page, secondDay).getByRole("button", {
    name: /Tile museum.*10:00–11:15 AM/,
  });
  await expect(morningVisit).toBeVisible();

  await dragToTime(page, firstVisit, secondDay, "2 PM");
  await expect(firstVisit).toHaveCount(0);
  const afternoonVisit = calendarDay(page, secondDay).getByRole("button", {
    name: /Tile museum.*2:00–3:15 PM/,
  });
  await expect(afternoonVisit).toBeVisible();

  await afternoonVisit.focus();
  await afternoonVisit.press("Enter");
  await expect(dialog(page)).toBeVisible();
  await dialog(page).getByLabel("Day", { exact: true }).fill(thirdDay);
  await dialog(page)
    .getByRole("button", { name: "Save changes" })
    .press("Enter");
  await expect(
    calendarDay(page, thirdDay).getByRole("button", {
      name: /Tile museum.*2:00–3:15 PM.*Rua da Madre de Deus/,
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
      name: /Tile museum.*2:00–3:15 PM/,
    }),
  ).toBeVisible();
});

test("adds reusable activities on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await createTrip(page, "Reusable stops");
  await page.getByRole("button", { name: "Activities", exact: true }).click();
  const library = page.locator("section.ideas.full");
  const reusable = library.locator("summary").filter({ hasText: "Reusable" });
  const breakActivity = savedItem(library, /\bBreak\b/);
  await expect(breakActivity).toHaveCount(0);
  await reusable.click();
  for (const name of [/\bBreak\b/, /Freshen Up/, /Check In/, /Check Out/]) {
    await expect(savedItem(library, name)).toBeVisible();
  }
  for (const day of [firstDay, secondDay]) {
    if (day === secondDay) {
      await page
        .getByRole("button", { name: "Activities", exact: true })
        .click();
      await reusable.click();
    }
    await breakActivity.click();
    await dialog(page).getByLabel("Day", { exact: true }).fill(day);
    await dialog(page).getByLabel("Start time").fill("11:00");
    await expect(dialog(page).getByLabel("End time")).toHaveValue("11:30");
    await dialog(page).getByRole("button", { name: "Add visit", exact: true }).click();
    await expect(dialog(page)).toHaveCount(0);
  }
  await page.getByRole("button", { name: "Itinerary", exact: true }).click();
  await page.reload();
  for (const day of [firstDay, secondDay]) {
    await expect(calendarDay(page, day).getByRole("button", { name: /Break.*11:00–11:30 AM/ })).toBeAttached();
  }
});

test("chooses alternatives with a separate backup decision for each", async ({
  page,
}) => {
  await page.goto("/");
  await createTrip(page, "Lisbon lunch");
  const activities = page.getByRole("button", {
    name: "Activities",
    exact: true,
  });
  const itinerary = page.getByRole("button", {
    name: "Itinerary",
    exact: true,
  });
  await activities.click();
  for (const name of ["Market hall", "Garden cafe", "Riverside bistro"]) {
    await saveLibraryItem(page, "activity", name);
  }
  const interested = page.getByRole("button", {
    name: "Interested in Riverside bistro",
    exact: true,
  });
  await interested.click();
  await expect(interested).toHaveAttribute("aria-pressed", "true");

  await itinerary.click();
  const bistro = savedItem(page.locator("aside"), /Riverside bistro/);
  await dragToTime(page, bistro, thirdDay, "10 AM");
  const separateVisit = calendarDay(page, thirdDay).getByRole("button", {
    name: /Riverside bistro.*10:00–11:00 AM/,
  });
  await expect(separateVisit).toBeVisible();

  await page
    .getByRole("button", { name: `Add an activity on ${firstDay}` })
    .click();
  await page.getByRole("button", { name: "More options" }).click();
  const editor = page.getByRole("dialog", {
    name: /Add itinerary item|Edit visit/,
  });
  await editor.getByLabel("Name", { exact: true }).fill("Group lunch");
  await editor
    .getByRole("combobox", { name: "Type", exact: true })
    .selectOption({ label: "Alternatives" });
  await editor.getByLabel("Start time").fill("12:00");
  await editor.getByLabel("End time").fill("13:00");
  for (const name of ["Market hall", "Garden cafe", "Riverside bistro"]) {
    await editor
      .getByLabel("Add a saved activity")
      .selectOption({ label: name });
  }
  const chosen = editor.getByRole("combobox", { name: "Chosen", exact: true });
  await expect(chosen.locator("option:checked")).toHaveText("Undecided");
  await editor.getByText("Notes & booking", { exact: true }).click();
  await editor
    .getByLabel("Booked alternative")
    .selectOption({ label: "Riverside bistro" });
  await editor.getByLabel("Booking reference").fill("BISTRO-123");
  await editor.getByRole("button", { name: "Add item" }).click();
  await expect(editor).toHaveCount(0);

  await page.reload();
  const originalSlot = calendarDay(page, firstDay).getByRole("button", {
    name: /Group lunch.*12:00–1:00 PM/,
  });
  await expect(originalSlot).toHaveCount(1);
  await expect(originalSlot).toHaveAccessibleName(/Undecided · 3 options/);
  await originalSlot.click();
  await expect(chosen.locator("option:checked")).toHaveText("Undecided");
  await expect(
    editor
      .getByRole("group", { name: "Interest in Riverside bistro" })
      .getByRole("button", { name: "Interested" }),
  ).toHaveAttribute("aria-pressed", "true");
  await editor.getByLabel("Day", { exact: true }).fill(secondDay);
  await editor.getByLabel("Start time").fill("13:00");
  await editor.getByLabel("End time").fill("14:30");
  await editor.getByRole("button", { name: "Save changes" }).click();

  await editor.getByRole("button", { name: "Confirm move" }).click();
  const movedSlot = calendarDay(page, secondDay).getByRole("button", {
    name: /Group lunch.*1:00–2:30 PM/,
  });
  await expect(originalSlot).toHaveCount(0);
  await expect(movedSlot).toHaveCount(1);
  await movedSlot.click();
  const review = page.getByRole("dialog", { name: "Review backups" });
  const keepMarket = review.getByLabel("Backup decision for Market hall");
  const removeBistro = review.getByLabel(
    "Backup decision for Riverside bistro",
  );

  async function reviewChoice() {
    await chosen.selectOption({ label: "Garden cafe" });
    await expect(keepMarket.locator("option:checked")).toHaveText(
      "Keep as backup",
    );
    await removeBistro.selectOption({ label: "Remove from this slot" });
    await expect(review).toContainText(
      /Booked · BISTRO-123.*remove its booking/,
    );
  }

  await reviewChoice();
  await review.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(review).toHaveCount(0);
  await expect(chosen.locator("option:checked")).toHaveText("Undecided");
  await editor.getByRole("button", { name: "Save changes" }).click();
  await expect(editor).toHaveCount(0);
  await page.reload();
  await movedSlot.click();
  await expect(chosen.locator("option:checked")).toHaveText("Undecided");
  await expect(
    chosen.getByRole("option", { name: "Riverside bistro" }),
  ).toHaveCount(1);

  await reviewChoice();
  await review.getByRole("button", { name: "Confirm choice" }).click();
  await editor.getByRole("button", { name: "Save changes" }).click();
  await expect(editor).toHaveCount(0);
  await page.reload();
  const chosenSlot = calendarDay(page, secondDay).getByRole("button", {
    name: /Garden cafe.*1:00–2:30 PM/,
  });
  await expect(chosenSlot).toHaveCount(1);
  await expect(chosenSlot).toHaveAccessibleName(/Chosen · 1 backup/);
  await expect(separateVisit).toBeVisible();
  await chosenSlot.click();
  await expect(chosen.locator("option:checked")).toHaveText("Garden cafe");
  await expect(chosen.getByRole("option", { name: "Market hall" })).toHaveCount(
    1,
  );
  await expect(
    chosen.getByRole("option", { name: "Riverside bistro" }),
  ).toHaveCount(0);
  await editor.getByText("Notes & booking", { exact: true }).click();
  await expect(editor.getByLabel("Booking reference")).toHaveCount(0);
  await editor.getByRole("button", { name: "Close panel" }).click();
  await activities.click();
  await expect(interested).toHaveAttribute("aria-pressed", "true");
});

test("turns a booked visit into a choice and saves a declined new option in the library", async ({
  page,
}) => {
  await page.goto("/");
  await createTrip(page, "Lisbon dinners");
  await page.getByRole("button", { name: `Add an activity on ${firstDay}`, exact: true }).click();
  await page.getByRole("button", { name: "More options" }).click();
  const editor = page.getByRole("dialog", {
    name: /Add itinerary item|Edit visit/,
  });
  await editor.getByLabel("Name", { exact: true }).fill("Alfama kitchen");
  await editor.getByRole("button", { name: "Timed", exact: true }).click();
  await editor.getByText("Notes & booking", { exact: true }).click();
  await editor.getByLabel("Booked", { exact: true }).check();
  await editor.getByLabel("Booking reference").fill("DINNER-42");
  await editor.getByRole("button", { name: "Add item" }).click();
  const visit = calendarDay(page, firstDay).getByRole("button", {
    name: /^Alfama kitchen,/,
  });
  await visit.click();
  await editor.getByRole("button", { name: "Add alternatives" }).click();
  await editor.getByLabel("Slot label").fill("Dinner");
  await editor.getByRole("button", { name: "Add a new option" }).click();
  await editor.getByLabel("Option 2", { exact: true }).fill("River grill");
  await editor
    .getByRole("combobox", { name: "Chosen" })
    .selectOption({ label: "Alfama kitchen" });
  const review = page.getByRole("dialog", { name: "Review backups" });
  await review
    .getByLabel("Backup decision for River grill")
    .selectOption("remove");
  await review.getByRole("button", { name: "Confirm choice" }).click();
  await editor.getByRole("button", { name: "Save changes" }).click();
  await expect(editor).toHaveCount(0);
  await page.reload();
  await expect(visit).toHaveAccessibleName(/Chosen.*Booked: Alfama kitchen/);
  await visit.click();
  await editor.getByText("Notes & booking", { exact: true }).click();
  await expect(editor.getByLabel("Booking reference")).toHaveValue("DINNER-42");
  await expect(
    editor.getByRole("combobox", { name: "Chosen" }).locator("option"),
  ).toHaveCount(2);
  await editor.getByRole("button", { name: "Close panel" }).click();
  const river = savedItem(page.locator("aside"), /River grill/);
  await expect(river).toBeVisible();
});

test("shares an unscheduled activity's interest between its row and popup", async ({
  page,
}) => {
  await page.goto("/");
  await createTrip(page, "Lisbon interests");
  const activities = page.getByRole("button", {
    name: "Activities",
    exact: true,
  });
  await activities.click();
  await saveLibraryItem(page, "activity", "Tile museum");
  const rowToggle = page.getByRole("button", {
    name: "Interested in Tile museum",
    exact: true,
  });
  const activity = savedItem(page.locator("section.ideas.full"), /Tile museum/);
  const editor = page.getByLabel("Activity details", { exact: true });
  const popupToggle = editor.getByRole("button", {
    name: "Interested",
    exact: true,
  });
  await expect(page.locator(".activity-row").filter({hasText:"Tile museum"})).toContainText("Unplanned");
  await expect(rowToggle).toHaveAttribute("aria-pressed", "false");
  await expect(rowToggle.locator(".interest-stack")).toHaveCount(0);
  await rowToggle.click();
  await expect(rowToggle).toHaveAttribute("aria-pressed", "true");
  await expect(rowToggle.locator(".interest-heart").first()).toHaveText("");
  await expect(rowToggle.locator(".interest-heart").first()).toHaveAttribute("data-active", "true");
  await expect(rowToggle).toHaveAccessibleDescription("Interested You");
  const rowNames = page.locator(".activity-row").filter({ hasText: "Tile museum" }).getByRole("tooltip");
  await rowToggle.hover();
  await expect(rowToggle).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await expect(rowNames.getByRole("listitem")).toHaveText("You");
  await rowNames.hover();
  await expect(rowNames).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(rowNames).toBeHidden();
  await activity.click();
  await expect(popupToggle).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Tab");
  await popupToggle.focus();
  const popupNames = editor.getByRole("tooltip");
  await expect(popupNames.getByRole("listitem")).toHaveText("You");
  await page.keyboard.press("Escape");
  await expect(popupNames).toBeHidden();
  await expect(editor).toBeVisible();
  await editor.getByRole("button", { name: "Close panel" }).click();

  await page.reload();
  await activities.click();
  await expect(rowToggle).toHaveAttribute("aria-pressed", "true");
  await activity.click();
  await popupToggle.click();
  await expect(popupToggle).toHaveAttribute("aria-pressed", "false");
  await editor.getByRole("button", { name: "Close panel" }).click();
  await expect(rowToggle).toHaveAttribute("aria-pressed", "false");
  await expect(rowToggle.locator(".interest-stack")).toHaveCount(0);

  await page.reload();
  await activities.click();
  await expect(rowToggle).toHaveAttribute("aria-pressed", "false");
});

test("keeps an after-midnight visit in the previous evening's agenda", async ({
  page,
}) => {
  await page.goto("/");
  await createTrip(page, "Lisbon after dark");
  await page.getByRole("button", { name: `Add an activity on ${firstDay}`, exact: true }).click();
  await page.getByRole("button", { name: "More options" }).click();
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
    .getByRole("button", { name: "New activity", exact: true })
    .click();
  await page.getByLabel("Activity name").fill("Viewpoint");
  await page.getByLabel("Activity name").press("Enter");
  await expect(page.locator(".activity-panel")).toBeVisible();

  const other = await context.newPage();
  await other.goto("/");
  for (const tab of [page, other]) {
    await tab.getByRole("button", {name:"Activities",exact:true}).click();
    await savedItem(tab.locator(".activity-collection"), /Viewpoint/).click();
  }
  await page.getByLabel("Activity name").fill("Sunset viewpoint");
  await expect(page.locator(".activity-feedback")).toContainText("Name saved");
  await other.getByLabel("Activity name").fill("Morning viewpoint");
  await expect(other.getByRole("main").getByRole("alert")).toContainText(/changed in another/i);
  await expect(other.getByLabel("Activity name")).toHaveValue("Morning viewpoint");
  await other.reload();
  await expect(
    savedItem(other.locator("aside"), /Sunset viewpoint/),
  ).toBeVisible();
});

test("moves a region outing with booked and untimed stops and remembers the warning preference", async ({
  page,
}) => {
  await page.goto("/");
  await createTrip(page, "Explore Alfama");
  const editor = dialog(page);
  const add = page.getByRole("button", { name: `Add an activity on ${firstDay}`, exact: true });
  await add.click();
  await page.getByRole("button", { name: "More options" }).click();
  await editor.getByLabel("Name", { exact: true }).fill("Alfama outing");
  await editor
    .getByRole("combobox", { name: "Type", exact: true })
    .selectOption({ label: "Region block" });
  await editor.getByLabel("Region", { exact: true }).fill("Alfama");
  await editor.getByLabel("Start time").fill("13:00");
  await editor.getByLabel("End time").fill("16:00");
  await editor.getByRole("button", { name: "Add item" }).click();

  await add.click();
  await page.getByRole("button", { name: "More options" }).click();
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
  await page.getByRole("button", { name: "More options" }).click();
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
  await page.getByRole("button", { name: "More options" }).click();
  await editor.getByLabel("Name", { exact: true }).fill("Gallery tour");
  await editor.getByRole("button", { name: "Timed", exact: true }).click();
  await editor.getByLabel("Start time").fill("14:15");
  await editor.getByLabel("End time").fill("15:00");
  await editor.getByRole("button", { name: "Add item" }).click();
  await expect(editor).toHaveCount(0);

  await page.reload();
  await dragToTime(page, secondDayOuting, firstDay, "1 PM");
  await expect(editor).toContainText("Reserved for");
  await editor.getByRole("button", {name:"Move block"}).click();
  await editor.getByRole("button", {name:"Keep overlap"}).click();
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

    await page.getByRole("button", { name: `Add an activity on ${secondDay}`, exact: true }).tap();
    await page.getByRole("button", { name: "More options" }).click();
    await dialog(page)
      .getByLabel("Name", { exact: true })
      .fill("Alfama Guesthouse");
    await dialog(page)
      .getByRole("combobox", { name: "Type", exact: true })
      .selectOption({ label: "Hotel stay" });
    await dialog(page).getByLabel("Check-in").fill(firstDay);
    await dialog(page).getByLabel("Checkout").fill(thirdDay);
    await dialog(page).getByRole("button", { name: "Add stay" }).tap();
    const nights = page.getByRole("button", {
      name: /^(?:Check in )?Alfama Guesthouse$/,
    });
    await expect(nights).toHaveCount(2);

    await nights.first().tap();
    await dialog(page).getByLabel("Check-in").fill(secondDay);
    await dialog(page).getByLabel("Checkout").fill(fourthDay);
    await dialog(page).getByRole("button", { name: "Save changes" }).tap();
    await expect(dialog(page)).toHaveCount(0);
    await page.reload();
    await expect(nights).toHaveCount(2);
    await nights.first().tap();
    await expect(dialog(page).getByLabel("Check-in")).toHaveValue(secondDay);
    await expect(dialog(page).getByLabel("Checkout")).toHaveValue(fourthDay);
  });
});

test("organizes library entries by type and keeps a removed visit available", async ({
  page,
}) => {
  await page.goto("/");
  await createTrip(page, "Library changes");
  const library = page.locator("section.ideas.full");
  const editor = dialog(page);
  for (const [section, noun, title] of [
    ["Activities", "activity", "Castle walk"],
    ["Accommodation", "hotel", "Castle inn"],
    ["Transport", "transport mode", "Airport train"],
  ] as const) {
    await page.getByRole("button", { name: section, exact: true }).click();
    if (section==="Transport") { await saveLibraryItem(page,noun,title); continue; }
    await expect(
      library.getByRole("button", { name: "List view" }),
    ).toHaveAttribute("aria-pressed", "true");
    await saveLibraryItem(page, noun, title);
    await expect(savedItem(library, new RegExp(title))).toBeVisible();
  }
  await page.getByRole("button", { name: "Activities", exact: true }).click();
  await expect(
    library.getByRole("button", { name: /Castle inn|Airport train/ }),
  ).toHaveCount(0);
  await library.getByRole("button", { name: "Gallery view" }).click();
  const walk = savedItem(library, /Castle walk/);
  await expect(library.locator(".activity-row")).toContainText("Unplanned");
  await walk.click();
  const details = page.getByLabel("Activity details", {exact:true});
  await details.getByLabel("Subcategory").selectOption({ label: "Museum" });
  await details.getByLabel("Region", { exact: true }).fill("Historic center");
  await details.getByLabel("Subregion", { exact: true }).fill("Castle quarter");
  await details.getByLabel("Duration (min)").fill("45");
  await details.getByRole("button", { name: "Add to itinerary" }).click();
  await editor.getByLabel("Start time").fill("09:00");
  await expect(editor.getByLabel("End time")).toHaveValue("09:45");
  await editor.getByLabel("End time").fill("09:30");
  await expect(editor.getByRole("button", { name: "Library", exact: true })).toHaveCount(0);
  await editor.getByRole("button", { name: "Add visit" }).click();
  await page.getByRole("button", { name: "Activities", exact: true }).click();
  await expect(walk).toBeVisible();
  await expect(walk.getByRole("img", { name: "Museum", exact: true })).toBeVisible();

  await library.getByRole("button", { name: "List view" }).click();
  await saveLibraryItem(page, "activity", "Courtyard cafe", "Café");
  await library.getByRole("button", {name: "Dismiss"}).click();
  await library.getByRole("button", {name:"Filters"}).click();
  await library.getByRole("checkbox",{name:"Café",exact:true}).check();
  const cafe = savedItem(library, /Courtyard cafe/);
  await expect(cafe.getByRole("img", { name: "Café", exact: true })).toBeVisible();
  await expect(walk).toHaveCount(0);
  await library.getByRole("button", {name:"Clear all"}).click();
  await library.getByRole("button", {name:"Filters",exact:true}).click();
  for (const column of ["Activity", "Location", "Category", "Interest", "Itinerary"]) {
    await expect(library.locator(".activity-head").getByText(column, { exact: true })).toBeVisible();
  }
  const walkRow = library.locator(".activity-row").filter({hasText:"Castle walk"});
  await expect(walkRow.locator(".activity-col-region")).toContainText("Historic center");
  await expect(walkRow.locator(".activity-col-region")).toContainText("Castle quarter");
  await library.getByLabel("Search activities").fill("Castle quarter");
  await expect(walk).toBeVisible();
  await expect(cafe).toHaveCount(0);
  await library.getByLabel("Search activities").clear();
  const cafeBounds = await library.locator(".activity-row").filter({hasText:"Courtyard cafe"}).locator(".activity-col-category").boundingBox();
  const walkBounds = await walkRow.locator(".activity-col-category").boundingBox();
  expect(Math.abs(cafeBounds!.x - walkBounds!.x)).toBeLessThan(1);

  const legendButton = page.getByRole("button", { name: "Legend", exact: true });
  await legendButton.hover();
  await expect(page.locator(".legend-preview")).toBeVisible();
  await legendButton.press("Enter");
  const legend = page.getByRole("dialog", { name: "Legend", exact: true });
  await legend.locator("header").getByRole("button", { name: "Category colors" }).press("Enter");
  const colorEditor = page.getByRole("dialog", { name: "Category colors", exact: true });
  await colorEditor.getByLabel("Activity", { exact: true }).fill("#c44267");
  await colorEditor.getByRole("button", { name: "Save colors" }).click();
  await expect(colorEditor).toHaveCount(0);
  await expect(legend.getByText("Activity", { exact: true })).toBeVisible();
  await legend.getByRole("button", { name: "Close dialog" }).click();
  await page.reload();
  const visit = calendarDay(page, firstDay).getByRole("button", {
    name: /Castle walk.*9:00–9:30 AM/,
  });
  await expect(visit.locator("..")).toHaveCSS("--ag-accent", "#c44267");
  await expect(visit.locator("..")).toHaveCSS("border-left-width", "0px");
  await visit.click();
  await editor.getByRole("button", { name: "Remove from itinerary" }).click();
  await page.getByRole("dialog", { name: "Remove from itinerary" })
    .getByRole("button", { name: "Confirm removal" }).click();
  await expect(visit).toHaveCount(0);
  await expect(savedItem(page.locator("aside"), /Castle walk/)).toBeVisible();
});

test("fills nightly accommodation coverage with a saved hotel", async ({
  page,
}) => {
  await page.goto("/");
  await createTrip(page, "Lisbon hotel coverage");
  await page
    .getByRole("button", { name: "Accommodation", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Nightly stays" }),
  ).toBeVisible();
  await expect(
    page.getByText("Needs accommodation", { exact: true }),
  ).toHaveCount(3);

  await saveLibraryItem(page, "hotel", "Castle inn");
  const editor = dialog(page);
  await page.getByRole("button", { name: `Add stay for ${firstDay}` }).click();
  await editor
    .getByLabel("Saved accommodation")
    .selectOption({ label: "Castle inn" });
  await expect(editor.getByLabel("Check-in")).toHaveValue(firstDay);
  await editor.getByLabel("Checkout").fill(thirdDay);
  await editor.getByRole("button", { name: "Add stay" }).click();
  await expect(page.locator('.night-segment[data-status="Planned"]')).toHaveCount(1);
  await expect(page.locator('.night-segment[data-status="Planned"] time')).toHaveCount(2);
  await expect(
    page.getByText("Needs accommodation", { exact: true }),
  ).toHaveCount(1);

  await page.getByRole("button", { name: "Itinerary", exact: true }).click();
  await page
    .getByRole("button", { name: "Castle inn", exact: true })
    .first()
    .click();
  await editor.getByText(/notes.*booking/i).click();
  await editor.getByLabel("Booked", { exact: true }).check();
  await editor.getByRole("button", { name: "Save changes" }).click();
  await expect(editor).toHaveCount(0);
  await page.reload();
  await page
    .getByRole("button", { name: "Accommodation", exact: true })
    .click();
  await expect(page.locator('.night-segment[data-status="Booked"]')).toHaveCount(1);
  await expect(page.locator('.night-segment[data-status="Booked"] time')).toHaveCount(2);
  await expect(
    page.getByText("Needs accommodation", { exact: true }),
  ).toHaveCount(1);
});

test("reuses a transport mode for independently timed routes", async ({
  page,
}) => {
  await page.goto("/");
  await createTrip(page, "Lisbon by rail");
  await page.getByRole("button", { name: "Transport", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Transport" }),
  ).toBeVisible();
  await saveLibraryItem(page, "transport mode", "Regional train");
  const editor = dialog(page);
  for (const [day, from, to, depart, arrive] of [
    [firstDay, "Lisbon", "Sintra", "08:30", "09:15"],
    [secondDay, "Sintra", "Lisbon", "11:00", "11:45"],
  ]) {
    await page.getByRole("button", { name: "Add transport", exact: true }).click();
    await editor
      .getByLabel("Transport mode", { exact: true })
      .selectOption({ label: "Regional train" });
    await editor.getByLabel("Departure date", { exact: true }).fill(day);
    await editor.getByLabel("From", { exact: true }).fill(from);
    await editor.getByLabel("To", { exact: true }).fill(to);
    await editor.getByLabel("Departure time", { exact: true }).fill(depart);
    await editor.getByLabel("Arrival time", { exact: true }).fill(arrive);
    await editor.getByRole("button", { name: "Add journey" }).click();
    await expect(editor).toHaveCount(0);
  }

  await page.reload();
  for (const [day, time, from, to] of [
    [firstDay, /8:30–9:15 AM/, "Lisbon", "Sintra"],
    [secondDay, /11:00–11:45 AM/, "Sintra", "Lisbon"],
  ] as const) {
    const leg = calendarDay(page, day).getByRole("button", {
      name: /^Regional train,/,
    });
    await expect(leg).toHaveAccessibleName(time);
    await expect(leg).toHaveAccessibleName(new RegExp(from + " → " + to));
    await leg.click();
    await expect(editor.getByLabel("From", { exact: true })).toHaveValue(from);
    await expect(editor.getByLabel("To", { exact: true })).toHaveValue(to);
    await editor.getByRole("button", { name: "Close panel" }).click();
  }
});

test("dismisses possible stops with Escape and an outside click", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Outing details for Explore Gion" }).click();
  const toggle = page.getByRole("button", {
    name: /suggestions for Explore Gion/i,
  });
  await toggle.click();
  await page.keyboard.press("Escape");
  await expect(toggle).toBeFocused();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await toggle.click();
  await page.getByRole("heading", { name: "Trip agenda" }).click();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
});

test.describe("touch dismissal", () => {
  test.use({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  test("closes possible stops from the panel", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Outing details for Explore Gion" }).tap();
    const toggle = page.getByRole("button", {
      name: /suggestions for Explore Gion/i,
    });
    await toggle.tap();
    await page.getByRole("button", { name: "Close possible stops" }).tap();
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
  });
});
