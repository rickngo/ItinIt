import { expect, type Page } from "@playwright/test";
import { open, test } from "./app";
import { mapListZip, placeIds } from "./mapListFile";

const types: Record<string, string[]> = {
  [placeIds.phantasialand]: ["amusement_park"],
  [placeIds.cafe]: ["cafe"],
  [placeIds.inn]: ["lodging"],
};
const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name, exact: true });
const list = (page: Page) => button(page, "Import Google Maps list");

async function answerPlaces(page: Page) {
  await page.route("**/api/map/places", (route) => {
    const { placeIds } = route.request().postDataJSON() as { placeIds: string[] };
    const details = { address: "1 Hill, Kyoto", region: "Kyoto", subRegion: "Gion" };
    return route.fulfill({
      json: {
        places: placeIds.map((placeId) => ({ placeId, details: { ...details, types: types[placeId] } })),
        limited: false,
      },
    });
  });
}

async function choose(page: Page) {
  const chooser = page.waitForEvent("filechooser");
  await button(page, "Choose file").click();
  const buffer = Buffer.from(mapListZip());
  await (await chooser).setFiles({ name: "takeout.zip", mimeType: "application/zip", buffer });
}

for (const [device, size] of [
  ["desktop", { width: 1440, height: 900 }],
  ["phone", { width: 390, height: 780 }],
] as const)
  test(`importing a list keeps the window and its button in place on a ${device}, and gives the focus back`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    await answerPlaces(page);
    await open(page);
    await button(page, "Activities").click();
    await list(page).click();
    const main = button(page, "Choose file");
    const before = await main.boundingBox();
    await choose(page);
    const add = button(page, "Add 4 places");
    await expect(add).toBeEnabled();
    const now = (await add.boundingBox())!;
    expect(now.y + now.height).toBeCloseTo(before!.y + before!.height, 0);
    await page.getByRole("checkbox", { name: "Add Blue Door" }).press("Space");
    await expect(button(page, "Add 3 places")).toBeEnabled();
    await page.keyboard.press("Escape");
    await expect(page.locator(".add-window")).toHaveCount(0);
    await expect(list(page)).toBeFocused();
  });
