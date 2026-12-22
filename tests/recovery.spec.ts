import { expect, type Page } from "@playwright/test";
import { changeReview } from "../components/selection/changeReview";
import { agendaItems, itineraryNames } from "../lib/model";
import { databaseMessage } from "../lib/cloud";
import { applyItem, keepMine } from "../lib/planning";
import { sampleTrip } from "../lib/sampleTrip";
import { failNextSave, loseSignals, open, read, test, write } from "./app";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const card = (page: Page, name: string) => page.locator(".ag-event-title").filter({ hasText: name });
const panel = (page: Page) => page.locator(".activity-panel:not([hidden])");
const plan = (title: string) => agendaItems(sampleTrip).find((item) => item.title.startsWith(title))!;
const coffee = plan("Morning coffee");

test("keeping one version leaves everything else the other person changed", { tag: "@rules" }, () => {
  const theirs = applyItem(applyItem(sampleTrip, { ...coffee, time: "08:30", endTime: "09:30" }), {
    ...plan("Kiyomizu"),
    notes: "Bring cash",
  });
  const mine = keepMine(sampleTrip, applyItem(sampleTrip, { ...coffee, notes: "By the window" }), theirs);
  const after = agendaItems(mine);
  expect(after.find((i) => i.id === coffee.id)).toMatchObject({ time: "08:00", notes: "By the window" });
  expect(after.find((i) => i.title.startsWith("Kiyomizu"))!.notes).toBe("Bring cash");
  expect(theirs.visits.find((v) => v.id === coffee.id)!.revision).toBe(
    mine.visits.find((v) => v.id === coffee.id)!.revision,
  );
});

test("a review of changes calls people by the names on the calendar", { tag: "@rules" }, () => {
  const group = structuredClone(sampleTrip);
  group.travelers = ["Kai", "Mia"].map((name) => ({
    id: "traveler-" + name,
    tripId: group.id,
    revision: 1,
    name,
  }));
  const labels = itineraryNames(group, [{ id: "traveler-Kai", name: "Olive", initial: "T" }]);
  const next = structuredClone(group);
  next.visits.find((v) => v.id === coffee.id)!.notes = "By the window";
  expect(changeReview(group, next, labels).rows.join()).toContain("Olive, Mia");
  next.stays = [];
  expect(changeReview(group, next, labels).nights.join()).toMatch(/^Olive · /);
});

for (const choice of ["Keep mine", "Use theirs"])
  test(`a visit two people changed can be finished with ${choice}`, async ({ page }) => {
    // The other change goes unnoticed until the save, or arrives while the draft is open.
    const unnoticed = choice === "Keep mine";
    if (unnoticed) await loseSignals(page);
    await open(page);
    await card(page, "Morning coffee").click();
    await panel(page).getByLabel("Visit notes").fill("By the window");
    const heard = unnoticed ? undefined : page.waitForResponse("**/rpc/itinit_load_trips");
    await write(page, applyItem(await read(page), { ...coffee, time: "08:30", endTime: "09:30" }));
    await heard;
    await button(page, "Save changes").click();
    const dialog = page.getByRole("dialog", { name: "Someone else changed this too" });
    await expect(dialog).toContainText("8:30");
    await page.keyboard.press("Escape");
    await expect(panel(page).getByLabel("Visit notes")).toHaveValue("By the window");
    await button(page, "Save changes").click();
    await dialog.getByRole("button", { name: choice }).click();
    await expect(panel(page)).toHaveCount(0);
    const mine = choice === "Keep mine";
    await expect(card(page, "Morning coffee")).toContainText(mine ? "8:00" : "8:30");
    expect(agendaItems(await read(page)).find((i) => i.id === coffee.id)).toMatchObject(
      mine ? { time: "08:00", notes: "By the window" } : { time: "08:30", notes: coffee.notes },
    );
    await expect(button(page, "Resume")).toHaveCount(0);
  });

test("a failed drag names what stayed put and can be tried again", async ({ page }) => {
  await open(page);
  await failNextSave(page, "The server is full");
  const target = page.locator('[data-ag-day="2027-04-08"]');
  await card(page, "Morning coffee").dragTo(target, { targetPosition: { x: 60, y: 500 } });
  const alert = page.getByRole("main").getByRole("alert");
  await expect(alert).toContainText("Couldn’t move Morning coffee. The server is full");
  await alert.getByRole("button", { name: "Retry" }).click();
  await expect(alert).toHaveCount(0);
  await expect(target.locator(".ag-event-title").filter({ hasText: "Morning coffee" })).toBeVisible();
});

test("says Offline in words", async ({ page, context }) => {
  await open(page);
  const word = page.locator(".save-state-message");
  await expect(word).toHaveText("Saved");
  await context.setOffline(true);
  await expect(word).toHaveText("Offline");
  expect((await word.boundingBox())!.width).toBeGreaterThan(30);
  await context.setOffline(false);
});

test("switching a new plan to transport leaves no empty draft", async ({ page }) => {
  await open(page);
  await page
    .getByRole("button", { name: /^Add an activity on/ })
    .first()
    .click();
  await button(page, "More options").click();
  await page.getByRole("combobox", { name: /^Type/ }).selectOption("transport");
  await expect(page.getByRole("dialog", { name: "Add transport" })).toBeVisible();
  await panel(page).getByRole("button", { name: "Cancel" }).click();
  await expect(panel(page)).toHaveCount(0);
  await expect(button(page, "Resume")).toHaveCount(0);
});

test("quick clicks on Next day all count", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 800 });
  await open(page);
  await expect(button(page, "Next day")).toBeEnabled();
  const left = () => page.locator(".ag-scroll").evaluate((el) => el.scrollLeft);
  const days = await page
    .locator("[data-ag-header]")
    .evaluateAll((els) => els.map((e) => (e as HTMLElement).offsetLeft));
  const next = (await button(page, "Next day").boundingBox())!;
  for (let i = 0; i < 2; i++) await page.mouse.click(next.x + 8, next.y + 8);
  await expect.poll(left).toBe(days[2] - days[0]);
  await page.waitForTimeout(400);
  expect(await left()).toBe(days[2] - days[0]);
});

test("Escape clears the search, then closes the details panel, and never the Library", async ({ page }) => {
  await open(page);
  const sidebar = page.getByRole("complementary", { name: "Planning sidebar" });
  const search = sidebar.getByRole("textbox");
  await card(page, "Morning coffee").click();
  await search.fill("river");
  await search.press("Escape");
  await expect(search).toHaveValue("");
  await expect(panel(page)).toBeVisible();
  await search.press("Escape");
  await expect(panel(page)).toHaveCount(0);
  await search.press("Escape");
  await expect(sidebar).toBeVisible();
});

test("a crash offers a way back to the saved plan", async ({ page }) => {
  await open(page);
  await expect(card(page, "Morning coffee")).toBeVisible();
  await page.addInitScript(() => {
    if (sessionStorage.getItem("test.crashed")) return;
    sessionStorage.setItem("test.crashed", "1");
    window.matchMedia = () => {
      throw new Error("A broken screen");
    };
  });
  await page.reload();
  await expect(page.getByRole("heading", { name: "Something went wrong" })).toBeVisible();
  await expect(page.getByText("A broken screen")).toHaveCount(0);
  await button(page, "Try again").click();
  await expect(card(page, "Morning coffee")).toBeVisible();
});

test("only the trip rules' own reasons reach the traveler", { tag: "@rules" }, () => {
  expect(databaseMessage({ code: "42501", message: "Unlink this traveler first" })).toBe(
    "Unlink this traveler first",
  );
  expect(databaseMessage({ code: "XX000", message: "connection slots are reserved" })).toMatch(
    /^Something went wrong/,
  );
  expect(databaseMessage({ message: "JWT expired" })).toMatch(/^Something went wrong/);
});

test("browsers are told not to show the app inside another site", async ({ request }) => {
  for (const path of ["/", "/share/" + "0".repeat(64)]) {
    const headers = (await request.get(path)).headers();
    expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(headers["x-content-type-options"]).toBe("nosniff");
  }
});
