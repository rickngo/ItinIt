import { expect, type Page } from "@playwright/test";
import { account, open, test, tripId } from "./app";
import { rpc, session } from "./cloudFixture";

test.use({ serviceWorkers: "allow" });

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const copy = (page: Page) => page.getByText(/Read-only copy from/);

const shell = (page: Page) =>
  page.evaluate(async () => {
    const names = (await caches.keys()).filter((name) => name.startsWith("itinit-"));
    const lists = await Promise.all(names.map(async (name) => (await caches.open(name)).keys()));
    return { names, files: lists.flat().map(({ url }) => new URL(url).pathname) };
  });

async function ready(page: Page) {
  await open(page);
  await button(page, "Stays").click();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
}

test("the last trip opens without a connection, and none of it is in the page cache", async ({
  page,
  context,
}) => {
  await ready(page);
  const { files } = await shell(page);
  expect(files.filter((file) => file !== "/" && !file.startsWith("/_next/static/"))).toEqual([]);
  const kept = await page.evaluate(async () => (await caches.match("/"))!.text());
  expect(kept.includes(session(account(page)).user.email)).toBe(false);
  expect(kept.includes("Bamboo grove walk")).toBe(false);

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

test("a new build keeps all its own files and those of the one before, and removes older ones", async ({
  page,
}) => {
  await ready(page);
  const before = await shell(page);
  expect(before.names).toHaveLength(1);
  expect(before.files.filter((file) => file.endsWith(".woff2")).length).toBeGreaterThan(0);
  expect(before.files).toContain("/");
  await page.evaluate(async () => {
    await (await navigator.serviceWorker.getRegistration())!.unregister();
    const [current] = await caches.keys();
    await caches.delete(current!);
    for (const build of ["older", "before"]) {
      const cache = await caches.open("itinit-" + build);
      await cache.put(`/_next/static/chunks/${build}.js`, new Response(build));
      await cache.put("/", new Response("The page of a build before"));
    }
  });
  await page.reload();
  await expect.poll(async () => (await shell(page)).names).toEqual(["itinit-before", ...before.names]);
  expect((await shell(page)).files).toEqual(["/_next/static/chunks/before.js", "/", ...before.files]);
  expect(await page.evaluate(() => fetch("/_next/static/chunks/before.js").then((file) => file.text()))).toBe(
    "before",
  );
  await page.context().setOffline(true);
  await page.reload();
  await expect(copy(page)).toBeVisible();
});

test("the last trip opens when the server answers with an error", async ({ page, context }) => {
  await ready(page);
  await page.evaluate(() => navigator.serviceWorker.ready);
  let failed = 0;
  await context.route("**/*", (route) => {
    const { pathname } = new URL(route.request().url());
    if (pathname.startsWith("/_next/static/")) return route.fallback();
    failed++;
    return route.fulfill({ status: 503, body: "Down" });
  });
  await page.reload();
  await expect(copy(page)).toBeVisible();
  expect(failed).toBeGreaterThan(0);
});

test("the letters look the same without a connection", async ({ page, context }) => {
  const loaded = () =>
    page.evaluate(async () => {
      await document.fonts.ready;
      return [...document.fonts].flatMap(({ status, family }) => (status === "loaded" ? family : [])).sort();
    });
  await ready(page);
  const online = await loaded();
  await context.setOffline(true);
  await page.reload();
  await expect(copy(page)).toBeVisible();
  expect(online.length).toBeGreaterThan(0);
  expect(new Set(await loaded())).toEqual(new Set(online));
});

test("a view link opens without a connection, and not after the owner turns it off", async ({
  page,
  browser,
}) => {
  await open(page);
  const change = (action: string) => rpc(account(page), "change_view_link", tripId(page), action);
  const token = String(await change("create"));
  const context = await browser.newContext({ serviceWorkers: "allow" });
  const visitor = await context.newPage();
  const kyoto = visitor.getByRole("heading", { level: 1, name: "Kyoto in Spring" });
  const returned = () => visitor.waitForEvent("load");
  await visitor.goto("/share/" + token);
  await expect(kyoto).toBeVisible();
  await expect(copy(visitor)).toHaveCount(0);
  await expect.poll(() => visitor.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);

  await context.setOffline(true);
  await visitor.reload();
  await expect(copy(visitor)).toBeVisible();
  await expect(kyoto).toBeVisible();
  await expect(visitor).toHaveURL("/share/" + token);
  await visitor.goto("/share/" + "0".repeat(64));
  await expect(visitor.getByRole("heading", { name: "The itinerary didn’t load" })).toBeVisible();
  await visitor.goto("/share/" + token);
  await expect(copy(visitor)).toBeVisible();

  const online = returned();
  await context.setOffline(false);
  await online;
  await expect(kyoto).toBeVisible();
  await expect(copy(visitor)).toHaveCount(0);

  await context.setOffline(true);
  await visitor.reload();
  await expect(copy(visitor)).toBeVisible();
  await change("off");
  const ended = returned();
  await context.setOffline(false);
  await ended;
  await expect(visitor.getByRole("heading", { name: "This link no longer works" })).toBeVisible();
  await context.setOffline(true);
  await visitor.reload();
  await expect(visitor.getByRole("heading", { name: "The itinerary didn’t load" })).toBeVisible();
  await context.close();
});
