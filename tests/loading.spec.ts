import { expect, type Page } from "@playwright/test";
import { account, open, test, tripId } from "./app";
import { rpc } from "./cloudFixture";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const isCode = (url: string) => /\/_next\/static\/.*\.js$/.test(url);

/** Kilobytes of code that the browser must have before a page works, as sent. */
const codeWithPage = async (page: Page) => {
  await page.waitForLoadState("load");
  return page.evaluate(async () => {
    const asked = await fetch(location.href).then((answer) => answer.text());
    const sent = new DOMParser().parseFromString(asked, "text/html");
    const scripts = [...sent.querySelectorAll<HTMLScriptElement>("script[src]:not([nomodule])")];
    const sizes = scripts.map(({ src }) => performance.getEntriesByName(src)[0] as PerformanceResourceTiming);
    return Math.round(sizes.reduce((sum, { encodedBodySize }) => sum + encodedBodySize, 0) / 1024);
  });
};

test("each page starts with only the code it needs", async ({ page, context }) => {
  await page.goto("/");
  await expect(button(page, "Continue with Google")).toBeVisible();
  expect(await codeWithPage(page), "Sign-in page").toBeLessThan(215);

  await open(page);
  await expect(button(page, "Edit trip")).toBeVisible();
  await page.reload();
  await expect(button(page, "Edit trip")).toBeVisible();
  const planner = await codeWithPage(page);
  expect(planner, "The planner comes along for someone who was signed in").toBeGreaterThan(300);
  expect(planner, "Planner").toBeLessThan(560);

  const token = await rpc(account(page), "change_view_link", tripId(page), "create");
  const visitor = await context.browser()!.newPage();
  await visitor.goto("/share/" + String(token));
  await expect(visitor.getByRole("heading", { level: 1 })).toBeVisible();
  expect(await codeWithPage(visitor), "View link").toBeLessThan(385);
});

test("opening pages and windows asks for no more code", async ({ page }) => {
  await open(page);
  await expect(button(page, "Edit trip")).toBeVisible();
  await page.waitForLoadState("networkidle");
  const asked: string[] = [];
  page.on("request", (request) => {
    if (isCode(request.url())) asked.push(request.url());
  });
  for (const section of ["Activities", "Stays", "Transport", "Itinerary"])
    await button(page, section).click();
  for (const window of ["Edit trip", "Profile", "Plan separately"]) {
    await button(page, window).click();
    await page.getByRole("button", { name: "Close dialog" }).click();
  }
  expect(asked).toEqual([]);
});

test("a window whose code didn’t load says so, and opens on another try", async ({ page }) => {
  await open(page);
  await expect(button(page, "Edit trip")).toBeVisible();
  const withPage = await page.evaluate(async () => (await fetch(location.href)).text());
  let failing = true;
  await page.route(
    (url) => isCode(url.href),
    (route) => {
      const file = new URL(route.request().url()).pathname.split("/").at(-1)!;
      return failing && !withPage.includes(file) ? route.abort() : route.continue();
    },
  );
  await page.reload();
  await button(page, "Profile").click();
  const window = page.locator("dialog[open]");
  await expect(window).toContainText("This window couldn’t be shown");
  failing = false;
  await window.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("dialog", { name: "Profile" })).toBeVisible();
});

test("the windows for adding look the same on a first visit and after a reload", async ({ page }) => {
  await open(page);
  const fields = async () => {
    await button(page, "Add transport").click();
    const window = page.locator(".add-window");
    await expect(window).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const boxes = await window
      .locator("label, input, button")
      .evaluateAll((all) => all.map((one) => JSON.stringify(one.getBoundingClientRect())));
    const wider = await window.locator(".add-fields").evaluate((form) => form.scrollWidth - form.clientWidth);
    expect(wider).toBe(0);
    return boxes;
  };
  const first = await fields();
  await page.reload();
  expect(await fields()).toEqual(first);
});
