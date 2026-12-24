import { expect, type Locator, type Page } from "@playwright/test";
import { loseSignals, newActivity, open, test } from "./app";
import { makeRange, newRow } from "../lib/model";
import { lisbon, plan, save } from "./trips";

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
  return library.getByRole("button", { name }).and(library.locator(".idea-card"));
}

async function saveLibraryItem(
  page: Page,
  noun: "activity" | "hotel" | "transport mode",
  title: string,
  subcategory?: string,
) {
  if (noun === "transport mode") {
    await page.getByRole("button", { name: "Add transport", exact: true }).click();
    await page.getByLabel("Transport mode").selectOption("new");
    const mode = page.getByRole("dialog", { name: "New transport mode" });
    await mode.getByLabel("Name", { exact: true }).fill(title);
    await mode.getByRole("button", { name: "Save transport mode" }).click();
    await expect(page.getByLabel("Transport mode", { exact: true }).locator("option:checked")).toHaveText(
      title,
    );
    await page.getByRole("button", { name: "Cancel", exact: true }).click();
    return;
  }
  await page.getByRole("button", { name: `New ${noun}` }).click();
  if (noun === "activity") {
    const name = page.locator(".quick-activity input");
    await name.fill(title);
    await name.press("Enter");
    const panel = page.getByLabel("Activity details", { exact: true });
    await expect(panel.getByLabel("Name", { exact: true })).toHaveValue(title);
    if (subcategory) {
      await panel.getByLabel("Category", { exact: true }).selectOption({ label: "Food & drink" });
      await panel.getByLabel("Subcategory", { exact: true }).selectOption({ label: subcategory });
      await expect(panel.getByText(/Subcategory saved/)).toBeVisible();
    }
    await panel.getByRole("button", { name: "Close panel" }).click();
    return;
  }
  const editor = dialog(page);
  await editor.getByLabel("Name", { exact: true }).fill(title);
  await editor.getByRole("button", { name: `Save ${noun}`, exact: true }).click();
  await expect(editor).toHaveCount(0);
}

async function openTrips(page: Page) {
  await page.getByRole("banner").getByRole("button", { name: "My trips" }).click();
}

async function createTrip(page: Page, name: string) {
  await openTrips(page);
  await dialog(page).getByRole("button", { name: "Create trip" }).click();
  await dialog(page).getByLabel("Trip name").fill(name);
  await dialog(page).getByLabel("Destination", { exact: true }).fill("Lisbon, Portugal");
  await dialog(page).getByLabel("Start date").fill(firstDay);
  await dialog(page).getByLabel("End date").fill(fourthDay);
  await dialog(page).getByLabel("Destination time zone").fill("Europe/Lisbon");
  await dialog(page).getByRole("button", { name: "Create trip" }).click();
  await expect(page.getByRole("heading", { name })).toBeVisible();
}

async function dragToTime(page: Page, source: Locator, date: string, hourLabel: string, halfHour = false) {
  const target = calendarDay(page, date);
  const tick = page.getByText(hourLabel, { exact: true }).and(page.locator(".ag-tick"));
  await expect(source).toBeVisible();
  await tick.scrollIntoViewIfNeeded();
  await source.hover();
  const sourceBox = (await source.boundingBox())!;
  const draggedBox = (await source.locator("xpath=ancestor-or-self::*[@draggable='true'][1]").boundingBox())!;
  const grabOffset = sourceBox.y + sourceBox.height / 2 - draggedBox.y;
  const targetBox = (await target.boundingBox())!;
  const tickBox = (await tick.boundingBox())!;
  const x = targetBox.x + targetBox.width / 2;
  const y = tickBox.y + (halfHour ? tickBox.height / 2 : 0) + 4 + grabOffset;
  await page.mouse.down();
  await page.mouse.move(sourceBox.x + sourceBox.width / 2 + 8, sourceBox.y + sourceBox.height / 2, {
    steps: 4,
  });
  await page.mouse.move(x, y, { steps: 12 });
  await page.mouse.move(x + 1, y);
  // Only the new time range is shown, with no separate start time on the line.
  await expect(target.locator(".ag-drop-line")).toHaveText("");
  await expect(target.locator(".ag-feedback b")).toHaveText(
    new RegExp("^" + hourLabel.split(" ")[0] + (halfHour ? ":30" : ":00")),
  );
  await page.mouse.up();
}

test("saves an idea, schedules repeat visits, and moves one by drag and keyboard", async ({ page }) => {
  await open(page);
  await createTrip(page, "Lisbon museums");
  await page.getByRole("button", { name: "New activity", exact: true }).click();
  await page.getByLabel("Activity name").fill("Tile museum");
  await page.getByLabel("Activity name").press("Enter");
  const panel = page.getByLabel("Activity details", { exact: true });
  await panel.getByLabel("Address").fill("Rua da Madre de Deus");
  await panel.getByText("More", { exact: true }).click();
  await panel.getByLabel("Usual duration (min)").fill("75");
  await expect(panel.getByText(/saved/)).toBeVisible();
  await panel.getByRole("button", { name: "Close panel" }).click();

  const idea = savedItem(page.locator("aside"), /Tile museum/);
  await dragToTime(page, idea, firstDay, "1 PM", true);
  const firstVisit = calendarDay(page, firstDay).getByRole("button", {
    name: /Tile museum.*1:30–2:45 PM/,
  });
  await expect(firstVisit).toBeVisible();
  await expect(idea).toHaveCount(0);
  await page
    .locator("aside summary")
    .filter({ hasText: /^Scheduled/ })
    .click();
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
  await dialog(page).getByRole("button", { name: "Save changes" }).press("Enter");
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
  await expect(page.getByRole("heading", { name: "Lisbon museums" })).toBeVisible();
  await expect(
    calendarDay(page, thirdDay).getByRole("button", {
      name: /Tile museum.*2:00–3:15 PM/,
    }),
  ).toBeVisible();
});

test("preserves a newer edit and keeps the competing draft available", async ({ page, context }) => {
  await open(page, save(lisbon("Lisbon edits"), "activity", "Viewpoint"));

  const other = await context.newPage();
  await loseSignals(other);
  await open(other);
  for (const tab of [other, page]) {
    await tab.bringToFront();
    await tab.getByRole("button", { name: "Activities", exact: true }).click();
    await savedItem(tab.locator(".activity-collection"), /Viewpoint/).click();
  }
  await page.getByRole("textbox", { name: "Name", exact: true }).fill("Sunset viewpoint");
  await expect(page.locator(".activity-feedback")).toContainText("Name saved");
  await other.bringToFront();
  await other.getByRole("textbox", { name: "Name", exact: true }).fill("Morning viewpoint");
  await expect(other.getByRole("main").getByRole("alert")).toContainText("Someone else changed this too");
  await expect(other.getByRole("textbox", { name: "Name", exact: true })).toHaveValue("Morning viewpoint");
  await other.getByRole("button", { name: "Itinerary", exact: true }).click();
  await other.reload();
  await expect(savedItem(other.locator("aside"), /Sunset viewpoint/)).toBeVisible();
});

test("moves a region outing with booked and untimed stops and remembers the warning preference", async ({
  page,
}) => {
  const base = lisbon("Explore Alfama");
  base.regions.push({ ...newRow(base, "alfama"), name: "Alfama" });
  base.blocks.push({
    ...newRow(base, "outing"),
    title: "Alfama outing",
    regionId: "alfama",
    time: makeRange(firstDay, "13:00", "16:00", base.timeZone),
  });
  const workshop = { endTime: "14:45", blockId: "outing", booked: true };
  await open(page, plan(base, "Tile workshop", firstDay, "14:00", workshop));
  const editor = dialog(page);
  await newActivity(page, firstDay);
  await page.getByRole("button", { name: "More options" }).click();
  await editor.getByLabel("Name", { exact: true }).fill("Browse bookshops");
  await editor.getByRole("button", { name: "Anytime", exact: true }).click();
  await editor
    .getByRole("combobox", { name: "Outing", exact: true })
    .selectOption({ label: "Alfama outing" });
  await editor.getByRole("button", { name: "Add to itinerary" }).click();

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
  await editor.getByRole("button", { name: "Move outing", exact: true }).click();
  const secondDayOuting = calendarDay(page, secondDay).getByRole("button", {
    name: /Alfama outing.*2:00–5:00 PM/,
  });
  const secondDayWorkshop = calendarDay(page, secondDay).getByRole("button", {
    name: /Tile workshop.*3:00–3:45 PM/,
  });
  await expect(secondDayWorkshop).toBeVisible();

  await newActivity(page, firstDay);
  await page.getByRole("button", { name: "More options" }).click();
  await editor.getByLabel("Name", { exact: true }).fill("Gallery tour");
  await editor.getByRole("button", { name: "Timed", exact: true }).click();
  await editor.getByLabel("Start time").fill("14:15");
  await editor.getByLabel("End time").fill("15:00");
  await editor.getByRole("button", { name: "Add to itinerary" }).click();
  await expect(editor).toHaveCount(0);

  await page.reload();
  await dragToTime(page, secondDayOuting, firstDay, "1 PM");
  await expect(editor).toContainText("Reserved for");
  await editor.getByRole("button", { name: "Move outing" }).click();
  await editor.getByRole("button", { name: "Keep overlap" }).click();
  await expect(firstDayWorkshop).toBeVisible();
  await expect(firstDayWorkshop).toHaveAccessibleName(/Time conflict/i);
  await expect(secondDayWorkshop).toHaveCount(0);
  await expect(editor).toHaveCount(0);
  await calendarDay(page, firstDay)
    .getByRole("button", { name: /suggestions/i })
    .click();
  await expect(calendarDay(page, firstDay).getByText("Browse bookshops")).toBeVisible();
});

test.describe("phone", () => {
  test.use({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });

  test("starts with the agenda and edits both nights of a stay in one action", async ({ page }) => {
    await open(page, lisbon("Lisbon weekend"));
    await expect(page.getByRole("region", { name: "Lisbon weekend daily agenda" })).toBeVisible();
    const firstHeader = page.locator(`[data-ag-header="${firstDay}"]`);
    const secondHeader = page.locator(`[data-ag-header="${secondDay}"]`);
    await expect(firstHeader).toBeInViewport({ ratio: 0.9 });
    await page.getByRole("button", { name: "Next day" }).tap();
    await expect(secondHeader).toBeInViewport({ ratio: 0.9 });

    await newActivity(page, secondDay);
    await page.getByRole("button", { name: "More options" }).click();
    await dialog(page).getByLabel("Name", { exact: true }).fill("Alfama Guesthouse");
    await dialog(page).getByRole("combobox", { name: "Type", exact: true }).selectOption({ label: "Stay" });
    await dialog(page).getByLabel("Check-in").fill(firstDay);
    await dialog(page).getByLabel("Checkout").fill(thirdDay);
    await dialog(page).getByRole("button", { name: "Add stay" }).tap();
    const nights = page.getByRole("button", {
      name: /^(?:Check in )?Alfama Guesthouse$/,
    });
    await expect(nights).toHaveCount(2);

    // Reload, because the message about the save covers the next form's button on a phone.
    await expect(page.locator(".save-state")).toHaveText("Saved");
    await page.reload();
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

test("organizes library entries by type and keeps a removed visit available", async ({ page }) => {
  const trip = save(save(lisbon("Library changes"), "activity", "Castle walk"), "hotel", "Castle inn");
  await open(page, save(trip, "transport", "Airport train"));
  const library = page.locator("section.ideas.full");
  const editor = dialog(page);
  for (const [section, title] of [
    ["Stays", "Castle inn"],
    ["Activities", "Castle walk"],
  ] as const) {
    await page.getByRole("button", { name: section, exact: true }).click();
    await expect(library.getByRole("button", { name: "List view" })).toHaveAttribute("aria-pressed", "true");
    await expect(savedItem(library, new RegExp(title))).toBeVisible();
  }
  await expect(library.getByRole("button", { name: /Castle inn|Airport train/ })).toHaveCount(0);
  await library.getByRole("button", { name: "Card view" }).click();
  const walk = savedItem(library, /Castle walk/);
  await expect(library.locator(".activity-row")).toContainText("Unplanned");
  await walk.click();
  const details = page.getByLabel("Activity details", { exact: true });
  await details.getByLabel("Subcategory").selectOption({ label: "Museum" });
  await details.getByLabel("Region", { exact: true }).fill("Historic center");
  await details.getByLabel("Subregion", { exact: true }).fill("Castle quarter");
  await details.getByText("More", { exact: true }).click();
  await details.getByLabel("Usual duration (min)").fill("45");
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
  await library.getByRole("button", { name: "Dismiss" }).click();
  await library.getByRole("button", { name: "Filter" }).click();
  await library.getByRole("tab", { name: "Subcategory" }).click();
  await library.getByRole("checkbox", { name: "Café", exact: true }).check();
  const cafe = savedItem(library, /Courtyard cafe/);
  await expect(cafe.getByRole("img", { name: "Café", exact: true })).toBeVisible();
  await expect(walk).toHaveCount(0);
  await library.getByRole("button", { name: "Clear all" }).click();
  await library.getByRole("button", { name: "Filter", exact: true }).click();
  for (const column of ["Activity", "Location", "Category", "Interest", "Itinerary"]) {
    await expect(library.locator(".activity-head").getByText(column, { exact: true })).toBeVisible();
  }
  const walkRow = library.locator(".activity-row").filter({ hasText: "Castle walk" });
  await expect(walkRow.locator(".activity-col-region")).toContainText("Historic center");
  await expect(walkRow.locator(".activity-col-region")).toContainText("Castle quarter");
  await library.getByLabel("Search activities").fill("Castle quarter");
  await expect(walk).toBeVisible();
  await expect(cafe).toHaveCount(0);
  await library.getByLabel("Search activities").clear();
  const cafeBounds = await library
    .locator(".activity-row")
    .filter({ hasText: "Courtyard cafe" })
    .locator(".activity-col-category")
    .boundingBox();
  const walkBounds = await walkRow.locator(".activity-col-category").boundingBox();
  expect(Math.abs(cafeBounds!.x - walkBounds!.x)).toBeLessThan(1);

  const legendButton = page.getByRole("button", { name: "Legend", exact: true });
  await legendButton.hover();
  await expect(page.locator(".legend-preview")).toBeVisible();
  await legendButton.press("Enter");
  const legend = page.getByRole("dialog", { name: "Legend", exact: true });
  await expect(legend.getByRole("listitem")).toHaveText(["Activity", "Food & drink", "Stay", "Transport"]);
  await legend.locator("header").getByRole("button", { name: "Category colors" }).press("Enter");
  const colorEditor = page.getByRole("dialog", { name: "Category colors", exact: true });
  await colorEditor.getByLabel("Activity", { exact: true }).fill("#c44267");
  await colorEditor.getByRole("button", { name: "Save colors" }).click();
  await expect(colorEditor).toHaveCount(0);
  await expect(legend.getByText("Activity", { exact: true })).toBeVisible();
  await legend.getByRole("button", { name: "Close dialog" }).click();
  await page.getByRole("button", { name: "Itinerary", exact: true }).click();
  await page.reload();
  const visit = calendarDay(page, firstDay).getByRole("button", {
    name: /Castle walk.*9:00–9:30 AM/,
  });
  await expect(visit.locator("..")).toHaveCSS("--ag-accent", "#c44267");
  await expect(visit.locator("..")).toHaveCSS("border-left-width", "0px");
  await visit.click();
  await editor.getByRole("button", { name: "Remove from itinerary" }).click();
  await page
    .getByRole("dialog", { name: /^Remove / })
    .getByRole("button", { name: "Remove" })
    .click();
  await expect(visit).toHaveCount(0);
  await expect(savedItem(page.locator("aside"), /Castle walk/)).toBeVisible();
});
