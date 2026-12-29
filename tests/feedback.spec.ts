import { expect, type Page } from "@playwright/test";
import { open, test } from "./app";

test.use({ reducedMotion: "reduce" });

const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name, exact: true });
const form = (page: Page) => page.getByRole("dialog", { name: "Send feedback" });
const words = "What happened, or what’s your idea?";
type Sent = { p_message: string; p_section: string; p_screenshot?: string; p_report: string };

/** What the page sends, while the real rules still decide. */
function outgoing(page: Page) {
  const sent: Sent[] = [];
  page.on("request", (request) => {
    if (request.url().endsWith("/itinit_send_feedback") && request.method() === "POST")
      sent.push(request.postDataJSON() as Sent);
  });
  return sent;
}

/** How much of the picture differs from what the browser itself shows. */
const difference = (page: Page, shown: Buffer, drawn: string) =>
  page.evaluate(
    async ([shown, drawn]) => {
      const pixels = async (source: string) => {
        const picture = new Image();
        picture.src = source;
        await picture.decode();
        const canvas = document.createElement("canvas");
        canvas.width = innerWidth;
        canvas.height = innerHeight;
        const context = canvas.getContext("2d")!;
        context.drawImage(picture, 0, 0, innerWidth, innerHeight);
        return context.getImageData(0, 0, innerWidth, innerHeight).data;
      };
      const [a, b] = [await pixels(shown!), await pixels(drawn!)];
      let off = 0;
      for (let i = 0; i < a.length; i += 4)
        if ([0, 1, 2].some((c) => Math.abs(a[i + c]! - b[i + c]!) > 60)) off++;
      return off / (a.length / 4);
    },
    ["data:image/png;base64," + shown.toString("base64"), drawn],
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
