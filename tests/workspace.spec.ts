import { expect, test, type Page } from "@playwright/test";

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });

async function failNextWrite(page: Page, prefix: string) {
  await page.evaluate((keyPrefix) => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key.startsWith(keyPrefix)) {
        Storage.prototype.setItem = write;
        throw Error("Device is full");
      }
      write.call(this, key, value);
    };
  }, prefix);
}

test.use({ reducedMotion: "reduce" });

test("shares each collection's search and filters without losing the working day or scroll", async ({ page }) => {
  await page.goto("/");
  const sidebar = page.getByRole("complementary", { name: "Planning sidebar" });
  const grid = page.getByLabel("Scroll through trip days and hours");
  const day = page.locator('[data-ag-header="2027-04-06"]');
  await expect(button(page, "Next day")).toBeEnabled();
  await button(page, "Next day").press("Enter");
  await expect(page.locator(".agenda-nav h2")).toHaveText(/Apr 6/);
  await grid.evaluate(el => el.scrollTo({ top: 285, behavior: "instant" }));
  const top = await grid.evaluate(el => el.scrollTop);
  expect(top).toBe(285);
  const x = (await day.boundingBox())!.x;
  for (const [section, tab, query] of [
    ["Activities", "Activities", "Kamo"],
    ["Stays", "Accommodation", "Hana"],
    ["Transport", "Transport", "Train"],
  ]) {
    await button(page, section + " in sidebar").click();
    await expect(button(page, "Itinerary")).toHaveAttribute("aria-current", "page");
    await sidebar.getByRole("textbox").fill(query);
    await button(page, "Expand " + section).press("Enter");
    await expect(button(page, tab)).toBeFocused();
    await expect(button(page, tab)).toHaveAttribute("aria-current", "page");
    await expect(page.locator(".ideas.full").getByRole("textbox")).toHaveValue(query);
    if (section === "Activities") {
      await button(page, "Filters").click();
      await page.getByLabel("Downtown Kyoto", {exact:true}).check();
      await page.getByRole("checkbox",{name:"Outdoors",exact:true}).check();
    }
    await button(page, "Itinerary").press("Enter");
    await expect(sidebar.getByRole("textbox")).toHaveValue(query);
    await expect(button(page, section + " in sidebar")).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator(".agenda-nav h2")).toHaveText(/Apr 6/);
    expect((await day.boundingBox())!.x).toBeCloseTo(x, 0);
    expect(await grid.evaluate(el => el.scrollTop)).toBe(top);
  }
  await button(page, "Activities in sidebar").click();
  await expect(sidebar.getByLabel("Remove Downtown Kyoto")).toBeVisible();
  await expect(sidebar.getByLabel("Remove Outdoors")).toBeVisible();
  await expect(sidebar.getByText("Evening on the Kamo River")).toBeVisible();
});

test("offers General by keyboard and creates a new routine on every drop", async ({ page }) => {
  await page.goto("/");
  const general = button(page, "General");
  await button(page, "Activities in sidebar").focus();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(general).toBeFocused();
  await expect(page.getByText("General", { exact: true })).toBeVisible();
  await general.press("Enter");
  const routines = page.getByRole("group", { name: "General activities" });
  await expect(routines.getByRole("button")).toHaveText([
    /Break\s*30 min/, /Freshen Up\s*30 min/, /Check In\s*15 min/, /Check Out\s*15 min/, /Manage/,
  ]);
  await page.keyboard.press("Tab");
  await page.keyboard.press("Escape");
  await expect(general).toBeFocused();
  await expect(routines).toBeHidden();
  await general.press("Enter");
  await routines.getByRole("button", { name: /Check In/ }).press("Enter");
  await expect(page.getByLabel("End time")).toHaveValue("09:15");
  await button(page, "Cancel").click();
  for (const date of ["2027-04-05", "2027-04-06"]) {
    await general.click();
    const column = page.locator('[data-ag-day="' + date + '"]');
    await routines.getByRole("button", { name: /Break/ }).dragTo(column, {
      sourcePosition: { x: 8, y: 8 },
      targetPosition: { x: 40, y: 9 },
    });
    await expect(column.getByRole("button", { name: /^Break,.*7:00–7:30 AM/ })).toBeVisible();
  }
  await page.reload();
  await expect(page.getByRole("button", { name: /^Break,.*7:00–7:30 AM/ })).toHaveCount(2);
});

test("restores device preferences and offers the sidebar on a narrow screen", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/");
  await button(page, "Next day").click();
  await expect(page.locator(".agenda-nav h2")).toHaveText(/Apr 6/);
  await button(page, "Stays in sidebar").click();
  await button(page, "Collapse sidebar").click();
  await button(page, "Appearance").click();
  await button(page, "Dark").click();
  await page.reload();
  await button(page, "Appearance").click();
  await expect(button(page, "Dark")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.keyboard.press("Escape");
  await expect(button(page, "Show sidebar")).toHaveAttribute("aria-expanded", "false");
  await expect(page.locator(".agenda-nav h2")).toHaveText(/Apr 6/);
  await button(page, "Show sidebar").click();
  await expect(button(page, "Stays in sidebar")).toHaveAttribute("aria-pressed", "true");
  await page.setViewportSize({ width: 390, height: 844 });
  await button(page, "Show sidebar").click();
  await button(page, "Stays in sidebar").press("Escape");
  await expect(button(page, "Show sidebar")).toBeFocused();
  await expect(page.locator('[data-ag-header="2027-04-06"]')).toBeInViewport({ ratio: .95 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});

test("a failed device save keeps the draft and never reports it saved", async ({ page }) => {
  await page.goto("/");
  await button(page, "New activity").click();
  const name = page.getByLabel("Activity name", { exact: true });
  await name.fill("Kyoto gardens");
  await failNextWrite(page, "itinit.trips.");
  await button(page, "Add").click();
  await expect(page.getByText("Device is full")).toBeVisible();
  await expect(page.locator(".save-state")).toHaveText("Not saved");
  await expect(name).toHaveValue("Kyoto gardens");
  await button(page, "Retry").click();
  await expect(page.locator(".save-state")).toHaveText("Saved on this device");
  await expect(page.getByText("Kyoto gardens", { exact: true })).toHaveCount(1);
});

test("keeps a failed interest update visible across tabs and reloads it without writing", async ({ page }) => {
  await page.goto("/");
  const heart = button(page, "Interested in Kyoto Railway Museum");
  await expect(heart).toBeEnabled();
  await failNextWrite(page, "itinit.interest.");
  const alert = page.getByRole("main").getByRole("alert");
  await heart.click();
  await expect(alert).toContainText("Device is full");
  await button(page, "Transport").click();
  await expect(page.locator(".save-state")).toHaveText("Check activity interest");
  await button(page, "Reload interest").click();
  await expect(alert).toHaveCount(0);
  await button(page, "Itinerary").click();
  await expect(heart).toHaveAttribute("aria-pressed", "false");
  await heart.click();
  await expect(heart).toHaveAttribute("aria-pressed", "true");
});
