import { expect, type Locator, type Page } from "@playwright/test";
import type { Wanted } from "../lib/map/schema";
import { sampleTrip } from "../lib/sampleTrip";
import { open, read, test } from "./app";
import { standInForGoogle } from "./googleStandIn";

const wordsOf = (wanted: Wanted) =>
  "words" in wanted ? wanted.words : "area" in wanted ? wanted.area : wanted.placeId;
const gion = { south: 35.0, west: 135.77, north: 35.008, east: 135.782 };
function kyoto(wanted: Wanted) {
  const words = wordsOf(wanted);
  if ("area" in wanted) return words.startsWith("Gion") ? gion : null;
  if (words.startsWith("Riverside soba")) return null;
  const spot = [...words].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) % 9973, 7);
  return { latitude: 35 + (spot % 97) / 900, longitude: 135.7 + (spot % 89) / 900 };
}
const withAddresses = structuredClone(sampleTrip);
for (const activity of withAddresses.activities)
  if (activity.address === activity.subRegion) activity.address = "1 River Street";
const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name, exact: true });
const pin = (page: Page, name: string) =>
  page.locator(".map-pin").and(page.getByRole("button", { name: RegExp("^" + name + ",") }));
const section = (page: Page) => page.getByRole("region", { name: "Map" });
const daysOnMap = (page: Page) => page.getByRole("group", { name: "Days on the map" });

test("the calendar's map opens on request, shows days in three ways, and asks once", async ({ page }) => {
  const asked = await standInForGoogle(page, kyoto);
  await open(page, withAddresses);
  await expect(button(page, "Map")).toHaveAttribute("aria-pressed", "false");
  await expect(section(page)).toHaveCount(0);
  expect(asked).toEqual({ scripts: 0, positions: [] });

  await button(page, "Map").click();
  await expect(pin(page, "Kiyomizu-dera")).toHaveAccessibleName(/Apr 5, stop 2, 10:00/);
  await expect(pin(page, "Fushimi Inari hike")).toBeVisible();
  await expect(pin(page, "Kyoto Railway Museum")).toHaveAccessibleName("Kyoto Railway Museum, Unplanned");
  await expect(pin(page, "Hana House")).toBeVisible();

  await button(page, "Show only Apr 6").click();
  await expect(daysOnMap(page).getByRole("button", { name: "1 day" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(pin(page, "Tenryu-ji gardens")).toBeVisible();
  await expect(pin(page, "Kiyomizu-dera")).toHaveCount(0);
  await button(page, "Next day on the map").click();
  await expect(pin(page, "Fushimi Inari hike")).toBeVisible();
  await expect(pin(page, "Tenryu-ji gardens")).toHaveCount(0);
  await button(page, "Previous day on the map").click();
  await daysOnMap(page).getByRole("button", { name: "2 days" }).click();
  await expect(pin(page, "Tenryu-ji gardens")).toBeVisible();
  await expect(pin(page, "Fushimi Inari hike")).toBeVisible();

  await button(page, "Map").click();
  await expect(section(page)).toHaveCount(0);
  await button(page, "Map").click();
  await expect(pin(page, "Fushimi Inari hike")).toBeVisible();
  const words = asked.positions.flat().map(wordsOf);
  expect(new Set(words).size).toBe(words.length);
  expect(asked.scripts).toBe(1);
});

test("a pin opens the usual details and the map stays where it is", async ({ page }) => {
  await standInForGoogle(page, kyoto);
  await open(page, sampleTrip);
  await button(page, "Map").click();
  const stop = pin(page, "Kiyomizu-dera");
  await expect(stop).toBeVisible();
  const before = await stop.boundingBox();
  await stop.click();
  await expect(page.getByRole("heading", { name: "Kiyomizu-dera" })).toBeVisible();
  await expect(stop).toHaveAttribute("aria-pressed", "true");
  expect(await stop.boundingBox()).toEqual(before);
});

test("an area is drawn around its stop, and what is inside a parent activity has its number and a letter", async ({
  page,
}) => {
  await standInForGoogle(page, kyoto);
  await open(page, sampleTrip);
  await button(page, "Map").click();
  await expect(pin(page, "Explore Gion")).toHaveAccessibleName(/Apr 5, stop 4, 3:00/);
  await expect(pin(page, "Walk through Gion")).toHaveAccessibleName(/Apr 5, stop 4a, 3:30/);
  await expect(page.locator(".map-area")).toHaveCount(1);
});

test("something in a district isn't on the map, unless somebody puts it there", async ({ page }) => {
  await standInForGoogle(page, (wanted) => (wordsOf(wanted).includes("Nishiki") ? kyoto(wanted) : gion));
  const trip = structuredClone(sampleTrip);
  for (const activity of trip.activities) if (activity.name === "Morning coffee") activity.address = "";
  await open(page, trip);
  await button(page, "Map").click();
  await expect(pin(page, "Lunch at Nishiki Market")).toBeVisible();
  await expect(pin(page, "Walk through Gion")).toBeVisible();
  await expect(pin(page, "Kiyomizu-dera")).toHaveCount(0);
  await expect(pin(page, "Morning coffee")).toHaveCount(0);

  const edit = async () => {
    await page.getByRole("button", { name: /^Address/ }).click();
    await button(page, "Edit on map").click();
  };
  const dialog = page.getByRole("dialog", { name: "Edit on map" });
  await page
    .locator(".ag-scroll")
    .getByRole("button", { name: /^Morning coffee,/ })
    .click();
  await edit();
  const map = (await dialog.getByRole("region", { name: "Map" }).boundingBox())!;
  await page.mouse.click(map.x + 300, map.y + 200);
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(pin(page, "Morning coffee")).toBeVisible();
  await edit();
  await dialog.getByRole("button", { name: "Remove from map" }).click();
  await expect(pin(page, "Morning coffee")).toHaveCount(0);
});

test("a pin can be moved by hand, become an area, and go back to the address", async ({ page }) => {
  await standInForGoogle(page, kyoto);
  await open(page, sampleTrip);
  const spotOf = async () => (await read(page)).activities.find(({ name }) => name === "Kiyomizu-dera")?.spot;
  const edit = async () => {
    await page.getByRole("button", { name: /^Address/ }).click();
    await button(page, "Edit on map").click();
  };
  const dialog = page.getByRole("dialog", { name: "Edit on map" });
  const save = dialog.getByRole("button", { name: "Save" });
  await page
    .locator(".ag-scroll")
    .getByRole("button", { name: /^Kiyomizu-dera,/ })
    .click();
  await edit();
  const handle = dialog.getByRole("button", { name: "Move pin" });
  await expect(handle).toBeVisible();
  await expect(save).toBeDisabled();
  const from = (await handle.boundingBox())!;
  await page.mouse.move(from.x + 14, from.y + 14);
  await page.mouse.down();
  await page.mouse.move(from.x + 54, from.y + 34, { steps: 4 });
  await page.mouse.up();
  const to = (await handle.boundingBox())!;
  expect([Math.round(to.x - from.x), Math.round(to.y - from.y)]).toEqual([40, 20]);
  await save.click();
  await expect(dialog).toHaveCount(0);
  await expect.poll(spotOf).toBeTruthy();
  const mine = (await spotOf())!;
  expect(mine.south).toBe(mine.north);
  await expect(page.getByRole("link", { name: "Directions" })).toHaveAttribute(
    "href",
    RegExp("query=" + encodeURIComponent(`${mine.south},${mine.west}`)),
  );

  await edit();
  const map = (await dialog.getByRole("region", { name: "Map" }).boundingBox())!;
  await page.mouse.click(map.x + 300, map.y + 200);
  const pressed = (await handle.boundingBox())!;
  expect([Math.round(pressed.x + 14 - map.x), Math.round(pressed.y + 14 - map.y)]).toEqual([300, 200]);
  await dialog.getByRole("button", { name: "Area" }).click();
  const corner = dialog.getByRole("button", { name: "Resize from the bottom right" });
  const before = (await corner.boundingBox())!;
  await page.mouse.move(before.x + 16, before.y + 16);
  await page.mouse.down();
  await page.mouse.move(before.x + 26, before.y + 36, { steps: 4 });
  await page.mouse.up();
  const resized = (await corner.boundingBox())!;
  expect([Math.round(resized.x - before.x), Math.round(resized.y - before.y)]).toEqual([10, 20]);
  await corner.focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowDown");
  const after = (await corner.boundingBox())!;
  expect([Math.round(after.x - resized.x), Math.round(after.y - resized.y)]).toEqual([10, 10]);
  await save.click();
  await expect.poll(async () => ((await spotOf())?.north ?? 0) > ((await spotOf())?.south ?? 0)).toBe(true);

  await edit();
  await dialog.getByRole("button", { name: "Use the address" }).click();
  await expect.poll(spotOf).toBeUndefined();
});

test("a street address gets a pin even when Google doesn't know the name", async ({ page }) => {
  const asked = await standInForGoogle(page, (wanted) =>
    wordsOf(wanted).startsWith("3 River Street") ? { latitude: 35, longitude: 135.77 } : null,
  );
  const trip = structuredClone(sampleTrip);
  for (const activity of trip.activities)
    if (activity.name === "Riverside soba") activity.address = "3 River Street";
  await open(page, trip);
  await button(page, "Map").click();
  await expect(pin(page, "Riverside soba")).toBeVisible();
  expect(asked.positions.flat().map(wordsOf)).toContain("Riverside soba, 3 River Street, Kyoto");
});

test("the map opens on all stops, also when one is known before the others or details are open", async ({
  page,
}) => {
  await standInForGoogle(page, () => ({ latitude: 35, longitude: 135.77 }));
  const late = Promise.withResolvers<void>();
  await page.route("**/api/map/positions", async (route) => {
    await late.promise;
    await route.fallback();
  });
  const trip = structuredClone(withAddresses);
  for (const activity of trip.activities)
    if (activity.name === "Kiyomizu-dera")
      activity.spot = { south: 35.05, west: 135.77, north: 35.05, east: 135.77 };
  await open(page, trip);
  await page
    .locator(".ag-scroll")
    .getByRole("button", { name: /^Kiyomizu-dera,/ })
    .click();
  await button(page, "Map").click();
  await expect(pin(page, "Kiyomizu-dera")).toBeVisible();
  late.resolve();
  await expect(pin(page, "Morning coffee")).toBeVisible();
  const middle = async (at: Locator) => {
    const { y, height } = (await at.boundingBox())!;
    return y + height / 2;
  };
  const map = await middle(section(page));
  const fromMiddle = (name: string) => async () =>
    Math.sign(Math.round((await middle(pin(page, name))) - map));
  await expect.poll(fromMiddle("Kiyomizu-dera")).toBe(-1);
  await expect.poll(fromMiddle("Morning coffee")).toBe(1);
  await expect(pin(page, "Kiyomizu-dera")).toBeInViewport();
  await expect(pin(page, "Morning coffee")).toBeInViewport();
});

test("coordinates in the address become a pin without asking Google", async ({ page }) => {
  const asked = await standInForGoogle(page, kyoto);
  await open(page, sampleTrip);
  await page
    .locator(".ag-scroll")
    .getByRole("button", { name: /^Riverside soba,/ })
    .click();
  await page.getByRole("button", { name: /^Address/ }).click();
  await page.getByRole("combobox", { name: "Address" }).fill("35.0037, 135.7751");
  await button(page, "Done").click();
  await button(page, "Map").click();
  await expect(pin(page, "Riverside soba")).toBeVisible();
  const soba = (await read(page)).activities.find(({ name }) => name === "Riverside soba");
  expect(soba?.spot).toEqual({ south: 35.0037, west: 135.7751, north: 35.0037, east: 135.7751 });
  expect(asked.positions.flat().map(wordsOf).join()).not.toContain("Riverside soba");
});

test("what has no pin is listed, and its address can be filled in from there", async ({ page }) => {
  await standInForGoogle(page, kyoto);
  await page.route("**/api/map/suggestions", (route) =>
    route.fulfill({ json: [{ placeId: "soba", name: "Riverside soba", area: "Arashiyama" }] }),
  );
  await page.route("**/api/map/place", (route) =>
    route.fulfill({ json: { address: "3 River Street", region: "Kyoto", subRegion: "Arashiyama" } }),
  );
  await open(page, withAddresses);
  await button(page, "Map").click();
  await page.getByText(/^Not on the map · 1$/).click();
  await button(page, "Find place for Riverside soba").click();
  await page.getByRole("combobox", { name: "Address" }).fill("Riverside");
  await page.getByRole("option", { name: /Riverside soba/ }).click();
  await expect(page.getByRole("combobox", { name: "Address" })).toHaveValue("3 River Street");
  await button(page, "Done").click();
  await expect(page.getByText(/^Not on the map/)).toHaveCount(0);
  await expect(pin(page, "Riverside soba")).toBeVisible();
  const soba = (await read(page)).activities.find(({ name }) => name === "Riverside soba");
  expect(soba).toMatchObject({ placeId: "soba", address: "3 River Street", region: "Kyoto" });
});

test("an address keeps the area somebody entered, and a switch offers Google's without moving anything", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.route("**/api/map/suggestions", (route) =>
    route.fulfill({ json: [{ placeId: "castle", name: "Osaka Castle", area: "Osaka, Japan" }] }),
  );
  const answer = Promise.withResolvers<void>();
  await page.route("**/api/map/place", async (route) => {
    await answer.promise;
    await route.fulfill({ json: { address: "1 Osakajo, Osaka", region: "Osaka", subRegion: "" } });
  });
  await open(page, sampleTrip);
  await page
    .locator(".ag-scroll")
    .getByRole("button", { name: /^Riverside soba,/ })
    .click();
  await page.getByRole("button", { name: /^Address/ }).click();
  const region = page.getByRole("combobox", { name: "Region", exact: true });
  const subRegion = page.getByRole("combobox", { name: "Subregion" });
  await page.getByRole("combobox", { name: "Address" }).fill("osaka");
  await page.getByRole("option", { name: /Osaka Castle/ }).click();
  const places = () =>
    Promise.all(
      [region, button(page, "Done"), button(page, "Edit on map")].map(
        async (at) => (await at.boundingBox())!.y,
      ),
    );
  const before = await places();
  answer.resolve();
  await expect(button(page, "Yours")).toHaveAttribute("aria-pressed", "true");
  expect(await places()).toEqual(before);
  await expect(region).toHaveValue("Kyoto");
  await expect(subRegion).toHaveValue("Arashiyama");
  await button(page, "Google’s").click();
  await expect(region).toHaveValue("Osaka");
  await expect(subRegion).toHaveValue("");
  await button(page, "Yours").click();
  await expect(subRegion).toHaveValue("Arashiyama");
  await button(page, "Done").click();
  const soba = (await read(page)).activities.find(({ name }) => name === "Riverside soba");
  expect(soba).toMatchObject({ address: "1 Osakajo, Osaka", region: "Kyoto", subRegion: "Arashiyama" });
});

test("the Address line says when the map found nothing, and not when Google couldn't answer", async ({
  page,
}) => {
  await standInForGoogle(page, kyoto);
  let trouble: { limited: boolean; failed?: true } | undefined = { limited: false, failed: true };
  await page.route("**/api/map/positions", (route) => {
    const { wanted } = route.request().postDataJSON() as { wanted: Wanted[] };
    return trouble
      ? route.fulfill({ json: { positions: wanted.map(() => null), ...trouble } })
      : route.fallback();
  });
  await open(page, withAddresses);
  const details = async (name: string) => {
    await page
      .locator(".ag-scroll")
      .getByRole("button", { name: RegExp("^" + name + ",") })
      .click();
    await expect(page.getByRole("heading", { name })).toBeVisible();
  };
  const address = page.getByRole("button", { name: /^Address/ });
  await details("Riverside soba");
  await expect(address).not.toContainText("Not on the map");
  await button(page, "Map").click();
  await expect(page.getByText("Some places couldn’t be loaded.")).toBeVisible();
  await expect(address).not.toContainText("Not on the map");
  trouble = { limited: true };
  await button(page, "Retry").click();
  await expect(page.getByText("Some places are missing for now.")).toBeVisible();
  await expect(address).not.toContainText("Not on the map");
  trouble = undefined;
  await page.reload();
  await button(page, "Map").click();
  await expect(pin(page, "Kiyomizu-dera")).toBeVisible();
  await details("Riverside soba");
  await expect(address).toContainText("Not on the map");
  await details("Kiyomizu-dera");
  await expect(address).not.toContainText("Not on the map");
});

test("a name suggests places, and the chosen one is saved with its address and area", async ({ page }) => {
  await page.route("**/api/map/suggestions", (route) =>
    route.fulfill({ json: [{ placeId: "market", name: "Nishiki Market", area: "Nakagyo, Kyoto" }] }),
  );
  await page.route("**/api/map/place", (route) =>
    route.fulfill({ json: { address: "609 Nishi", region: "Kyoto", subRegion: "Nakagyo" } }),
  );
  await open(page, sampleTrip);
  await button(page, "New activity").click();
  await page.getByRole("combobox", { name: "Name" }).fill("nishiki");
  await page.getByRole("option", { name: /Nishiki Market/ }).click();
  await expect(page.getByText("609 Nishi")).toBeVisible();
  await button(page, "Save activity").click();
  await expect(page.getByRole("button", { name: /Nishiki Market Kyoto · Nakagyo/ })).toBeVisible();
  const market = (await read(page)).activities.find(({ name }) => name === "Nishiki Market");
  expect(market).toMatchObject({
    placeId: "market",
    address: "609 Nishi",
    region: "Kyoto",
    subRegion: "Nakagyo",
  });
});

test("the Activities page shows what the search leaves on a map", async ({ page }) => {
  await standInForGoogle(page, kyoto);
  await open(page, sampleTrip);
  await button(page, "Activities").click();
  await expect(section(page)).toHaveCount(0);
  await button(page, "Map view").click();
  await expect(pin(page, "Kiyomizu-dera")).toHaveAccessibleName(/Apr 5/);
  await expect(pin(page, "Kyoto Railway Museum")).toHaveAccessibleName("Kyoto Railway Museum, Unplanned");
  await page.getByLabel("Search activities").fill("museum");
  await expect(pin(page, "Kiyomizu-dera")).toHaveCount(0);
  await expect(pin(page, "Kyoto Railway Museum")).toBeVisible();
  await page.getByLabel("Search activities").fill("nothing like this");
  await expect(section(page).getByText("No matching activities.")).toBeVisible();
});

test("the map says when its limit is reached or it can't be loaded, and the plans stay", async ({ page }) => {
  await standInForGoogle(page, kyoto);
  const counting = "**/rest/v1/rpc/itinit_count_map_requests";
  await page.route(counting, (route) => route.fulfill({ status: 500, json: { message: "Down" } }));
  await open(page, sampleTrip);
  await button(page, "Map").click();
  await expect(section(page)).toContainText("can’t be reached right now");
  await page.unroute(counting);
  await page.route(counting, (route) => route.fulfill({ json: 0 }));
  await section(page).getByRole("button", { name: "Try again" }).click();
  await expect(section(page)).toContainText("limit is reached for now");
  await expect(page.locator(".ag-scroll").getByRole("button", { name: /^Kiyomizu-dera,/ })).toBeVisible();
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test("One day shows that day's stops full screen and goes back to the calendar", async ({ page }) => {
    await standInForGoogle(page, kyoto);
    await open(page, sampleTrip);
    await expect(button(page, "Map")).toHaveCount(0);
    await button(page, "View: Whole trip").tap();
    await button(page, "One day").tap();
    await button(page, "Map").tap();
    await expect(pin(page, "Kiyomizu-dera")).toBeVisible();
    await expect(page.locator(".ag-scroll")).toBeHidden();
    await page
      .getByRole("navigation", { name: "Days" })
      .getByRole("button", { name: /Apr(il)? 6/ })
      .tap();
    await expect(pin(page, "Tenryu-ji gardens")).toBeVisible();
    await expect(pin(page, "Kiyomizu-dera")).toHaveCount(0);
    await button(page, "Map").tap();
    await expect(
      page.locator(".ag-scroll").getByRole("button", { name: /^Tenryu-ji gardens,/ }),
    ).toBeVisible();
  });
});
