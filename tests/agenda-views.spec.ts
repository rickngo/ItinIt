import { expect, type Page } from "@playwright/test";
import { newActivity, open, test, clickDay, viewer, viewAs } from "./app";
import { makeRange, newRow, ticketEndpoint, validateTrip } from "../lib/model";
import { sampleTrip } from "../lib/sampleTrip";

test.use({ reducedMotion: "reduce" });
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const day = (page: Page, date = "2027-04-05") => page.locator(`[data-ag-day="${date}"]`);
const visit = (page: Page, name: string) => page.locator(".ag-event").filter({ hasText: name });
const grid = (page: Page) => page.getByLabel("Scroll through trip days and hours");

async function openSettings(page: Page) {
  if (!(await page.locator("#view-settings").isVisible())) await button(page, "View settings").click();
}

test("keeps the horizontal position when dropping a Library activity or moving its visit", async ({
  page,
}) => {
  await open(page);
  const board = grid(page);
  await expect(button(page, "Next day")).toBeEnabled();
  await board.evaluate((el) => {
    el.scrollLeft = 45;
  });
  const position = await board.evaluate((el) => el.scrollLeft);
  expect(position).toBe(45);
  const frame = () =>
    board.evaluate((el) => {
      const { x, y, width, height } = el.getBoundingClientRect();
      return { x, y, width, height };
    });
  const initialFrame = await frame();

  const name = "Kyoto Railway Museum";
  const source = page.locator("aside .idea-card").filter({ hasText: name });
  await source.dragTo(day(page, "2027-04-06"), {
    sourcePosition: { x: 10, y: 6 },
    targetPosition: { x: 95, y: 22 },
  });
  const scheduled = day(page, "2027-04-06").locator(".ag-event").filter({ hasText: name });
  await expect(scheduled).toBeVisible();
  expect(await board.evaluate((el) => el.scrollLeft)).toBe(position);
  expect(await frame()).toEqual(initialFrame);
  const feedback = page.locator(".saved-feedback");
  await expect(feedback).toContainText(/Kyoto Railway Museum.*Apr 6/);

  // Hold the save so the pending layout is visible even on fast devices.
  const addButton = page.locator('[data-ag-header="2027-04-08"] .ag-add');
  const banner = () => page.locator(".trip-art").boundingBox();
  const initialBanner = await banner();
  await addButton.evaluate((el) => el.setAttribute("data-test-original", ""));
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(
    "**/api/trips",
    async (route) => {
      await held;
      await route.continue();
    },
    { times: 1 },
  );
  try {
    await scheduled.dragTo(day(page, "2027-04-08"), {
      sourcePosition: { x: 12, y: 8 },
      targetPosition: { x: 95, y: 22 },
    });
    // The visit is in its new place while the save is still on its way.
    await expect(page.locator(".save-state")).toContainText("Saving…");
    await expect(day(page, "2027-04-08").locator(".ag-event").filter({ hasText: name })).toBeVisible();
    await expect(scheduled).toHaveCount(0);
    await expect(addButton).toHaveAttribute("data-test-original", "");
    expect(await frame()).toEqual(initialFrame);
    expect(await banner()).toEqual(initialBanner);
  } finally {
    release();
  }
  await expect(day(page, "2027-04-08").locator(".ag-event").filter({ hasText: name })).toBeVisible();
  await expect(scheduled).toHaveCount(0);
  await expect(feedback).toContainText(/Kyoto Railway Museum.*Apr 8/);
  expect(await board.evaluate((el) => el.scrollLeft)).toBe(position);
  expect(await frame()).toEqual(initialFrame);
  await page.reload();
  await expect(day(page, "2027-04-08").locator(".ag-event").filter({ hasText: name })).toBeVisible();
});

test("pans toward either edge during a drag and speeds up closer to the edge", async ({ page }) => {
  await open(page, { ...sampleTrip, endDate: "2027-04-14" });
  const board = grid(page);
  await expect(button(page, "Next day")).toBeEnabled();
  const scrollLeft = () => board.evaluate((el) => el.scrollLeft);
  const { left, right } = await board.evaluate((el) => ({
    left: el.getBoundingClientRect().left + el.querySelector(".ag-pager")!.clientWidth,
    right: el.getBoundingClientRect().left + el.clientWidth,
  }));
  const source = (await page
    .locator("aside .idea-card")
    .filter({ hasText: "Kyoto Railway Museum" })
    .boundingBox())!;
  const y = (await day(page).boundingBox())!.y + 25;
  const aim = async (x: number) => {
    await page.mouse.move(x, y, { steps: 4 });
    await page.mouse.move(x + 1, y);
  };
  const travel = async (x: number) => {
    await aim(x);
    const before = await scrollLeft();
    await page.waitForTimeout(240);
    return (await scrollLeft()) - before;
  };

  await page.mouse.move(source.x + 10, source.y + 6);
  await page.mouse.down();
  await page.mouse.move(source.x + 25, source.y + 6, { steps: 3 });
  const slower = await travel(right - 59);
  const faster = await travel(right - 20);
  expect(slower).toBeGreaterThan(5);
  expect(faster).toBeGreaterThan(slower * 2);
  expect(await travel(left + 30)).toBeLessThan(-15);
  expect(await travel((left + right) / 2)).toBe(0);

  await aim(right - 20);
  await expect(button(page, "Next day")).toBeDisabled({ timeout: 8000 });
  await aim(right - 21);
  const beforeDrop = await scrollLeft();
  await page.mouse.up();
  await expect(
    day(page, "2027-04-14").locator(".ag-event").filter({ hasText: "Kyoto Railway Museum" }),
  ).toBeVisible();
  expect(Math.abs((await scrollLeft()) - beforeDrop)).toBeLessThanOrEqual(4);
});

test("keeps the date, stay and time axis pinned and restores independent zoom and view settings", async ({
  page,
}) => {
  await open(page);
  const days = page.getByLabel("Visible days");
  const zoom = page.getByLabel("Grid zoom");
  await expect(days).toHaveValue("Auto");
  await openSettings(page);
  await expect(zoom).toHaveValue("Comfortable");
  const first = day(page);
  const initial = (await first.boundingBox())!;
  await days.selectOption("3");
  expect((await first.boundingBox())!.width).toBeGreaterThan(initial.width);
  expect((await first.boundingBox())!.height).toEqual(initial.height);
  await button(page, "Next day").click();
  await expect(page.locator('[data-ag-header="2027-04-06"]')).toHaveAttribute("data-working", "true");
  const date = page.locator('[data-ag-header="2027-04-06"]');
  const stay = page.locator('[data-ag-overnight="2027-04-06"]');
  const [a, b] = await Promise.all([date.boundingBox(), stay.boundingBox()]);
  await openSettings(page);
  await zoom.selectOption("Detailed");
  await grid(page).evaluate((el) => (el.scrollTop = 390));
  await expect(page.locator(".ag-tick").getByText("2 PM", { exact: true })).toBeInViewport();
  expect((await date.boundingBox())!.y).toEqual(a!.y);
  expect((await stay.boundingBox())!.y).toEqual(b!.y);
  expect((await day(page, "2027-04-06").boundingBox())!.width).toBeCloseTo(a!.width, 0);
  await button(page, "List").press("Enter");
  await openSettings(page);
  await expect(zoom).toHaveCount(0);
  await expect(date).toBeInViewport();
  await button(page, "Grid").press("Enter");
  await expect.poll(() => grid(page).evaluate((el) => el.scrollTop)).toBe(390);
  await openSettings(page);
  await zoom.selectOption("Fit day");
  await expect.poll(() => grid(page).evaluate((el) => el.scrollHeight - el.clientHeight)).toBeLessThan(2);
  await button(page, "Anytime").click();
  await expect(button(page, "Anytime")).toHaveAttribute("aria-expanded", "false");
  await button(page, "Focus mode").click();
  await expect(page.locator("#planning-sidebar")).toBeHidden();
  await expect(page.locator(".ag-resize,.ag-add,.ag-add-gap")).toHaveCount(0);
  await expect(page.locator(".ag-event[draggable=true]")).toHaveCount(0);
  await expect(stay).toContainText("Hana House");
  await button(page, "Exit focus mode").click();
  await expect(page.locator("#planning-sidebar")).toBeVisible();
  await page.reload();
  await expect(days).toHaveValue("3");
  await openSettings(page);
  await expect(zoom).toHaveValue("Fit day");
  await expect(button(page, "Anytime")).toHaveAttribute("aria-expanded", "false");
  await expect(date).toBeInViewport();
});

test("previews personal card fields, keeps the booking mark, and remembers the style across trips", async ({
  page,
}) => {
  await open(page);
  const card = visit(page, "Pottery studio visit");
  await expect(card.locator(".lucide-brush")).toBeVisible();
  await expect(card.locator(".ag-event-time")).toHaveText("2:00–3:30 PM");
  await expect(card).toHaveAttribute("data-style", "Essentials");
  await openSettings(page);
  await button(page, "Card style").click();
  await button(page, "Outline").click();
  await button(page, "Cancel").click();
  await expect(card).toHaveAttribute("data-style", "Essentials");
  await openSettings(page);
  await button(page, "Card style").click();
  await button(page, "Custom").click();
  for (const label of [
    "Activity icon",
    "Time range",
    "Duration",
    "Category name",
    "Region",
    "Traveler interest",
  ])
    await page.getByRole("checkbox", { name: label }).click();
  const sample = button(page, "Custom");
  await expect(sample).toContainText(/1h 30m.*Activity.*Gion.*You/);
  await expect(sample).not.toContainText("Booked");
  await expect(sample.getByRole("img", { name: "Booked" })).toBeVisible();
  await button(page, "Apply").click();
  await expect(card).toContainText(/1h 30m.*Activity.*Higashiyama/);
  await expect(card.locator(".ag-marks svg")).toBeVisible();
  await expect(card.locator(".ag-event-title")).toHaveAccessibleName(/2:00–3:30 PM.*Booked/);
  await expect(card.locator(".lucide-brush")).toHaveCount(0);
  await openSettings(page);
  await page.getByLabel("Visible days").selectOption("1");
  await page.keyboard.press("Escape");
  await button(page, "List").click();
  await button(page, sampleTrip.title + " · My trips").click();
  const dialog = page.getByRole("dialog");
  await button(page, "Create trip").click();
  await dialog.getByLabel("Trip name").fill("Porto weekend");
  await dialog.getByLabel("Destination", { exact: true }).fill("Porto");
  await dialog.getByLabel("Start date").fill("2027-06-07");
  await dialog.getByLabel("End date").fill("2027-06-09");
  await dialog.getByLabel("Destination time zone").fill("Europe/Lisbon");
  await dialog.getByRole("button", { name: "Create trip" }).click();
  await expect(page.getByRole("heading", { name: "Porto weekend" })).toBeVisible();
  await expect(page.getByLabel("Visible days")).toHaveValue("Auto");
  await expect(button(page, "Grid")).toHaveAttribute("aria-pressed", "true");
  await openSettings(page);
  await button(page, "Card style").click();
  await expect(sample).toHaveAttribute("aria-pressed", "true");
  await sample.press("Escape");
  await button(page, "Porto weekend · My trips").click();
  await dialog.getByRole("button", { name: /Kyoto in Spring/ }).click();
  await page.reload();
  await expect(button(page, "List")).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByLabel("Visible days")).toHaveValue("1");
  await expect(card).toHaveAttribute("data-style", "Custom");
});

test("selects a gap by keyboard and proposes an editable transport route between visits", async ({
  page,
}) => {
  await open(page);
  const gap = button(page, "Choose activity on 2027-04-05 at 11:30 AM · 1h gap");
  await gap.focus();
  await expect(gap.getByText("Choose activity")).toHaveCSS("opacity", "1");
  await gap.press("Enter");
  await expect(page.getByLabel("Search saved activities")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByLabel("Search saved activities")).toHaveCount(0);
  await expect(gap).toBeFocused();
  await button(page, "New activity on 2027-04-05 at 11:30 AM").press("Enter");
  await expect(page.getByLabel("Start time")).toHaveValue("11:30");
  await button(page, "Cancel").click();
  await button(page, "List").click();
  await expect(gap).toHaveText("1h gap");
  await expect(day(page)).toContainText("Free from ");
  await expect(day(page)).toContainText("Walk through Gion");
  await button(page, "Add transport on 2027-04-05 at 11:30 AM").press("Enter");
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("Departure time", { exact: true })).toHaveValue("11:30");
  await expect(dialog.getByLabel("From", { exact: true })).toHaveValue("Higashiyama");
  await expect(dialog.getByLabel("To", { exact: true })).toHaveValue("Downtown Kyoto");
  await dialog.getByLabel("Transport mode").selectOption({ label: "Walk" });
  await dialog.getByLabel("To", { exact: true }).fill("Market entrance");
  await dialog.getByLabel("Duration (min)").fill("50");
  await dialog.getByRole("button", { name: "Add transport", exact: true }).click();
  await expect(day(page)).toContainText("Market entrance");
  const separator = day(page).locator(".ag-gap[data-short=true]");
  await expect(separator).toHaveCount(1);
  await expect(separator.locator(".ag-add-gap")).toHaveAccessibleName(/10m gap/);
  await page.reload();
  await expect(day(page)).toContainText("Market entrance");
  await button(page, "Grid").click();
  await expect(day(page)).toContainText("Market entrance");
});

test("includes early trains and late-night visits in both views even outside custom planning hours", async ({
  page,
}) => {
  await open(page);
  await openSettings(page);
  const hours = page.getByRole("group", { name: "Planning hours" });
  await expect(hours.getByLabel("Start")).toHaveValue("07:00");
  await expect(hours.getByLabel("End")).toHaveValue("00:00");
  await hours.getByLabel("Start").selectOption("09:00");
  await expect(hours.getByLabel("End").getByRole("option").first()).toHaveText("9:30 AM");
  await hours.getByLabel("End").selectOption("20:00");
  await page.keyboard.press("Escape");
  await expect(page.locator(".ag-tick").first()).toHaveText("8 AM");
  await expect(page.locator(".ag-tick").last()).toHaveText("7 PM");
  await button(page, "Add transport").click();
  const form = page.getByRole("dialog");
  await form.getByLabel("Transport mode").selectOption({ label: "Train" });
  await form.getByLabel("From", { exact: true }).fill("Kyoto");
  await form.getByLabel("To", { exact: true }).fill("Nara");
  await form.getByLabel("Departure time", { exact: true }).fill("05:00");
  await form.getByLabel("Arrival time", { exact: true }).fill("06:00");
  await form.getByRole("button", { name: "Add transport", exact: true }).click();
  await newActivity(page, "2027-04-05");
  await button(page, "More options").click();
  const long = "Midnight lantern walk along the river with a local guide";
  await form.getByLabel("Name", { exact: true }).fill(long);
  await button(page, "Timed").click();
  await form.getByLabel("Start time").fill("00:30");
  await form.getByLabel("End time").fill("00:45");
  await form.getByLabel("Starts after midnight").check();
  await button(page, "Add to itinerary").click();
  const late = visit(page, long);
  await expect(late).toBeInViewport();
  await expect(late.locator(".ag-event-title")).toHaveAccessibleName(/12:30 AM \+1.*12:45 AM \+1/);
  await clickDay(page, "2027-04-05");
  await expect(page.locator(".day-places:popover-open")).toContainText(/12:30 AM \+1.*Midnight lantern/);
  await page.keyboard.press("Escape");
  await expect(page.locator(".ag-tick").first()).toHaveText("5 AM");
  await button(page, "List").click();
  await expect(day(page)).toContainText("Kyoto → Nara");
  await expect(late.locator(".ag-event-time")).toBeVisible();
  await expect(day(page, "2027-04-06")).not.toContainText(long);
  await expect(page.locator('[data-ag-overnight="2027-04-05"]')).toContainText("Hana House");
  await page.reload();
  await button(page, "Grid").click();
  await expect(page.locator(".ag-tick").last()).toContainText("+1 day");
  await expect(day(page)).toContainText(long);
});

test("previews overlaps during real resizing, keeps an intentional conflict and protects a booking", async ({
  page,
}) => {
  await open(page);
  const coffee = visit(page, "Morning coffee");
  const handle = button(page, "Resize Morning coffee");
  await openSettings(page);
  await page.getByLabel("Grid zoom").selectOption("Compact");
  await page.keyboard.press("Escape");
  const hour = (await page.locator(".ag-tick").first().boundingBox())!.height;
  const grip = (await handle.boundingBox())!;
  await page.mouse.move(grip.x + 10, grip.y + 3);
  await page.mouse.down();
  await page.mouse.move(grip.x + 10, grip.y + 3 + hour * 1.25, { steps: 8 });
  await expect(page.locator(".ag-feedback")).toHaveText(/8:00–10:15 AM.*Kiyomizu-dera.*15m/);
  await page.mouse.up();
  await button(page, "Keep overlap").click();
  await expect(coffee.locator(".ag-event-title")).toHaveAccessibleName(/10:15 AM.*Time conflict/);
  const first = (await coffee.boundingBox())!;
  const second = (await visit(page, "Kiyomizu-dera").boundingBox())!;
  expect(first.x + first.width).toBeLessThanOrEqual(second.x);
  await button(page, "Resize Pottery studio visit").press("ArrowDown");
  const review = page.getByRole("dialog", { name: "Move a booked visit?" });
  await expect(review).toContainText(/Reserved for.*3:30 PM.*New plan.*3:45 PM/);
  await review.getByRole("button", { name: "Cancel" }).click();
  await page.reload();
  await expect(coffee.locator(".ag-event-title")).toHaveAccessibleName(/10:15 AM.*Time conflict/);
  await expect(visit(page, "Pottery studio visit")).toContainText("3:30 PM");
  await handle.press("ArrowUp");
  await expect(coffee.locator(".ag-event-title")).toHaveAccessibleName(/10:00 AM/);
  await expect(coffee.locator(".ag-event-title")).not.toHaveAccessibleName(/Time conflict/);
});

test("Now uses destination time and never follows the clock while planning", async ({ page }) => {
  await page.clock.install({ time: new Date("2027-04-09T13:32:00Z") });
  await open(page);
  await openSettings(page);
  await page.getByLabel("Visible days").selectOption("1");
  await page.keyboard.press("Escape");
  const current = day(page, "2027-04-09").locator(".ag-now");
  await expect(current).toHaveText("Now · 10:32 PM");
  await expect(day(page)).toBeInViewport();
  await current.scrollIntoViewIfNeeded();
  await expect(current).toBeInViewport();
  await grid(page).evaluate((el) => (el.scrollTop = 120));
  await page.clock.fastForward(60000);
  await expect(current).toHaveText("Now · 10:33 PM");
  expect(await grid(page).evaluate((el) => el.scrollTop)).toBe(120);
  await button(page, "List").click();
  await expect(current).toBeVisible();
});

test("keeps small Fit day openings clickable and Now clear of a booked activity", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.clock.install({ time: new Date("2027-04-07T05:24:00Z") });
  await open(page);
  await openSettings(page);
  await page.getByLabel("Visible days").selectOption("7");
  await page.keyboard.press("Escape");
  await openSettings(page);
  await page.getByLabel("Grid zoom").selectOption("Fit day");
  await page.keyboard.press("Escape");
  const opening = button(page, "Choose activity on 2027-04-06 at 9:30 AM · 30m gap");
  const box = (await opening.boundingBox())!;
  expect(box.height).toBeLessThan(24);
  await opening.hover();
  expect((await opening.boundingBox())!.height).toBe(box.height);
  await opening.click({ position: { x: 32, y: box.height - 1 } });
  await expect(page.getByRole("group", { name: /^Choose activity for .* at 9:30 AM$/ })).toBeVisible();
  await page.keyboard.press("Escape");
  const train = visit(page, "Train to the airport");
  await expect(train.locator(".ag-leg-times")).toBeVisible();
  expect(
    await train
      .locator(".ag-leg-times")
      .evaluate(
        (e) =>
          e.scrollWidth <= e.clientWidth &&
          e.getBoundingClientRect().bottom <= e.closest("article")!.getBoundingClientRect().bottom,
      ),
  ).toBe(true);
  const current = day(page, "2027-04-07").locator(".ag-now");
  await expect(page.locator(".ag-today-clock")).toHaveText("Today · 2:24 PM");
  await expect(current.locator("span")).toHaveClass("ag-sr");
  await expect(visit(page, "Pottery studio visit").getByRole("img", { name: "Booked" })).toBeVisible();
  await expect(page.locator('[data-ag-overnight="2027-04-06"] button')).toHaveAccessibleDescription(
    /Tuesday.*April 6.*Booked/,
  );
  await button(page, "List").click();
  await expect(day(page, "2027-04-07").locator(".ag-now + article")).toContainText("Pottery studio visit");
  await expect(train.locator(".ag-leg-endpoints")).toHaveCount(0);
  await expect(train.locator("button")).toHaveAccessibleName(/Tokyo time/);
  await button(page, "Focus mode").click();
  await expect(page.locator('[data-ag-overnight="2027-04-10"]')).toContainText(
    /Check out.*Hana House.*April 10.*Booked/,
  );
});

test("keeps a failed card preference in the session and retries the same selection", async ({ page }) => {
  await page.addInitScript(() => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key.startsWith("itinit.cards.")) {
        Storage.prototype.setItem = set;
        throw new DOMException("Storage full", "QuotaExceededError");
      }
      return set.call(this, key, value);
    };
  });
  await open(page);
  await openSettings(page);
  await button(page, "Card style").click();
  await button(page, "Outline").click();
  await button(page, "Apply").click();
  await expect(page.getByRole("alert").filter({ hasText: "card style" })).toContainText(
    "card style changed for this session",
  );
  const card = visit(page, "Morning coffee");
  await expect(card).toHaveAttribute("data-style", "Outline");
  await button(page, "Retry").click();
  await expect(page.getByText("card style changed", { exact: false })).toHaveCount(0);
  await page.reload();
  await expect(card).toHaveAttribute("data-style", "Outline");
});

test("reviews a booked stay before moving its nights and preserves the booking on reload", async ({
  page,
}) => {
  await open(page);
  const first = page.locator('[data-ag-overnight="2027-04-05"]');
  const next = page.locator('[data-ag-overnight="2027-04-06"]');
  const checkIn = first.getByRole("button", { name: "Check in Hana House" });
  const review = page.getByRole("dialog", { name: "Change a booked stay?" });
  await checkIn.dragTo(next);
  await expect(review).toContainText(/Hana House.*Current plan.*Apr 5.*Apr 10.*New plan.*Apr 6.*Apr 11/);
  await review.getByRole("button", { name: "Cancel" }).click();
  await expect(checkIn).toBeVisible();
  await checkIn.dragTo(next);
  await review.getByRole("button", { name: "Confirm move" }).click();
  await expect(first.getByRole("button", { name: "Add stay" })).toBeVisible();
  await page.reload();
  await expect(next.getByRole("button", { name: "Check in Hana House" })).toHaveAccessibleDescription(
    /Check booking · Booked for Apr 5 – Apr 10/,
  );
  await next.getByRole("button", { name: "Check in Hana House" }).click();
  await expect(page.getByRole("dialog").getByLabel("Checkout")).toHaveValue("2027-04-11");
});

test("free time offers saved activities by region and plans the chosen one there", async ({ page }) => {
  await open(page);
  const gap = button(page, "Choose activity on 2027-04-05 at 11:30 AM · 1h gap");
  await gap.press("Enter");
  const choices = page.getByRole("group", { name: /^Choose activity for .* at 11:30 AM$/ });
  await expect(choices.getByRole("heading").first()).toHaveText("Higashiyama");
  await expect(choices.getByRole("heading").last()).toHaveText("Reusable");
  const saved = choices.getByRole("button").first();
  const name = (await saved.innerText()).trim();
  await choices.getByLabel("Search saved activities").fill(name);
  // The match, then New activity.
  await expect(choices.getByRole("button")).toHaveCount(2);
  const top = await grid(page).evaluate((el) => el.scrollTop);
  await choices.getByRole("button").first().click();
  await expect(choices).toHaveCount(0);
  await expect(day(page).locator(".ag-event", { hasText: name }).first()).toContainText("11:30");
  expect(await grid(page).evaluate((el) => el.scrollTop)).toBe(top);
});

test("the plus on a day adds a saved activity to Anytime and closes its window again", async ({ page }) => {
  await open(page);
  const add = button(page, "Add an activity on 2027-04-06");
  const choices = page.getByRole("group", { name: /^Choose activity for/ });
  await add.click();
  await expect(choices.getByRole("heading").first()).toHaveText("Arashiyama");
  await add.click();
  await expect(choices).toHaveCount(0);
  await add.click();
  await choices.getByRole("button", { name: "Evening on the Kamo River" }).click();
  await expect(page.locator(".ag-anytime .ag-strip-cell").nth(1)).toContainText("Evening on the Kamo River");
});

test("free time shows its length at the left and its action in the middle", async ({ page }) => {
  await open(page);
  const gap = button(page, "Choose activity on 2027-04-05 at 11:30 AM · 1h gap");
  await gap.hover();
  const space = (await page.locator(".ag-gap", { has: gap }).boundingBox())!;
  const length = (await gap.getByText("1h", { exact: true }).boundingBox())!;
  const words = (await gap.getByText("Choose activity").boundingBox())!;
  expect(length.x - space.x).toBeLessThan(2);
  expect(Math.abs(words.x + words.width / 2 - (space.x + space.width / 2))).toBeLessThan(1);
});

test("collapsed Anytime names the first plan and counts the rest", async ({ page }) => {
  await open(page);
  const cell = page.locator(".ag-anytime .ag-strip-cell").first();
  for (const name of ["Morning coffee", "Walk through Gion"]) await visit(page, name).dragTo(cell);
  const names = cell.locator(".ag-chip");
  const total = await names.count();
  expect(total).toBeGreaterThan(1);
  await button(page, "Anytime").click();
  await expect(names).toHaveCount(1);
  await cell.getByRole("button", { name: `Show ${total - 1} more on` }).click();
  await expect(names).toHaveCount(total);
});

test("marks only the Anytime cell a visit is dragged over", async ({ page }) => {
  await open(page);
  const cells = page.locator(".ag-anytime .ag-strip-cell");
  await visit(page, "Morning coffee").hover();
  await page.mouse.down();
  await cells.nth(1).hover();
  await cells.nth(1).hover();
  await expect(cells.nth(1)).toHaveAttribute("data-drop", "true");
  const fill = await cells.nth(1).evaluate((el) => getComputedStyle(el).backgroundColor);
  await expect(page.locator('.ag-strip-cell[data-drop="true"]')).toHaveCount(1);
  await expect(page.locator(".ag-column.ag-over")).toHaveCount(0);
  // A day under the card looks the same.
  for (const y of [20, 30])
    await page
      .locator(".ag-column")
      .nth(1)
      .hover({ position: { x: 20, y } });
  await expect(page.locator(".ag-column.ag-over")).toHaveCSS("background-color", fill);
  await page.mouse.up();
  await expect(page.locator('.ag-strip-cell[data-drop="true"]')).toHaveCount(0);
});

test("moves a visit into collapsed Anytime and reveals the same occurrence", async ({ page }) => {
  await open(page);
  const coffee = visit(page, "Morning coffee");
  const id = await coffee.getAttribute("data-ag-entry");
  await button(page, "Anytime").click();
  await coffee.dragTo(page.locator(".ag-anytime .ag-strip-cell").nth(1));
  await expect(button(page, "Anytime")).toHaveAttribute("aria-expanded", "true");
  const placed = page.locator(".ag-anytime .ag-strip-cell").nth(1).locator(".ag-chip");
  await expect(placed).toHaveAttribute("data-ag-entry", id!);
  await page.reload();
  await expect(placed).toHaveText("Morning coffee");
  await expect(coffee).toHaveCount(0);
});

test.describe("touch agenda", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test("moves a visit in List using the day and time fields", async ({ page }) => {
    await open(page);
    await button(page, "List").tap();
    await day(page)
      .getByRole("button", { name: /^Morning coffee,/ })
      .tap();
    const editor = page.getByRole("dialog");
    await editor.getByLabel("Day", { exact: true }).fill("2027-04-08");
    await editor.getByLabel("Start time").fill("07:00");
    await editor.getByLabel("End time").fill("07:30");
    await button(page, "Save changes").tap();
    await expect(
      day(page, "2027-04-08").getByRole("button", { name: /Morning coffee.*7:00–7:30 AM/ }),
    ).toBeInViewport();
    await page.reload();
    await expect(day(page)).not.toContainText("Morning coffee");
    await expect(day(page, "2027-04-08")).toContainText("Morning coffee");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  });
});

test("drag feedback names the overlap, preserves the saved idea and never rearranges other plans", async ({
  page,
}) => {
  await open(page);
  const source = page.locator("aside .idea-card").filter({ hasText: "Kyoto Railway Museum" });
  const target = day(page, "2027-04-07");
  const original = visit(page, "Pottery studio visit");
  const existingId = await original.getAttribute("data-ag-entry");
  const tick = page.locator(".ag-tick").getByText("2 PM", { exact: true });
  await tick.scrollIntoViewIfNeeded();
  const start = (await source.boundingBox())!;
  const column = (await target.boundingBox())!;
  const clock = (await tick.boundingBox())!;
  await page.mouse.move(start.x + 10, start.y + 8);
  await page.mouse.down();
  await page.mouse.move(start.x + 22, start.y + 8, { steps: 4 });
  await page.mouse.move(column.x + 50, clock.y + 12, { steps: 12 });
  await page.mouse.move(column.x + 51, clock.y + 12);
  await expect(target.locator(".ag-feedback")).toContainText(/2:00–3:00 PM.*Pottery studio visit.*1h/);
  await page.mouse.up();
  await expect(page.getByRole("dialog")).toContainText("Pottery studio visit");
  await button(page, "Keep overlap").click();
  await expect(original).toHaveAttribute("data-ag-entry", existingId!);
  await expect(original).toContainText("2:00–3:30 PM");
  await expect(original.locator(".ag-marks .lucide-badge-check")).toBeVisible();
  expect(await original.locator(".ag-event-time").evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );
  await button(page, "List").click();
  await expect(target.getByRole("button", { name: /^Kyoto Railway Museum,.*Time conflict/ })).toBeVisible();
  await expect(
    target.getByRole("button", { name: /^Pottery studio visit,.*Booked.*Time conflict/ }),
  ).toBeVisible();
  await page
    .locator("aside summary")
    .filter({ hasText: /^Scheduled/ })
    .click();
  await expect(source).toBeVisible();
});

test("keeps a two-week group's choices, short visits, shared plans and connecting clocks in both views", async ({
  page,
}) => {
  const trip = structuredClone(sampleTrip);
  trip.endDate = "2027-04-18";
  const row = (id: string) => newRow(trip, id);
  const range = (a: string, b: string) => makeRange("2027-04-08", a, b, trip.timeZone);
  trip.travelers = ["Bea", "Jo", "Nina", "Tom", "Mai", "Kai"].map((name) => ({ ...row(name), name }));
  trip.activities.push(
    { ...trip.activities[0], ...row("inn"), name: "Bay Inn", kind: "hotel" },
    { ...trip.activities[0], ...row("air"), name: "Flight", kind: "transport", subcategory: "Flight" },
  );
  trip.stays.push({
    ...row("bay"),
    activityId: "inn",
    checkIn: "2027-04-10",
    checkOut: "2027-04-15",
    bookings: [],
  });
  const activity = (name: string) => trip.activities.find((a) => a.name === name)!.id;
  const first = activity("Kyoto Railway Museum");
  const second = activity("Matcha parfait");
  for (const [id, activityId, start, end] of [
    ["art", first, "14:00", "14:15"],
    ["snack", second, "14:00", "14:15"],
    ["coffee", activity("Morning coffee"), "14:15", "14:30"],
  ]) {
    trip.visits.push({
      ...row(id),
      time: range(start, end),
      plan: { kind: "activity", activityId },
      bookings: id === "art" ? [{ activityId, reference: "Fictional" }] : [],
      regionBlockId: null,
    });
  }
  trip.splits.push({
    ...row("paths"),
    title: "Free time",
    time: range("14:00", "16:00"),
    paths: [
      { id: "museum", name: "Museum", travelerIds: ["Bea", "Mai"], visitIds: ["art", "coffee"] },
      { id: "cafe", name: "Café", travelerIds: ["Jo", "Tom"], visitIds: ["snack"] },
    ],
  });
  trip.visits.push({
    ...row("choice"),
    time: range("17:00", "18:00"),
    plan: {
      kind: "choice",
      label: "Afternoon options",
      candidateActivityIds: [first, second],
      primaryActivityId: null,
    },
    regionBlockId: null,
    bookings: [{ activityId: second }],
  });
  const tokyo = "Asia/Tokyo",
    la = "America/Los_Angeles",
    ny = "America/New_York";
  for (const [from, to, startDay, start, zone, endDay, end, arrival] of [
    ["HND", "LAX", "2027-04-16", "00:30", tokyo, "2027-04-15", "18:30", la],
    ["LAX", "JFK", "2027-04-15", "22:30", la, "2027-04-16", "06:45", ny],
  ]) {
    const time = { start: ticketEndpoint(startDay, start, zone), end: ticketEndpoint(endDay, end, arrival) };
    trip.visits.push({
      ...row(from),
      time,
      flightTime: time,
      route: { from, to },
      plan: { kind: "activity", activityId: "air" },
      bookings: [],
      regionBlockId: null,
    });
  }
  validateTrip(trip);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.clock.install({ time: new Date("2027-04-16T04:00:00Z") });
  await open(page, trip);
  await openSettings(page);
  await page.getByLabel("Visible days").selectOption("7");
  await page.keyboard.press("Escape");
  const group = day(page, "2027-04-08");
  const museum = group.getByRole("button", { name: /^Kyoto Railway Museum,/ });
  await expect(museum).toHaveAccessibleName(/2:00–2:15 PM.*Booked/);
  await expect(museum.locator(".lucide-badge-check")).toBeVisible();
  const a = (await museum.boundingBox())!;
  const b = (await group.getByRole("button", { name: /^Morning coffee,/ }).boundingBox())!;
  expect(a.x + a.width <= b.x || a.y + a.height <= b.y).toBe(true);
  await viewAs(page, "Jo");
  await expect(museum).toHaveCount(0);
  await button(page, "List").click();
  await expect(viewer(page)).toHaveText("Jo");
  await expect(group.getByRole("button", { name: /^Matcha parfait,/ })).not.toHaveAccessibleName(
    /Time conflict/,
  );
  await viewAs(page, "Bea");
  await expect(museum).toBeVisible();
  await expect(group).toContainText("Picnic by the canal");
  await expect(group.getByRole("button", { name: /^Afternoon options,/ })).toHaveAccessibleName(
    /Undecided.*Booked: Matcha parfait/,
  );
  await expect(page.locator('[data-ag-overnight="2027-04-10"]')).toContainText(/Hana House.*Bay Inn/);
  for (const view of ["List", "Grid"]) {
    await button(page, view).click();
    const local = day(page, "2027-04-15");
    await local.locator(".ag-now").scrollIntoViewIfNeeded();
    await expect(local.locator(".ag-now")).toHaveText("Now · 9:00 PM");
    await expect(local.locator(".ag-now")).toBeInViewport();
    await expect(local).toContainText("Lands at LAX");
    await expect(day(page, "2027-04-16")).toContainText("Lands at JFK");
  }
});
