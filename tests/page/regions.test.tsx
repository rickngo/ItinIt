import { beforeEach, expect, test } from "vitest";
import { regionNames } from "../../lib/model";
import { sampleTrip } from "../../lib/sampleTrip";
import { manyRegions } from "../trips";
import { click, field, open, read, screen, user, waitFor } from "./app";

const name = "Kiyomizu-dera";
const region = async () => (await read()).activities.find((a) => a.name.startsWith(name))!.region;
const regions = async () => regionNames(await read());
async function typeRegion(text: string) {
  await click(RegExp(`^Edit region for ${name}`));
  const input = await field(RegExp("^Region for " + name));
  await user.clear(input);
  await user.type(input, text);
  return input;
}

let before: string[];
beforeEach(async () => {
  await open(manyRegions(sampleTrip));
  await click("Activities");
  before = await regions();
});

test("the arrow keys and Enter choose a region from the list, not the letters typed so far", async () => {
  await typeRegion("Saky");
  await user.keyboard("{ArrowDown}{Enter}");
  await waitFor(async () => expect(await region()).toBe("Sakyo"));
  expect(await regions()).toEqual(before);
});

test("Escape while typing a region leaves it as it was", async () => {
  const was = await region();
  const input = await typeRegion("Nowhere");
  await user.keyboard("{Escape}{Escape}");
  await waitFor(() => expect(input.isConnected).toBe(false));
  await new Promise((resolve) => setTimeout(resolve, 600));
  expect(await region()).toBe(was);
  expect(await regions()).toEqual(before);
});

test("a region is saved when its field is left with Enter, Tab, a click elsewhere or Back", async () => {
  for (const [text, leave] of [
    ["Uji", () => user.keyboard("{Enter}")],
    ["Ohara", () => user.tab()],
    ["Kurama", async () => user.click(await screen.findByRole("heading", { name: "Activities" }))],
    ["Arashiyama", async () => history.back()],
  ] as const) {
    await typeRegion(text);
    await leave();
    await waitFor(async () => expect(await region()).toBe(text));
  }
});
