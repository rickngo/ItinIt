import { expect, test } from "vitest";
import zones from "../../lib/data/airport-zones.json";
import names from "../../lib/data/airport-names.json";
import { suggestedPlaces } from "../../lib/suggestedPlaces";
import type { PlaceKind } from "../../lib/model";

const found = async (query: string, kind: PlaceKind = "airport") =>
  (await suggestedPlaces(query, kind)).map(({ name, area }) => name + ", " + area);
const codes = async (query: string) => (await suggestedPlaces(query, "airport")).map(({ name }) => name);

test("finds an airport by its code, before cities that start the same", async () => {
  expect((await found("yvr"))[0]).toBe("YVR, Vancouver Airport");
  expect((await suggestedPlaces(" YVR ", "airport"))[0]?.zones).toEqual(["America/Vancouver"]);
  const van = await codes("van");
  expect(van[0]).toBe("VAN");
  expect(van).toContain("YVR");
});

test("finds the airports of a city or by name, the large ones first", async () => {
  expect((await codes("Tokyo")).slice(0, 2).sort()).toEqual(["HND", "NRT"]);
  expect((await codes("heathrow"))[0]).toBe("LHR");
  expect(await found("charles de gaulle int")).toEqual(["CDG, Paris, Charles de Gaulle Airport"]);
  expect(await found("  ")).toEqual([]);
  expect(await found("zzzz")).toEqual([]);
});

test("other transport suggests towns, and an airport only for its whole code", async () => {
  expect((await found("yvr", "stop"))[0]).toBe("YVR, Vancouver Airport");
  const van = await found("van", "stop");
  expect(van[0]).toMatch(/^VAN, /);
  expect(van).toHaveLength(8);
  expect(van[1]).toBe("Van, Turkey");
  expect(await found("vancouver", "stop")).toEqual(await found("vancouver", "town"));
  expect((await found("yvr", "town")).join()).not.toContain("YVR");
});

test("every airport with a name has a time zone", () => {
  expect(Object.keys(names).filter((code) => !(code in zones))).toEqual([]);
});
