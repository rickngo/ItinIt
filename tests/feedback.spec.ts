import { expect, type Locator, type Page } from "@playwright/test";
import { open, test } from "./app";

test.use({ reducedMotion: "reduce" });

const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name, exact: true });
const form = (page: Page) => page.getByRole("dialog", { name: "Send feedback" });
const words = "What happened, or what’s your idea?";
type Sent = { p_message: string; p_section: string; p_screenshot?: string; p_report: string };

function outgoing(page: Page) {
  const sent: Sent[] = [];
  page.on("request", (request) => {
    if (request.url().endsWith("/itinit_send_feedback") && request.method() === "POST")
      sent.push(request.postDataJSON() as Sent);
  });
  return sent;
}

type Box = { x: number; y: number; width: number; height: number };
const difference = (page: Page, shown: Buffer, drawn: string, part?: Box) =>
  page.evaluate(
    async ({ shown, drawn, part }) => {
      const { x, y, width, height } = part ?? { x: 0, y: 0, width: innerWidth, height: innerHeight };
      const pixels = async (source: string, left: number, top: number, wide: number, high: number) => {
        const picture = new Image();
        picture.src = source;
        await picture.decode();
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const context = canvas.getContext("2d")!;
        context.drawImage(picture, left, top, wide, high);
        return context.getImageData(0, 0, canvas.width, canvas.height).data;
      };
      const [a, b] = [
        await pixels(shown, 0, 0, width, height),
        await pixels(drawn, -x, -y, innerWidth, innerHeight),
      ];
      let off = 0;
      for (let i = 0; i < a.length; i += 4)
        if ([0, 1, 2].some((c) => Math.abs(a[i + c]! - b[i + c]!) > 60)) off++;
      return off / (a.length / 4);
    },
    { shown: "data:image/png;base64," + shown.toString("base64"), drawn, part },
  );

for (const phone of [false, true])
  test.describe(phone ? "on a phone" : "on a computer", () => {
    if (phone) test.use({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true });

    test("feedback goes out with a true picture of the page behind the form", async ({ page }) => {
      const sent = outgoing(page);
      await open(page);
      const ask = async () => {
        if (phone) await button(page, "More").click();
        await button(page, "Send feedback").click();
      };
      await expect(button(page, /^Kiyomizu-dera/).first()).toBeVisible();
      await page.mouse.move(0, 0);
      const shown = await page.screenshot({ animations: "disabled" });
      await ask();
      await expect(form(page).getByLabel(words)).toBeFocused();
      const before = await form(page).boundingBox();
      await form(page).getByLabel(words).fill("It jumped back");
      await button(page, "Add screenshot of this page").click();
      await expect(button(page, "Remove screenshot")).toBeFocused();
      expect(await form(page).boundingBox()).toEqual(before);

      const large = page.waitForEvent("popup");
      await button(page, "Open screenshot").click();
      const picture = (await large).locator("img");
      await expect(picture).toBeVisible();
      await (await large).close();

      await button(page, "Remove screenshot").click();
      await expect(button(page, "Add screenshot of this page")).toBeFocused();
      await button(page, "Add screenshot of this page").click();
      await expect(button(page, "Remove screenshot")).toBeVisible();

      await page.keyboard.press("Escape");
      await expect(form(page)).toHaveCount(0);
      await ask();
      await expect(form(page).getByLabel(words)).toHaveValue("It jumped back");
      await button(page, "Send").click();
      await expect(page.getByText("Feedback sent.")).toBeVisible();
      await expect(form(page)).toHaveCount(0);
      expect(sent).toHaveLength(1);
      expect(sent[0]).toMatchObject({ p_message: "It jumped back", p_section: "agenda" });
      expect(await difference(page, shown, sent[0]!.p_screenshot!)).toBeLessThan(0.03);
      await ask();
      await expect(form(page).getByLabel(words)).toHaveValue("");
    });
  });

test("feedback that couldn’t be sent stays in the form and is the same report when sent again", async ({
  page,
}) => {
  const sent = outgoing(page);
  await open(page);
  await button(page, "Send feedback").click();
  await form(page).getByLabel(words).fill("It jumped back");
  const before = await form(page).boundingBox();
  await page.route("**/itinit_send_feedback", (route) => route.abort());
  await button(page, "Send").click();
  await expect(form(page).getByRole("alert")).toContainText("Check your connection");
  await expect(form(page).getByLabel(words)).toHaveValue("It jumped back");
  expect(await form(page).boundingBox()).toEqual(before);
  await page.unroute("**/itinit_send_feedback");
  await button(page, "Send").click();
  await expect(form(page)).toHaveCount(0);
  expect(new Set(sent.map((s) => s.p_report)).size).toBe(1);
});

test("what is open stays open behind the form and is in its picture", async ({ page }) => {
  const sent = outgoing(page);
  await open(page);
  await expect(button(page, /^Kiyomizu-dera/).first()).toBeVisible();
  const windows = {
    "Add transport": page.getByRole("group", { name: "Add transport" }),
    "View settings": page.getByRole("dialog", { name: "View settings" }),
    Filter: page.locator(".filter-window:popover-open"),
  };
  for (const [name, window] of Object.entries(windows)) {
    await button(page, name).first().click();
    await expect(window).toBeVisible();
    const place = await window.boundingBox();
    await button(page, "Send feedback").click();
    await expect(form(page).getByLabel(words)).toBeFocused();
    expect(await window.boundingBox(), name).toEqual(place);
    await page.keyboard.press("Escape");
    await expect(form(page)).toHaveCount(0);
    await expect(window).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(window).toBeHidden();
  }

  await button(page, "Add transport").click();
  const from = windows["Add transport"].getByLabel("From");
  await from.fill("Kyoto");
  await button(page, "Send feedback").click();
  await expect(form(page).getByLabel(words)).toBeFocused();
  await form(page).getByLabel(words).fill("This looks off");
  await button(page, "Add screenshot of this page").click();
  await expect(button(page, "Remove screenshot")).toBeVisible();
  await button(page, "Send").click();
  await expect(form(page)).toHaveCount(0);
  await expect(from).toHaveValue("Kyoto");
  await page.mouse.move(0, 0);
  await page.evaluate(() => (document.activeElement as HTMLElement).blur());
  const shown = await windows["Add transport"].boundingBox();
  const picture = await page.screenshot({ animations: "disabled", clip: shown! });
  expect(await difference(page, picture, sent[0]!.p_screenshot!, shown!)).toBeLessThan(0.05);
});

const lit = (page: Page) => page.locator(".lit-feedback:popover-open").filter({ visible: true }).last();

async function reportFrom(page: Page, window: Locator, field: Locator) {
  const sent = outgoing(page);
  await field.fill("Kyoto typed");
  const place = await window.boundingBox();
  await lit(page).click();
  await expect(form(page).getByLabel(words)).toBeFocused();
  await expect(lit(page)).toHaveAccessibleName("Send feedback");
  expect(await window.boundingBox()).toEqual(place);
  await form(page).getByLabel(words).fill("This looks off");
  await button(page, "Add screenshot of this page").click();
  await expect(button(page, "Remove screenshot")).toBeVisible();
  await button(page, "Send").click();
  await expect(form(page)).toHaveCount(0);
  await expect(page.locator(".lit-feedback + [role=status]").last()).toHaveText("Feedback sent");
  await expect(field).toHaveValue("Kyoto typed");
  await page.mouse.move(0, 0);
  await page.evaluate(() => (document.activeElement as HTMLElement).blur());
  const picture = await page.screenshot({ animations: "disabled", clip: place! });
  expect(await difference(page, picture, sent[0]!.p_screenshot!, place!)).toBeLessThan(0.05);
}

test("feedback can be sent from an open dialog, which stays as it was", async ({ page }) => {
  await open(page);
  const usual = await button(page, "Send feedback").boundingBox();
  await button(page, "Edit trip").click();
  const dialog = page.getByRole("dialog", { name: "Edit trip" });
  await expect(lit(page)).toBeVisible();
  expect(await lit(page).boundingBox()).toEqual(usual);
  await reportFrom(page, dialog, dialog.getByLabel("Trip name"));
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(lit(page)).toHaveCount(0);
});

test("in a narrow window the feedback icon and the dialog never cover each other", async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 560 });
  await open(page);
  await button(page, "Profile").click();
  const dialog = (await page.getByRole("dialog", { name: "Profile" }).boundingBox())!;
  const icon = (await lit(page).boundingBox())!;
  expect(icon.y + icon.height).toBeLessThanOrEqual(dialog.y);
  await expect(button(page, "Delete account")).toBeInViewport({ ratio: 1 });
});

test.describe("from a sheet on a phone", () => {
  test.use({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true });

  test("feedback takes the place of More and the sheet stays as it was", async ({ page }) => {
    await open(page);
    const usual = await button(page, "More").boundingBox();
    await button(page, "More").click();
    await button(page, "Edit trip").click();
    const dialog = page.getByRole("dialog", { name: "Edit trip" });
    await expect(lit(page)).toBeVisible();
    expect(await lit(page).boundingBox()).toEqual(usual);
    await reportFrom(page, dialog, dialog.getByLabel("Trip name"));
  });

  test("a window for adding stays open behind the form", async ({ page }) => {
    await open(page);
    await button(page, /^Add an activity on/)
      .first()
      .click();
    await button(page, "New activity").first().click();
    const window = page.locator(".add-window");
    await reportFrom(page, window, window.getByRole("combobox", { name: "Name" }));
  });

  test("a panel stays open behind the form, and Escape closes one at a time", async ({ page }) => {
    await open(page);
    await button(page, /^Kiyomizu-dera/)
      .first()
      .click();
    const panel = page.locator(".activity-panel");
    await expect(panel).toBeVisible();
    await lit(page).click();
    await expect(form(page).getByLabel(words)).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(form(page)).toHaveCount(0);
    await expect(panel).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(panel).toHaveCount(0);
  });
});
