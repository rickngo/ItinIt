import { beforeEach, expect, test, vi } from "vitest";
import { sampleTrip } from "../../lib/sampleTrip";
import { mapListZip, place, placeIds, wantToGo } from "../mapListFile";
import {
  button,
  click,
  copyTrip,
  failNextSave,
  field,
  intercept,
  noAddWindow,
  open,
  popup,
  read,
  screen,
  tick,
  user,
  waitFor,
  within,
} from "./app";

vi.mock("../../lib/map/key", () => ({ mapKey: "fixture", mapConfigured: true }));

const answers: Record<string, string[]> = {
  [placeIds.phantasialand]: ["amusement_park"],
  [placeIds.cafe]: ["cafe", "food"],
  [placeIds.inn]: ["lodging", "restaurant"],
};
let asked: string[][] = [];
let limited = false;
let broken = false;
let held = Promise.resolve();

function answerPlaces() {
  const real = globalThis.fetch;
  vi.spyOn(globalThis, "fetch").mockImplementation((input, init) => {
    const url = String(input instanceof Request ? input.url : input);
    if (!url.endsWith("/api/map/places")) return real(input, init);
    const { placeIds } = JSON.parse(String(init?.body)) as { placeIds: string[] };
    asked.push(placeIds);
    if (broken) return Promise.resolve(new Response("", { status: 502 }));
    const places = (limited ? placeIds.slice(0, 1) : placeIds).map((placeId) => ({
      placeId,
      details: {
        address: placeId.slice(4, 8) + " Street, Kyoto",
        region: "Kyoto",
        subRegion: "",
        types: answers[placeId] ?? [],
      },
    }));
    return held.then(() => Response.json({ places, limited }));
  });
}
beforeEach(() => {
  vi.restoreAllMocks();
  asked = [];
  limited = broken = false;
  held = Promise.resolve();
  answerPlaces();
});

const rows = async () => within(await popup()).findAllByRole("listitem");
const old = new Set(sampleTrip.activities.map(({ name }) => name));
const added = async () =>
  (await read()).activities.filter(({ name }) => !old.has(name)).sort((a, b) => a.name.localeCompare(b.name));
const noAlert = async () => expect(within(await popup()).queryByRole("alert")).toBeNull();

async function start(section = "Activities", trip = copyTrip(sampleTrip)) {
  await open(trip);
  await click(section);
  await click("Import Google Maps list");
}
async function choose(bytes = mapListZip(), name = "takeout.zip") {
  const input = (await popup()).querySelector<HTMLInputElement>("input[type=file]")!;
  await user.upload(input, new File([bytes.slice().buffer], name));
}

test("a list adds activities, food and places to stay together, and one Undo takes them back", async () => {
  await start();
  await choose();
  expect(await rows()).toHaveLength(4);
  await click("Add 4 places");
  await noAddWindow();
  await screen.findByText("3 activities and 1 place to stay added");
  expect(asked).toEqual([[placeIds.phantasialand, placeIds.cafe, placeIds.inn]]);
  expect(await added()).toMatchObject([
    { name: "Blue Door", kind: "food", subcategory: "Café", notes: "Olive liked it" },
    { name: "Dropped pin", kind: "activity", address: "35.0037, 135.7751" },
    {
      name: "Phantasialand",
      kind: "activity",
      subcategory: "Entertainment",
      region: "Kyoto",
      placeId: placeIds.phantasialand,
      notes: 'Go early, "before 9"\nBring snacks',
    },
    { name: "Riverside Inn", kind: "stay", address: "AwAA Street, Kyoto" },
  ]);
  expect(await screen.findByRole("heading", { name: /Recently added · 3/ })).toBeTruthy();
  await click("Undo");
  await waitFor(async () => expect(await added()).toEqual([]));
});

test("what is already in the trip starts unticked and is looked up only when it is ticked", async () => {
  const trip = copyTrip(sampleTrip);
  Object.assign(trip.activities[0]!, { placeId: placeIds.cafe });
  Object.assign(trip.activities[1]!, { name: "phantasialand", placeId: undefined });
  await start("Stays", trip);
  await choose();
  expect((await rows()).map((row) => row.textContent?.includes("Already in your trip"))).toEqual([
    true,
    true,
    false,
    false,
  ]);
  await button("Add 2 places", await popup());
  expect(asked).toEqual([[placeIds.inn]]);
  await tick("Add Blue Door", await popup());
  await button("Add 3 places", await popup());
  expect(asked).toEqual([[placeIds.inn], [placeIds.cafe]]);
  await tick("Choose all", await popup());
  await tick("Choose all", await popup());
  await click("Add 0 places", await popup());
  expect((await within(await popup()).findByRole("alert")).textContent).toBe("Choose at least one place.");
});

test("a name and kind can be changed first", async () => {
  await start();
  await choose();
  await click(/^Riverside Inn/, await popup());
  const window = await popup();
  await user.type(await field("Name", window), " restaurant");
  await click("Food & drink", window);
  await click("Bar", window);
  await click("Done", window);
  await click("Add 4 places", await popup());
  await screen.findByText("4 activities added");
  expect((await added())[3]).toMatchObject({
    name: "Riverside Inn restaurant",
    kind: "food",
    subcategory: "Bar",
  });
});

test("several lists are chosen from, and closing the window keeps them without asking Google again", async () => {
  await start();
  await choose(mapListZip({ "Want to go": wantToGo, Food: wantToGo.split("\r\n").slice(0, 4).join("\r\n") }));
  await click(/^Food/, await popup());
  await user.keyboard("{Escape}");
  await noAddWindow();
  await click("Import Google Maps list");
  await click("Lists", await popup());
  await click(/^Want to go/, await popup());
  await button("Add 4 places", await popup());
  expect(asked.flat()).toHaveLength(new Set(asked.flat()).size);
});

test("at Google’s limit, or without an answer, places can be added without an address", async () => {
  limited = true;
  await start();
  await choose();
  expect((await within(await popup()).findByRole("alert")).textContent).toMatch(/limit is reached for now/);
  await button("Add 4 places", await popup());
  limited = false;
  broken = true;
  const noted = vi.spyOn(console, "error").mockImplementation(() => {});
  await click("Lists", await popup());
  await click(/^Want to go/, await popup());
  await waitFor(async () =>
    expect((await within(await popup()).findByRole("alert")).textContent).toMatch(/can’t be reached/),
  );
  noted.mockRestore();
  broken = false;
  await click("Lists", await popup());
  await click(/^Want to go/, await popup());
  await waitFor(noAlert);
  await click("Add 4 places", await popup());
  await screen.findByText("3 activities and 1 place to stay added");
});

test("a file without places says so, and a failed save can be retried", async () => {
  await start();
  await choose(new TextEncoder().encode("PK broken"), "takeout.zip");
  expect((await within(await popup()).findByRole("alert")).textContent).toMatch(
    /No saved places in this file/,
  );
  await choose();
  await rows();
  await button("Add 4 places", await popup());
  failNextSave("The save failed.");
  await click("Add 4 places", await popup());
  await click("Retry");
  await waitFor(async () => expect(await added()).toHaveLength(4));
  intercept();
});

test("choosing another list stops looking up the one before, after the group that is under way", async () => {
  const places = (from: number, count: number) =>
    Array.from({ length: count }, (_, i) => {
      const name = "Place " + (from + i);
      return `${name},,${place(name, "0x1:0x" + (from + i).toString(16))},,`;
    });
  const list = (rows: string[]) => ["Title,Note,URL,Tags,Comment", ...rows].join("\r\n");
  const long = places(1, 60);
  let answer = () => {};
  held = new Promise((resolve) => (answer = resolve));
  await start();
  await choose(mapListZip({ Long: list(long), Short: list([...long.slice(40, 42), ...places(100, 1)]) }));
  await click(/^Long/, await popup());
  await click("Lists", await popup());
  await click(/^Short/, await popup());
  expect(asked.map((ids) => ids.length)).toEqual([25, 3]);
  answer();
  await button("Add 3 places", await popup());
  await waitFor(async () =>
    expect(await button("Add 3 places", await popup())).toHaveProperty("disabled", false),
  );
  await click("Lists", await popup());
  expect(asked).toHaveLength(2);
  await click(/^Long/, await popup());
  await waitFor(async () =>
    expect(await button("Add 60 places", await popup())).toHaveProperty("disabled", false),
  );
  expect(asked.slice(2).flat()).toHaveLength(33);
  expect(new Set(asked.flat()).size).toBe(61);
});
