import { act, renderHook } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";
import { useSpots } from "../../components/map/useSpots";
import type { Wanted } from "../../lib/map/schema";
import { sampleTrip } from "../../lib/sampleTrip";
import {
  button,
  click,
  done,
  field,
  noWindow,
  noAddWindow,
  open,
  openLine,
  openRow,
  person,
  popup,
  read,
  screen,
  signIn,
  user,
  waitFor,
} from "./app";

vi.mock("../../lib/map/key", () => ({ mapKey: "fixture", mapConfigured: true }));

const market = { placeId: "market", name: "Nishiki Market", area: "Nakagyo, Kyoto" };
const address = { address: "609 Nishi", region: "Kyoto", subRegion: "Nakagyo" };
let asked: Wanted[][] = [];
let arrive = () => {};
let suggest: (words: string) => Promise<unknown> = () => Promise.resolve([market]);

beforeEach(() => {
  vi.restoreAllMocks();
  asked = [];
  suggest = () => Promise.resolve([market]);
  const arrived = new Promise<void>((resolve) => (arrive = resolve));
  const real = globalThis.fetch;
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const { pathname } = new URL(input instanceof Request ? input.url : input, location.href);
    const body = () => JSON.parse(String(init?.body)) as { words: string; wanted: Wanted[] };
    if (pathname === "/api/map/suggestions") return Response.json(await suggest(body().words));
    if (pathname === "/api/map/place") return arrived.then(() => Response.json(address));
    if (pathname !== "/api/map/positions") return real(input, init);
    const { wanted } = body();
    asked.push(wanted);
    await arrived;
    return Response.json({ positions: wanted.map(() => null), limited: false });
  });
});

const option = (name: RegExp) => screen.findByRole("option", { name });
const added = async () => (await read()).activities.find(({ name }) => name === market.name);

async function pickMarket() {
  await open(sampleTrip);
  await click("New activity");
  await user.type(await field("Name", await popup()), "nishiki");
  await user.click(await option(/Nishiki Market/));
}

test("adding right after choosing a place waits for its full address", async () => {
  await pickMarket();
  await click("Save activity", await popup());
  expect(await button("Save activity", await popup())).toHaveProperty("disabled", true);
  arrive();
  await noAddWindow();
  await waitFor(async () =>
    expect(await added()).toMatchObject({ placeId: "market", address: "609 Nishi", region: "Kyoto" }),
  );
});

test("Done in the Address window waits for the full address too", async () => {
  await open(sampleTrip);
  await click("Activities");
  await openRow("Kiyomizu-dera");
  const window = await openLine("Address");
  const input = await field("Address", window);
  await user.clear(input);
  await user.type(input, "nishiki");
  await user.click(await option(/Nishiki Market/));
  await done();
  expect(await button("Done", window)).toHaveProperty("disabled", true);
  arrive();
  await noWindow();
  await waitFor(async () =>
    expect((await read()).activities.find(({ placeId }) => placeId === "market")).toMatchObject({
      name: "Kiyomizu-dera",
      address: "609 Nishi",
    }),
  );
});

test("a new search doesn’t start with the suggestions of the one before", async () => {
  await pickMarket();
  let answer = (_: unknown) => {};
  suggest = () => new Promise((resolve) => (answer = resolve));
  const input = await field("Name", await popup());
  await user.clear(input);
  await user.type(input, "osaka");
  expect(screen.queryByRole("option", { name: /Nishiki/ })).toBeNull();
  await new Promise((resolve) => setTimeout(resolve, 400));
  expect(screen.queryByRole("option", { name: /Nishiki/ })).toBeNull();
  answer([{ placeId: "castle", name: "Osaka Castle", area: "Osaka" }]);
  await option(/Osaka Castle/);
});

test("a place that is already being looked up isn’t asked for again by another list", async () => {
  await signIn();
  const trip = { ...sampleTrip, id: person.id };
  const lookup = (words: string) => ({ wanted: [{ words }] });
  const [temple, tower] = [lookup("Temple"), lookup("Tower")];
  const map = renderHook(() => useSpots(trip, [temple], true));
  const list = renderHook(() => useSpots(trip, [temple, tower], true));
  await waitFor(() => expect(asked).toEqual([temple.wanted, tower.wanted]));
  await act(async () => arrive());
  await waitFor(() => expect(list.result.current.spots).toEqual([null, null]));
  expect(map.result.current.finding).toBe(false);
  expect(asked).toHaveLength(2);
});
