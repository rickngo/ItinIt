import { expect, type Page } from "@playwright/test";
import { account, open, test } from "./app";
import { session } from "./cloudFixture";

test.use({ serviceWorkers: "allow" });

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const copy = (page: Page) => page.getByText(/Read-only copy from/);

async function ready(page: Page) {
  await open(page);
  await button(page, "Stays").click();
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const cache = await caches.open("itinit-shell-1");
        return !!(await cache.match("/")) && (await cache.keys()).length > 3;
      }),
    )
    .toBe(true);
  await page.waitForTimeout(500);
}

test("the last trip opens without a connection, and none of it is in the page cache", async ({
  page,
  context,
}) => {
  await ready(page);
  const kept = await page.evaluate(async () => {
    const cache = await caches.open("itinit-shell-1");
    const texts = await Promise.all((await cache.matchAll()).map((r) => r.text()));
    return texts.join("");
  });
  expect(kept).not.toContain(session(account(page)).user.email);
  expect(kept).not.toContain("Bamboo grove walk");

  await context.setOffline(true);
  await expect(page.locator(".save-state")).toHaveText("Offline");
  await page.reload();
  await expect(copy(page)).toBeVisible();
  await expect(page.getByRole("heading", { level: 1, name: "Kyoto in Spring" })).toBeVisible();
  await expect(button(page, "Edit trip")).toHaveCount(0);
  await context.setOffline(false);
  await expect(button(page, "Edit trip")).toBeVisible();
  await expect(button(page, "Stays")).toHaveAttribute("aria-current", "page");
});

test("signing out leaves nothing to read, with or without a connection", async ({ page, context }) => {
  await ready(page);
  await button(page, "Profile").click();
  const reloaded = page.waitForEvent("load");
  await button(page, "Sign out").click();
  await reloaded;
  await expect(button(page, "Continue with Google")).toBeVisible();
  await expect(page).toHaveURL("/");
  expect(await page.evaluate(() => localStorage.getItem("itinit.offline.v1"))).toBeNull();
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByText(/Kyoto/)).toHaveCount(0);
});

test("a new release removes the files of the one before", async ({ page }) => {
  await ready(page);
  const old = "/_next/static/chunks/old-release.js";
  await page.evaluate(async (old) => {
    const cache = await caches.open("itinit-shell-1");
    await cache.put(old, new Response("old"));
    await cache.put("/release", new Response("the one before"));
  }, old);
  const files = () =>
    page.evaluate(async () => (await (await caches.open("itinit-shell-1")).keys()).map(({ url }) => url));
  await page.reload();
  await expect.poll(async () => (await files()).some((url) => url.endsWith(old))).toBe(false);
  expect((await files()).length).toBeGreaterThan(3);
  await page.context().setOffline(true);
  await page.reload();
  await expect(copy(page)).toBeVisible();
});
