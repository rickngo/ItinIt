import { expect, test } from "vitest";
import { movedTo, widened } from "../../components/map/areas";
import { around, boxOf, dragged, spotOf } from "../../components/map/boxes";
import { type Values, withSettled, writeSpot } from "../../components/library/activityValues";
import { lookupsFor, mentions } from "../../components/map/lookups";
import { centerOf, coordinatesIn, isArea, isVague, pinAt, spot } from "../../lib/model";

const gion = { south: 35, west: 135.77, north: 35.008, east: 135.782 };
const pin = pinAt({ latitude: 35.0037, longitude: 135.7751 });

test("coordinates in an address are a pin, and other numbers aren't", () => {
  for (const text of ["35.0037, 135.7751", " (35.0037,135.7751) ", "35.0037°, 135.7751°"])
    expect(coordinatesIn(text)).toEqual(pin);
  for (const text of ["35, 135", "95.1, 10.2", "35.0037", "3.5, 10.2 River Street", ""])
    expect(coordinatesIn(text)).toBeUndefined();
});

test("a place is looked up by what somebody chose, then the address, then the subregion", () => {
  const walk = { title: "Walk through Gion", location: "Hanamikoji", region: "Kyoto", subRegion: "Gion" };
  const area = { area: "Gion, Kyoto" };
  expect(lookupsFor(walk).wanted).toEqual([{ words: "Walk through Gion, Hanamikoji, Kyoto" }, area]);
  expect(lookupsFor({ ...walk, placeId: "one" }).wanted).toEqual([{ placeId: "one" }, area]);
  expect(lookupsFor({ ...walk, placeId: "one", spot: pin })).toEqual({ spot: pin, wanted: [] });
  expect(lookupsFor({ title: "Walk", location: "", region: "Kyoto" }).wanted).toEqual([]);
});

test("an address that is only the region or subregion isn't looked up, because Google would guess", () => {
  const coffee = { title: "Morning coffee", region: "Kyoto", subRegion: "Higashiyama" };
  for (const location of ["", "Higashiyama", "higashiyama, Kyoto", " Kyoto "])
    expect(lookupsFor({ ...coffee, location }).wanted).toEqual([]);
});

test("a numbered address is also looked up without the name, which Google may not know", () => {
  const gardens = { title: "Temple gardens", region: "Kyoto" };
  expect(lookupsFor({ ...gardens, location: "2 Teapot Lane" }).wanted).toEqual([
    { words: "Temple gardens, 2 Teapot Lane, Kyoto" },
    { words: "2 Teapot Lane, Kyoto" },
  ]);
  expect(lookupsFor({ ...gardens, location: "Teapot Lane" }).wanted).toEqual([
    { words: "Temple gardens, Teapot Lane, Kyoto" },
  ]);
});

test("a subregion is only looked up when the name is about it", () => {
  const coffee = { title: "Morning coffee", location: "", region: "Kyoto", subRegion: "Gion" };
  expect(lookupsFor(coffee).wanted).toEqual([]);
  expect(mentions("Walk through GION", "Gion")).toBe(true);
  expect(mentions("祇園散歩", "祇園")).toBe(true);
  expect(mentions("Region museum, then Gion", "Gion")).toBe(true);
  for (const place of ["Gion", "", undefined]) expect(mentions("Region museum", place)).toBe(false);
});

test("a whole city or district is too vague, a neighborhood isn't", () => {
  expect(isVague({ south: 34.97, west: 135.765, north: 35.011, east: 135.791 })).toBe(true);
  expect(isVague({ south: 34.875, west: 135.702, north: 34.977, east: 135.879 })).toBe(true);
  expect(isVague(gion)).toBe(false);
  expect(isVague({ south: 34.87, west: 135.55, north: 35.32, east: 135.87 })).toBe(true);
});

const values = (more: Partial<Values>) => ({ location: "", placeId: "", spot: "", ...more }) as Values;
const typed = (location: string, now: Partial<Values>, saved: Partial<Values> = now) =>
  withSettled({ location }, values(now), values(saved));

test("your own pin goes with the old address, and stays when the address only describes it", () => {
  const mine = writeSpot(pin);
  expect(typed("2 New St", { location: "1 Old St", spot: mine })).toMatchObject({ placeId: "", spot: "" });
  expect(
    typed("1 Old St", { location: "2", spot: "" }, { location: "1 Old St", placeId: "a", spot: mine }),
  ).toEqual({
    location: "1 Old St",
    placeId: "a",
    spot: mine,
  });
  expect(typed("35.0037, 135.7751", { location: "1 Old St", placeId: "a" })).toMatchObject({
    placeId: "",
    spot: mine,
  });
  expect(typed("By the bridge", { location: "35.0037, 135.7751", spot: mine })).toMatchObject({ spot: mine });
  expect(typed("By the bridge", { spot: mine })).toMatchObject({ spot: mine });
  expect(typed("", { location: "1 Old St", spot: mine })).toMatchObject({ spot: "" });
});

const place = ({ latitude, longitude }: { latitude: number; longitude: number }) => ({
  x: longitude * 1000,
  y: latitude * -1000,
});
const positionAt = ({ x, y }: { x: number; y: number }) => ({ latitude: y / -1000, longitude: x / 1000 });

test("dragging moves the whole area or one corner, and a corner never passes the other side", () => {
  expect(spotOf(boxOf(gion, place), positionAt)).toEqual(gion);
  const box = around({ x: 100, y: 100 }, 50);
  expect(dragged(box, "all", { x: 5, y: -5 })).toEqual({ left: 55, top: 45, right: 155, bottom: 145 });
  expect(dragged(box, "top left", { x: -10, y: 10 })).toEqual({ left: 40, top: 60, right: 150, bottom: 150 });
  expect(dragged(box, "bottom right", { x: -500, y: -500 })).toEqual({
    left: 50,
    top: 50,
    right: 74,
    bottom: 74,
  });
});

test("a pin can become an area around it, also at the date line", () => {
  for (const center of [centerOf(pin), { latitude: -17.8, longitude: 179.999 }]) {
    const area = widened(center, 10);
    expect(isArea(area)).toBe(true);
    expect(spot.safeParse(area).success).toBe(true);
    expect(centerOf(area).latitude).toBeCloseTo(center.latitude, 4);
    expect(centerOf(area).longitude).toBeCloseTo(center.longitude, 4);
    const moved = movedTo({ latitude: 1, longitude: 2 }, area);
    expect(centerOf(moved).longitude).toBeCloseTo(2, 4);
    expect(moved.north - moved.south).toBeCloseTo(area.north - area.south, 4);
  }
  expect(movedTo({ latitude: 1, longitude: 2 }, pin)).toEqual(pinAt({ latitude: 1, longitude: 2 }));
});
