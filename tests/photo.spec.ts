import { expect, type Page } from "@playwright/test";
import { account, open, test, tripId, viewer } from "./app";
import { email, login, rpc } from "./cloudFixture";

const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name, exact: true });
const profile = (page: Page) => page.getByRole("dialog", { name: "Profile" });

/** A picture with a blue middle and red ends, as a file somebody would choose. */
async function picture(page: Page, middle = "#0000ff") {
  const url = await page.evaluate((middle) => {
    const canvas = document.createElement("canvas");
    canvas.width = 900;
    canvas.height = 300;
    const context = canvas.getContext("2d")!;
    context.fillStyle = "#ff0000";
    context.fillRect(0, 0, 900, 300);
    context.fillStyle = middle;
    context.fillRect(300, 0, 300, 300);
    return canvas.toDataURL("image/png");
  }, middle);
  return { name: "me.png", mimeType: "image/png", buffer: Buffer.from(url.split(",")[1]!, "base64") };
}

test("a profile photo is cropped, kept and shown to friends", async ({ page, browser }) => {
  await open(page);
  const header = button(page, "Profile");
  await expect(header).toHaveText("A");
  const friend = account(page) + 600_000;
  await rpc(account(page), "invite_editor", tripId(page), email(friend));
  await rpc(friend, "load_trips");
  const context = await browser.newContext({
    serviceWorkers: "block",
    viewport: { width: 1440, height: 900 },
  });
  const other = await context.newPage();
  await login(other, friend, tripId(page));
  await expect(button(other, "Profile")).toBeVisible();

  await header.click();
  const before = await profile(page).boundingBox();
  const file = profile(page).locator("input[type=file]");
  await file.setInputFiles({ name: "notes.png", mimeType: "image/png", buffer: Buffer.from("no picture") });
  await expect(profile(page).getByRole("alert")).toContainText("couldn’t be opened");
  await file.setInputFiles(await picture(page));
  await expect(button(page, "Change photo")).toBeVisible();
  await expect(profile(page).getByRole("alert")).toHaveCount(0);
  // The added Remove button moves nothing.
  expect(await profile(page).boundingBox()).toEqual(before);
  // Nothing is kept until it is saved.
  await profile(page).getByRole("button", { name: "Cancel" }).click();
  await expect(header.locator("img")).toHaveCount(0);

  await header.click();
  await file.setInputFiles(await picture(page));
  await button(page, "Save changes").click();
  await expect(profile(page)).toHaveCount(0);
  const shown = header.locator("img");
  await expect(shown).toBeVisible();
  const look = await shown.evaluate((img: HTMLImageElement) => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 192;
    const context = canvas.getContext("2d")!;
    context.drawImage(img, 0, 0);
    return {
      size: [img.naturalWidth, img.naturalHeight],
      corner: [...context.getImageData(4, 4, 1, 1).data],
    };
  });
  expect(look.size).toEqual([192, 192]);
  expect(look.corner[2]).toBeGreaterThan(200);
  expect(look.corner[0]).toBeLessThan(60);

  // The friend's open page hears about it.
  await viewer(other).click();
  await expect(other.locator(".pill-choices:visible img")).toHaveCount(1);
  await other.keyboard.press("Escape");
  await button(other, "Manage travelers").click();
  await expect(other.locator(".traveler-row img")).toHaveCount(1);
  await expect(button(other, "Profile").locator("img")).toHaveCount(0);

  await page.reload();
  await expect(shown).toBeVisible();
  await header.click();
  await button(page, "Remove photo").click();
  await expect(button(page, "Add photo")).toBeFocused();
  await button(page, "Save changes").click();
  await expect(header).toHaveText("A");
  await expect(other.locator(".traveler-row img")).toHaveCount(0);
  await context.close();
});
