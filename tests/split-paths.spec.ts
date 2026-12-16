import { expect, test, type Locator, type Page } from "@playwright/test";

const firstDay = "2027-05-05";

async function createTrip(page: Page) {
  await page
    .getByRole("banner")
    .getByRole("button", { name: "My trips" })
    .click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Create trip" }).click();
  await dialog.getByLabel("Trip name").fill("Lisbon with friends");
  await dialog
    .getByLabel("Destination", { exact: true })
    .fill("Lisbon, Portugal");
  await dialog.getByLabel("Start date").fill(firstDay);
  await dialog.getByLabel("End date").fill("2027-05-06");
  await dialog.getByLabel("Destination time zone").fill("Europe/Lisbon");
  await dialog.getByRole("button", { name: "Create trip" }).click();
  await expect(
    page.getByRole("heading", { name: "Lisbon with friends" }),
  ).toBeVisible();
}

async function addVisit(
  page: Page,
  name: string,
  start: string,
  end: string,
  overlaps = false,
) {
  await page
    .getByRole("button", { name: `Add an activity on ${firstDay}` })
    .click();
  await page.getByRole("button", { name: "More options" }).click();
  const editor = page.getByRole("dialog", { name: "Add itinerary item" });
  await editor.getByLabel("Name", { exact: true }).fill(name);
  await editor.getByRole("button", { name: "Timed", exact: true }).click();
  await editor.getByLabel("Start time").fill(start);
  await editor.getByLabel("End time").fill(end);
  await editor.getByRole("button", { name: "Add item" }).click();
  if (overlaps)
    await page.getByRole("button", { name: "Keep overlap" }).click();
  await expect(editor).toHaveCount(0);
}

async function openNewSplit(page: Page) {
  await page.getByRole("button", { name: "Split group", exact: true }).click();
  const editor = page.getByRole("dialog", { name: "Split group" });
  await editor.getByLabel("Split name").fill("Exploring Lisbon");
  await editor.getByLabel("Date", { exact: true }).fill(firstDay);
  await editor.getByLabel("Start time").fill("10:00");
  await editor.getByLabel("End time").fill("11:00");
  await editor.getByLabel("Path 1 name").fill("Arts");
  await editor.getByLabel("Path 2 name").fill("Outdoors");
  return editor;
}

test("plans concurrent paths for named travelers and reunites the group", async ({
  page,
}) => {
  await page.goto("/");
  await createTrip(page);
  await addVisit(page, "Tile museum", "10:00", "11:00");
  await addVisit(page, "Riverside walk", "10:00", "11:00", true);
  await addVisit(page, "Lunch together", "11:30", "12:30");

  const day = page.locator(`[data-ag-day="${firstDay}"]`);
  const museum = day.getByRole("button", {
    name: /^Tile museum,/,
  });
  const walk = day.getByRole("button", {
    name: /^Riverside walk,/,
  });
  const lunch = day.getByRole("button", {
    name: /^Lunch together,/,
  });
  await expect(museum).toHaveAccessibleName(/Time conflict/);
  await expect(walk).toHaveAccessibleName(/Time conflict/);

  const createSplit = await openNewSplit(page);
  for (const name of ["Maya", "Jonah"]) {
    await createSplit.getByLabel("Traveler name").fill(name);
    await createSplit.getByRole("button", { name: "Add traveler" }).click();
  }
  await createSplit.getByLabel("Path for Maya").selectOption({ label: "Arts" });
  await createSplit
    .getByLabel("Path for Jonah")
    .selectOption({ label: "Outdoors" });
  await createSplit
    .getByLabel("Path for Tile museum")
    .selectOption({ label: "Arts" });
  await createSplit.getByRole("button", { name: "Save split" }).click();
  await expect(createSplit).toHaveCount(0);

  await walk.click();
  const visitEditor = page.getByRole("dialog", { name: "Edit visit" });
  const groupPath = visitEditor.getByLabel("Group path");
  await groupPath.selectOption({ label: "Exploring Lisbon · Outdoors" });
  await visitEditor.getByRole("button", { name: "Save changes" }).click();

  const arts = day.getByRole("group", { name: "Arts", exact: true });
  const outdoors = day.getByRole("group", { name: "Outdoors", exact: true });
  const pathPicker = day.getByLabel("Path for Exploring Lisbon");
  await expect(walk.and(outdoors.getByRole("button"))).toBeVisible();
  await pathPicker.selectOption({ label: "Arts" });
  await expect(museum.and(arts.getByRole("button"))).toBeVisible();
  await expect(walk).toHaveCount(0);
  await expect(museum).not.toHaveAccessibleName(/Time conflict/);
  await pathPicker.selectOption({ label: "Outdoors" });
  await expect(walk.and(outdoors.getByRole("button"))).toBeVisible();
  await expect(museum).toHaveCount(0);
  await expect(walk).not.toHaveAccessibleName(/Time conflict/);
  await expect(lunch).toBeVisible();

  const splitWindow = day.getByRole("group", { name: "Exploring Lisbon" });
  const splitHeader = splitWindow.getByRole("button", {
    name: "Edit split Exploring Lisbon",
  });
  const resize = splitWindow.getByRole("button", {
    name: "Resize split Exploring Lisbon",
  });
  await expect(page.getByText("Split paths", { exact: true })).toHaveCount(0);
  await expect(splitHeader).toHaveText("Exploring Lisbon");
  await expect(splitHeader).toHaveAccessibleDescription("10:00–11:00 AM");
  await resize.scrollIntoViewIfNeeded();
  const stack = (await splitWindow.boundingBox())!;
  const ten = (await page.locator(".ag-tick").getByText("10 AM", { exact: true }).boundingBox())!;
  const eleven = (await page.locator(".ag-tick").getByText("11 AM", { exact: true }).boundingBox())!;
  expect(Math.abs(stack.y - ten.y)).toBeLessThan(1);
  expect(Math.abs(stack.y + stack.height - eleven.y)).toBeLessThan(1);
  const grip = (await resize.boundingBox())!;
  const x = grip.x + grip.width / 2;
  const y = grip.y + grip.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + ten.height / 2, { steps: 6 });
  await expect(splitHeader).toHaveAccessibleDescription("10:00–11:30 AM");
  await page.mouse.up();
  await expect(splitHeader).toHaveAccessibleDescription("10:00–11:30 AM");

  const itineraryView = page.getByLabel("Itinerary view");
  const selectedView = itineraryView.locator("option:checked");
  await expect(selectedView).toHaveText("Whole group");
  await itineraryView.selectOption({ label: "Maya" });
  await expect(museum).toBeVisible();
  await expect(walk).toHaveCount(0);
  await expect(lunch).toBeVisible();

  await resize.press("ArrowUp");
  await expect(splitHeader).toHaveAccessibleDescription("10:00–11:15 AM");
  await resize.press("ArrowUp");
  await expect(splitHeader).toHaveAccessibleDescription("10:00–11:00 AM");
  await resize.press("ArrowUp");
  await expect(splitHeader).toHaveAccessibleDescription("10:00–11:00 AM");
  await itineraryView.selectOption({ label: "Jonah" });
  await expect(museum).toHaveCount(0);
  await expect(walk).toBeVisible();
  await expect(lunch).toBeVisible();

  await page.reload();
  await expect(selectedView).toHaveText("Jonah");
  await expect(museum).toHaveCount(0);
  await expect(walk).toBeVisible();
  await itineraryView.selectOption({ label: "Whole group" });
  await splitHeader.getByText("Exploring Lisbon", { exact: true }).click();
  const editSplit = page.getByRole("dialog", { name: "Edit group split" });
  await expect(editSplit.getByLabel("End time")).toHaveValue("11:00");
  const mayaPath = editSplit.getByLabel("Path for Maya");
  await expect(mayaPath.locator("option:checked")).toHaveText("Arts");
  await expect(
    editSplit.getByLabel("Path for Riverside walk").locator("option:checked"),
  ).toHaveText("Outdoors");
  await editSplit.getByLabel("Split name").fill("Lisbon morning");
  await mayaPath.selectOption({ label: "Outdoors" });
  await editSplit.getByRole("button", { name: "Save split" }).click();
  await itineraryView.selectOption({ label: "Maya" });
  await expect(museum).toHaveCount(0);
  await expect(walk).toBeVisible();
  await expect(lunch).toBeVisible();

  await itineraryView.selectOption({ label: "Whole group" });
  const splitButton = page.getByRole("button", {
    name: "Edit split Lisbon morning",
    exact: true,
  });
  await splitButton.click();
  await editSplit.getByRole("button", { name: "Delete split" }).click();
  await page.getByRole("button", { name: "Confirm deletion" }).click();
  await expect(splitButton).toHaveCount(0);
  await expect(museum).toHaveAccessibleName(/Time conflict/);
  await expect(walk).toHaveAccessibleName(/Time conflict/);
  await expect(lunch).toBeVisible();
  await itineraryView.selectOption({ label: "Maya" });
  await expect(museum).toBeVisible();
  await expect(walk).toBeVisible();
  await expect(lunch).toBeVisible();
});

test("moves a split with its visits and removes a path without losing the visit", async ({
  page,
}) => {
  const secondDay = "2027-05-06";
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await createTrip(page);
  await addVisit(page, "Tile museum", "10:15", "10:45");
  await addVisit(page, "Lunch together", "11:30", "12:30");
  const oldDay = page.locator(`[data-ag-day="${firstDay}"]`);
  await oldDay.getByRole("button", { name: /^Tile museum,/ }).click();
  const visitEditor = page.getByRole("dialog", { name: "Edit visit" });
  await visitEditor.getByText("Booking details", { exact: true }).click();
  await visitEditor.getByLabel("Booked", { exact: true }).check();
  await visitEditor.getByRole("button", { name: "Save changes" }).click();

  const createSplit = await openNewSplit(page);
  await createSplit.getByRole("button", { name: "Add path" }).click();
  await createSplit.getByLabel("Path 3 name").fill("Markets");
  await createSplit
    .getByLabel("Path for Tile museum")
    .selectOption({ label: "Arts" });
  await createSplit.getByRole("button", { name: "Save split" }).click();
  await expect(createSplit).toHaveCount(0);

  const moveButton = oldDay
    .getByRole("group", { name: "Exploring Lisbon" })
    .getByRole("button", { name: "Move split Exploring Lisbon" });
  await expect(moveButton).toHaveText("Move");
  await moveButton.focus();
  await page.keyboard.press("Enter");
  const moveDialog = page.getByRole("dialog", { name: "Move split" });
  await expect(
    moveDialog.getByText("1 visit moves with the split."),
  ).toBeVisible();
  await expect(moveDialog.getByText(/1 visit has a booking/)).toBeVisible();
  await moveDialog.getByLabel("Date", { exact: true }).fill(secondDay);
  await moveDialog.getByLabel("Start time").fill("14:00");
  await moveDialog.getByRole("button", { name: "Move split" }).click();
  await expect(moveDialog).toHaveCount(0);

  const newDay = page.locator(`[data-ag-day="${secondDay}"]`);
  const window = newDay.getByRole("group", { name: "Exploring Lisbon" });
  const museum = newDay.getByRole("button", { name: /^Tile museum,/ });
  await expect(
    window
      .getByRole("group", { name: "Arts" })
      .getByRole("button", { name: /^Tile museum,/ }),
  ).toBeVisible();
  await expect(oldDay.getByRole("button", { name: /^Tile museum,/ })).toHaveCount(
    0,
  );
  await expect(
    oldDay.getByRole("button", { name: /^Lunch together,/ }),
  ).toBeVisible();

  const editButton = page.getByRole("button", {
    name: "Edit split Exploring Lisbon",
  });
  const editDialog = page.getByRole("dialog", { name: "Edit group split" });
  await editButton.click();
  await expect(editDialog.getByLabel("Start time")).toHaveValue("14:00");
  await expect(editDialog.getByLabel("End time")).toHaveValue("15:00");
  await expect(editDialog.getByText("2:15 PM–2:45 PM")).toBeVisible();
  await editDialog.getByRole("button", { name: "Move left: Markets" }).click();
  await expect(editDialog.getByLabel("Path 2 name")).toHaveValue("Markets");
  await editDialog.getByRole("button", { name: "Remove path: Arts" }).click();
  await expect(editDialog.getByRole("heading", { name: "Remove Arts?" })).toBeVisible();
  await editDialog.getByRole("button", { name: "Confirm removal" }).click();
  await expect(
    editDialog.getByRole("button", { name: "Remove path: Markets" }),
  ).toBeDisabled();
  await expect(editDialog.getByRole("button", { name: "Delete split" })).toBeVisible();
  await expect(
    editDialog.getByLabel("Path for Tile museum").locator("option:checked"),
  ).toHaveText("Whole group");
  await editDialog.getByRole("button", { name: "Save split" }).click();
  await expect(editDialog).toHaveCount(0);

  await page.reload();
  await expect(window.getByRole("group")).toHaveCount(1);
  await expect(window.getByRole("group", { name: "Markets" })).toBeVisible();
  const picker = window.getByLabel("Path for Exploring Lisbon");
  await picker.selectOption({ label: "Outdoors" });
  await expect(window.getByRole("group", { name: "Outdoors" })).toBeVisible();
  await expect(window.getByRole("group", { name: "Markets" })).toHaveCount(0);
  await expect(window.getByRole("button", { name: /^Tile museum,/ })).toHaveCount(
    0,
  );
  await museum.click();
  await expect(
    visitEditor.getByText("Starts · May 5 · 10:15 AM · Europe/Lisbon"),
  ).toBeVisible();
});

test("drags a saved activity into a path and moves the visit to another path", async ({
  page,
  hasTouch,
}) => {
  test.skip(hasTouch, "Native HTML drag and drop requires a pointer.");
  await page.goto("/");
  await createTrip(page);
  const splitEditor = await openNewSplit(page);
  await splitEditor.getByRole("button", { name: "Save split" }).click();
  await expect(splitEditor).toHaveCount(0);

  await page.getByRole("button", { name: "Add activity with details" }).click();
  await page.getByLabel("Activity name").fill("Tile museum");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByRole("button", { name: "Close panel" }).click();

  const savedActivity = page
    .locator("aside .idea-card")
    .and(page.getByRole("button", { name: /Tile museum/ }));
  const splitWindow = page.getByRole("group", { name: "Exploring Lisbon" });
  const arts = splitWindow.getByRole("group", { name: "Arts", exact: true });
  const outdoors = splitWindow.getByRole("group", {
    name: "Outdoors",
    exact: true,
  });
  const visitName = /^Tile museum,/;
  const artsVisit = arts.getByRole("button", { name: visitName });
  const outdoorsVisit = outdoors.getByRole("button", { name: visitName });

  async function startDrag(source: Locator) {
    await source.hover();
    const origin = (await source.boundingBox())!;
    await page.mouse.down();
    await page.mouse.move(
      origin.x + origin.width / 2 + 8,
      origin.y + origin.height / 2,
      { steps: 4 },
    );
  }

  async function dragOver(target: Locator) {
    const bounds = (await target.boundingBox())!;
    const x = bounds.x + bounds.width / 2;
    const y = bounds.y + bounds.height / 2;
    await page.mouse.move(x, y, { steps: 12 });
    await page.mouse.move(x + 1, y);
  }

  await arts.scrollIntoViewIfNeeded();
  await startDrag(savedActivity);
  await dragOver(arts);
  await expect(splitWindow.locator(".ag-split-surface")).toHaveClass(/ag-path-drop/);
  await page.mouse.up();
  await expect(artsVisit).toBeVisible();
  const visitCard = "xpath=ancestor::*[@data-ag-entry][1]";
  const visitId = await artsVisit
    .locator(visitCard)
    .getAttribute("data-ag-entry");
  expect(visitId).toBeTruthy();

  await startDrag(artsVisit);
  await dragOver(splitWindow.getByLabel("Path for Exploring Lisbon"));
  const destination = splitWindow
    .getByRole("group", { name: "Drop on a path" })
    .getByRole("button", { name: "Outdoors" });
  await expect(destination).toBeVisible();
  await dragOver(destination);
  await expect(destination).toHaveClass(/ag-path-drop/);
  await page.mouse.up();
  await expect(artsVisit).toHaveCount(0);
  await expect(outdoorsVisit).toBeVisible();
  await expect(outdoorsVisit.locator(visitCard)).toHaveAttribute(
    "data-ag-entry",
    visitId!,
  );
  await page.locator("aside summary").filter({ hasText: /^Planned/ }).click();
  await expect(savedActivity).toBeVisible();

  await page.reload();
  await expect(outdoorsVisit).toBeVisible();
  await expect(artsVisit).toHaveCount(0);
  await expect(outdoorsVisit.locator(visitCard)).toHaveAttribute(
    "data-ag-entry",
    visitId!,
  );
});
