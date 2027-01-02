import { expect, test } from "vitest";
import { regionNames } from "../../lib/model";
import { sampleTrip } from "../../lib/sampleTrip";
import {
  button,
  change,
  click,
  dialog,
  done,
  field,
  fill,
  fireEvent,
  gone,
  line,
  open,
  openLine,
  openRow,
  read,
  row,
  says,
  screen,
  user,
  waitFor,
} from "./app";

async function start(trip = sampleTrip) {
  await open(trip);
  await click("Activities");
}

const suggestions = () => screen.queryAllByRole("option").map((o) => o.textContent);

test("Region lists every region, and Subregion only those of the chosen one", async () => {
  await start();
  await openRow("Evening on the Kamo River");
  await openLine("Address");
  const region = await field("Region");
  await user.click(region);
  expect(suggestions()).toEqual(["Kyoto", "Uji"]);
  await user.clear(region);
  await user.type(region, "uj");
  expect(suggestions()).toEqual(["Uji"]);
  await user.click(screen.getByRole("option", { name: "Uji" }));
  const subRegion = await field("Subregion");
  expect(subRegion.value).toBe("");
  await user.click(subRegion);
  expect(suggestions()).toEqual([]);
  await fill("Region", "");
  expect(await field("Subregion")).toHaveProperty("disabled", true);
  await user.click(await field("Region"));
  await user.click(screen.getByRole("option", { name: "Kyoto" }));
  await user.click(await field("Subregion"));
  expect(suggestions()).toEqual([
    "Arashiyama",
    "Downtown",
    "Fushimi",
    "Gion",
    "Higashiyama",
    "Sakyo",
    "Shimogyo",
  ]);
  await user.click(screen.getByRole("option", { name: "Sakyo" }));
  await done();
  await says(() => line("Address"), /Kyoto · Sakyo/);
});

test("another region clears the subregion in the same step, and half a name is never saved", async () => {
  await start();
  const kamo = async () => {
    const a = (await read()).activities.find((a) => a.name === "Evening on the Kamo River")!;
    return [a.region, a.subRegion];
  };
  await click("Edit region for Evening on the Kamo River");
  const region = await field("Region for Evening on the Kamo River");
  await user.clear(region);
  await user.type(region, "Osa");
  await new Promise((resolve) => setTimeout(resolve, 900));
  expect(await kamo()).toEqual(["Kyoto", "Downtown"]);
  await user.type(region, "ka{Enter}");
  await waitFor(async () => expect(await kamo()).toEqual(["Osaka", undefined]));
  expect(regionNames(await read())).toEqual(["Kyoto", "Osaka", "Uji"]);
  await click("Undo");
  await waitFor(async () => expect(await kamo()).toEqual(["Kyoto", "Downtown"]));
  expect(await button("Edit subregion for Evening on the Kamo River")).toHaveProperty("disabled", false);
});

test("a subregion saved without a region stays, and moves along to the first region it gets", async () => {
  const trip = structuredClone(sampleTrip);
  const kamo = trip.activities.find((a) => a.name === "Evening on the Kamo River")!;
  Object.assign(kamo, { region: undefined, subRegion: "Riverside" });
  await start(trip);
  expect(await button("Edit subregion for " + kamo.name)).toHaveProperty("disabled", true);
  await openRow(kamo.name);
  await change("Address", { Region: "Kyoto" });
  await says(() => line("Address"), /Kyoto · Riverside/);
});

test("an empty region or subregion says what to add, in the list, the panel and Stays", async () => {
  const trip = structuredClone(sampleTrip);
  const at = (name: string) => trip.activities.find((a) => a.name === name)!;
  delete at("Matcha parfait").subRegion;
  for (const name of ["Kyoto Railway Museum", "Hana House"])
    Object.assign(at(name), { region: undefined, subRegion: undefined });
  await start(trip);
  const cell = async (name: string) => (await button("Edit " + name)).textContent;
  expect(await cell("region for Kyoto Railway Museum")).toBe("Add region");
  expect(await cell("subregion for Kyoto Railway Museum")).toBe("");
  expect(await cell("subregion for Matcha parfait")).toBe("Add subregion");
  await openRow("Matcha parfait");
  await says(() => line("Address"), /Kyoto · Add subregion/);
  await click("Stays");
  await click("Add region to Hana House");
  const region = await field("Region");
  await waitFor(() => expect(document.activeElement).toBe(region));
  await fill("Region", "Kyoto");
  await done();
  await button("Add subregion to Hana House");
  await says(() => line("Address"), /Kyoto · Add subregion/);
});

test("no loose dot follows the region of a place to stay without a subregion", async () => {
  const trip = structuredClone(sampleTrip);
  delete trip.activities.find((a) => a.name === "Hana House")!.subRegion;
  await start(trip);
  await click("Stays");
  const prompt = await button("Add subregion to Hana House");
  expect(prompt.parentElement!.textContent).toBe("KyotoAdd subregion");
});

test("several activities get a subregion only within one region", async () => {
  await start();
  for (const name of ["Uji tea houses", "Kiyomizu-dera"])
    fireEvent.click((await row(name)).querySelector(".activity-title")!, { metaKey: true });
  await click("Edit activities");
  const subRegion = async () => field("Subregion", await dialog());
  expect(await subRegion()).toHaveProperty("disabled", true);
  await fill("Region", "Kyoto", await dialog());
  expect(await subRegion()).toHaveProperty("disabled", false);
  await fill("Subregion", "Gion", await dialog());
  await click("Apply changes");
  await gone(() => screen.queryByRole("dialog"));
  await waitFor(async () => {
    const changed = (await read()).activities.filter((a) => /^(Uji tea|Kiyomizu)/.test(a.name));
    expect(changed.map((a) => [a.region, a.subRegion])).toEqual(Array(2).fill(["Kyoto", "Gion"]));
  });
});
