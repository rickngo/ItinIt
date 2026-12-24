import { expect, type Page } from "@playwright/test";
import { agendaItems } from "../lib/model";
import { applyItem } from "../lib/planning";
import { sampleTrip } from "../lib/sampleTrip";
import { loseSignals, open, read, test, write } from "./app";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const card = (page: Page, name: string) => page.locator(".ag-event-title").filter({ hasText: name });
const panel = (page: Page) => page.locator(".activity-panel:not([hidden])");
const plan = (title: string) => agendaItems(sampleTrip).find((item) => item.title.startsWith(title))!;
const coffee = plan("Morning coffee");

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

test("browsers are told not to show the app inside another site", async ({ request }) => {
  for (const path of ["/", "/share/" + "0".repeat(64)]) {
    const headers = (await request.get(path)).headers();
    expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(headers["x-content-type-options"]).toBe("nosniff");
  }
});
