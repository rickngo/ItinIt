import { afterAll, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { POST as findPlace } from "../../app/api/map/place/route";
import { POST as findPlaces } from "../../app/api/map/places/route";
import { POST as findPositions } from "../../app/api/map/positions/route";
import { POST as suggest } from "../../app/api/map/suggestions/route";
import { newId, pinAt, type Trip } from "../../lib/model";
import { sampleTrip } from "../../lib/sampleTrip";
import { database, invite, rpc, uid } from "../cloudFixture";
import { createTrip } from "../saving";
import { copyTrip } from "../trips";

vi.mock("../../lib/map/key", () => ({ mapKey: "fixture", mapConfigured: true }));

type Google = {
  url: string;
  body: { textQuery?: string; input?: string; locationBias?: object };
  fields: string | null;
};
let asked: Google[] = [];
let counted: { p_id: string; p_kind: string; p_wanted: number }[] = [];
let google: (request: Google) => Response;
const real = globalThis.fetch;
const kyoto = { latitude: 35.01, longitude: 135.77 };
const pin = pinAt(kyoto);
const viewport = { low: { latitude: 35, longitude: 135.77 }, high: { latitude: 35.01, longitude: 135.78 } };
const area = { south: 35, west: 135.77, north: 35.01, east: 135.78 };

beforeAll(() => {
  globalThis.fetch = (input, init) => {
    const url = String(input instanceof Request ? input.url : input);
    const body = init?.body ? JSON.parse(String(init.body)) : {};
    if (url.endsWith("itinit_count_map_requests")) counted.push(body);
    if (!url.startsWith("https://places.googleapis.com/")) return real(input, init);
    const request = { url, body, fields: new Headers(init?.headers).get("X-Goog-FieldMask") };
    asked.push(request);
    return Promise.resolve(google(request));
  };
});
afterAll(() => {
  globalThis.fetch = real;
});
beforeEach(() => {
  asked = [];
  counted = [];
  google = ({ url }) =>
    Response.json(
      url.endsWith(":searchText") ? { places: [{ id: "found" }] } : { location: kyoto, suggestions: [] },
    );
});

async function start(n: number) {
  const trip = copyTrip(sampleTrip);
  await createTrip(n, trip, rpc);
  return trip;
}

const ask = (route: typeof suggest, n: number, body: object) =>
  route(
    new Request("http://app.test/api/map", {
      method: "POST",
      headers: n ? { Authorization: "Bearer fictional-" + n } : {},
      body: JSON.stringify(body),
    }),
  );
const positions = async (n: number, trip: Trip, wanted: object[]) =>
  (await ask(findPositions, n, { trip: trip.id, wanted })).json();

test("a position is asked from Google once, and then kept with the trip", async () => {
  const trip = await start(101);
  const wanted = [{ placeId: "one" }, { words: "Hana House, Kyoto" }, { placeId: "one" }];
  const answer = { positions: [pin, pin, pin], limited: false };
  expect(await positions(101, trip, wanted)).toEqual(answer);
  expect(asked).toHaveLength(3);
  expect(await positions(101, trip, wanted)).toEqual(answer);
  expect(asked).toHaveLength(3);
});

test("a place is looked up once, however often and in whichever words it is asked for", async () => {
  const trip = await start(111);
  google = ({ url }) =>
    Response.json(url.endsWith(":searchText") ? { places: [{ id: "one" }] } : { location: kyoto });
  const lookups = () => asked.filter(({ url }) => !url.endsWith(":searchText")).length;
  const typed = [{ words: "Hana House" }, { words: "Hana House, Kyoto" }];
  expect((await positions(111, trip, [{ placeId: "one" }, ...typed])).positions).toEqual([pin, pin, pin]);
  expect(lookups()).toBe(1);
  expect((await positions(111, trip, [{ words: "Hana" }])).positions).toEqual([pin]);
  expect(lookups()).toBe(1);
  const listed = await ask(findPlaces, 111, { trip: trip.id, placeIds: ["two", "two"] });
  expect((await listed.json()).places).toHaveLength(1);
  expect(lookups()).toBe(2);
});

test("a sign-in that has ended is told apart from a map that can’t be reached", async () => {
  const trip = await start(112);
  const before = globalThis.fetch;
  globalThis.fetch = () => Promise.resolve(Response.json({ message: "JWT expired" }, { status: 401 }));
  const answer = await ask(findPositions, 112, { trip: trip.id, wanted: [{ placeId: "one" }] });
  globalThis.fetch = before;
  expect(answer.status).toBe(401);
});

test("words that fit several places or none have no position, and aren’t looked up again", async () => {
  const trip = await start(102);
  for (const places of [[{ id: "a" }, { id: "b" }], []]) {
    asked = [];
    google = () => Response.json({ places });
    const wanted = [{ words: "Station " + places.length }];
    expect(await positions(102, trip, wanted)).toEqual({ positions: [null], limited: false });
    await positions(102, trip, wanted);
    expect(asked).toHaveLength(1);
  }
});

test("searches are counted apart from place lookups, and ask only for the ID, which is free", async () => {
  const trip = await start(110);
  google = ({ url, body }) =>
    url.endsWith(":searchText")
      ? Response.json({ places: body.textQuery === "Nowhere" ? [] : [{ id: "found" }] })
      : Response.json({ location: kyoto });
  const wanted = [{ placeId: "one" }, { words: "Hana House, Kyoto" }, { words: "Nowhere" }];
  expect((await positions(110, trip, wanted)).positions).toEqual([pin, pin, null]);
  expect(counted).toEqual([
    { p_id: trip.id, p_kind: "search", p_wanted: 2 },
    { p_id: trip.id, p_kind: "place", p_wanted: 2 },
  ]);
  const searches = asked.filter(({ url }) => url.endsWith(":searchText"));
  expect(searches.map(({ fields }) => fields)).toEqual(["places.id", "places.id"]);
  expect(asked).toHaveLength(4);
});

test("a neighborhood is kept as an area, and a subregion has a place only when it is one", async () => {
  const trip = await start(108);
  google = ({ url }) =>
    url.endsWith(":searchText")
      ? Response.json({ places: [{ id: "gion" }, { id: "shop" }] })
      : Response.json({
          location: kyoto,
          viewport,
          types: url.includes("/gion") ? ["neighborhood"] : ["store"],
        });
  const wanted = [
    { placeId: "gion" },
    { placeId: "shop" },
    { area: "Gion, Kyoto" },
    { words: "Gion, Kyoto" },
  ];
  expect((await positions(108, trip, wanted)).positions).toEqual([area, pin, area, null]);
  google = ({ url }) =>
    Response.json(url.endsWith(":searchText") ? { places: [{ id: "shop" }] } : { location: kyoto, viewport });
  expect((await positions(108, trip, [{ area: "Nowhere, Kyoto" }])).positions).toEqual([null]);
});

test("one place that Google can’t find leaves the others on the map, and is tried again later", async () => {
  const trip = await start(103);
  const noted = vi.spyOn(console, "error").mockImplementation(() => {});
  google = ({ url }) =>
    url.endsWith("/gone") ? new Response("", { status: 404 }) : Response.json({ location: kyoto });
  const wanted = [{ placeId: "gone" }, { placeId: "here" }];
  expect(await positions(103, trip, wanted)).toEqual({ positions: [null, pin], limited: false });
  expect(noted).toHaveBeenCalled();
  noted.mockRestore();
  asked = [];
  await positions(103, trip, wanted);
  expect(asked.map(({ url }) => url)).toEqual([expect.stringContaining("/gone")]);
});

test("suggestions look around the trip’s destination, and a chosen place fills in its area", async () => {
  const trip = await start(104);
  const session = newId();
  google = ({ url }) =>
    url.endsWith(":searchText")
      ? Response.json({ places: [{ id: "kyoto" }] })
      : url.endsWith(":autocomplete")
        ? Response.json({
            suggestions: [
              {
                placePrediction: {
                  placeId: "nishiki",
                  structuredFormat: {
                    mainText: { text: "Nishiki Market" },
                    secondaryText: { text: "Kyoto" },
                  },
                },
              },
            ],
          })
        : Response.json({
            formattedAddress: "Nakagyo Ward, Kyoto, Japan",
            location: kyoto,
            addressComponents: [
              { longText: "Nakagyo Ward", types: ["sublocality_level_1", "political"] },
              { longText: "Kyoto", types: ["locality", "political"] },
            ],
          });
  const suggestions = await ask(suggest, 104, { trip: trip.id, near: "Kyoto", words: "nish", session });
  expect(await suggestions.json()).toEqual([{ placeId: "nishiki", name: "Nishiki Market", area: "Kyoto" }]);
  expect(asked.at(-1)?.body.locationBias).toEqual({ circle: { center: kyoto, radius: 50_000 } });
  const place = await ask(findPlace, 104, { trip: trip.id, placeId: "nishiki", session });
  expect(await place.json()).toEqual({
    address: "Nakagyo Ward, Kyoto, Japan",
    region: "Kyoto",
    subRegion: "Nakagyo Ward",
  });
  asked = [];
  expect(await positions(104, trip, [{ placeId: "nishiki" }])).toEqual({
    positions: [pin],
    limited: false,
  });
  expect(asked).toEqual([]);
});

test("the places of a list are looked up once each, keep their position, and stop at the limit", async () => {
  const trip = await start(109);
  const noted = vi.spyOn(console, "error").mockImplementation(() => {});
  google = ({ url }) =>
    url.includes("/gone")
      ? new Response("", { status: 404 })
      : Response.json({ formattedAddress: "1 Hill, Kyoto", location: kyoto, types: ["cafe"] });
  const look = async (placeIds: string[]) => (await ask(findPlaces, 109, { trip: trip.id, placeIds })).json();
  const details = { address: "1 Hill, Kyoto", region: "", subRegion: "", types: ["cafe"] };
  expect(await look(["one", "gone"])).toEqual({ places: [{ placeId: "one", details }], limited: false });
  noted.mockRestore();
  asked = [];
  expect(await positions(109, trip, [{ placeId: "one" }])).toEqual({ positions: [pin], limited: false });
  expect(asked).toEqual([]);
  google = ({ url }) =>
    url.includes("/three")
      ? new Response("", { status: 429 })
      : Response.json({ formattedAddress: "1 Hill, Kyoto", location: kyoto, types: ["cafe"] });
  expect(await look(["two", "three"])).toEqual({ places: [{ placeId: "two", details }], limited: true });
  expect((await ask(findPlaces, 109, { trip: trip.id, placeIds: Array(26).fill("x") })).status).toBe(400);
});

test("an error at Google is told apart from a place that isn’t there, and isn’t kept", async () => {
  const trip = await start(113);
  const noted = vi.spyOn(console, "error").mockImplementation(() => {});
  const wanted = [{ words: "Station" }];
  google = () => new Response("", { status: 500 });
  expect(await positions(113, trip, wanted)).toEqual({ positions: [null], limited: false, failed: true });
  google = () => Response.json({ places: [] });
  expect(await positions(113, trip, wanted)).toEqual({ positions: [null], limited: false });
  noted.mockRestore();
});

test("Google’s own limit is told apart from a failure", async () => {
  const trip = await start(105);
  google = () => new Response("", { status: 429 });
  expect(await positions(105, trip, [{ placeId: "one" }])).toEqual({ positions: [null], limited: true });
  const asking = { trip: trip.id, near: "", words: "nish", session: newId() };
  expect((await ask(suggest, 105, asking)).status).toBe(429);
  expect((await ask(suggest, 0, asking)).status).toBe(401);
});

test("only people on a trip read or keep its positions", async () => {
  const trip = await start(106);
  const noted = vi.spyOn(console, "error").mockImplementation(() => {});
  const session = newId();
  const about = { trip: trip.id, session, near: "", words: "nish", placeId: "one" };
  for (const [route, more] of [
    [findPositions, { wanted: [{ placeId: "one" }] }],
    [findPlaces, { placeIds: ["one"] }],
    [findPlace, {}],
    [suggest, {}],
  ] as const)
    expect((await ask(route, 107, { ...about, ...more })).status).toBe(403);
  noted.mockRestore();
  expect(asked).toEqual([]);
  await expect(rpc(107, "map_positions", trip.id, ["one"])).rejects.toThrow("Trip access required");
  await expect(rpc(107, "keep_map_positions", trip.id, [])).rejects.toThrow("Trip edit access required");
});

test("a day’s requests stop at 750 for one person and 1,500 for everyone, each kind on its own", async () => {
  const db = await database();
  const trip = copyTrip(sampleTrip);
  await createTrip(1, trip, db.rpc);
  for (const friend of [2, 3]) await invite(1, trip.id, friend, db.rpc);
  const count = (n: number, kind: string, wanted: number) =>
    db.rpc(n, "count_map_requests", trip.id, kind, wanted);
  expect(await count(1, "place", 500)).toBe(500);
  expect(await count(1, "place", 500)).toBe(250);
  expect(await count(1, "place", 1)).toBe(0);
  expect(await count(2, "place", 500)).toBe(500);
  expect(await count(3, "place", 500)).toBe(250);
  expect(await count(3, "place", 1)).toBe(0);
  expect(await count(3, "map", 1)).toBe(1);
  expect(await count(3, "search", 1)).toBe(1);
  await db.query("update itinit_private.map_requests set day=day-1");
  expect(await count(1, "place", 1)).toBe(1);
  await expect(count(1, "place", -5)).resolves.toBe(0);
  await expect(count(1, "photos", 1)).rejects.toThrow();
  await expect(count(0, "place", 1)).rejects.toThrow(/permission denied/);
  await db.close();
});

test("a month’s requests stop at 7,000, also after somebody deletes their account", async () => {
  const db = await database();
  const trip = copyTrip(sampleTrip);
  await createTrip(1, trip, db.rpc);
  const count = (kind: string, wanted: number) => db.rpc(1, "count_map_requests", trip.id, kind, wanted);
  const today = "(now() at time zone 'America/Los_Angeles')::date";
  const month = "date_trunc('month'," + today + ")::date";
  const anotherDay = "case when " + today + "=" + month + " then " + month + "+1 else " + month + " end";
  const used = (day: string, kind: string, requests: number) =>
    db.query("insert into itinit_private.map_requests values(" + day + ",$1,$2,$3)", [
      kind,
      uid(2),
      requests,
    ]);
  await used(month + "-1", "place", 7000);
  await used(anotherDay, "place", 6900);
  await db.query("delete from auth.users where id=$1", [uid(2)]);
  expect(await count("place", 150)).toBe(100);
  expect(await count("place", 1)).toBe(0);
  expect(await count("suggestions", 150)).toBe(150);
  await db.close();
});

test("a position is gone after 30 days", async () => {
  const db = await database();
  const trip = copyTrip(sampleTrip);
  await createTrip(1, trip, db.rpc);
  await db.rpc(
    1,
    "keep_map_positions",
    trip.id,
    JSON.stringify([{ key: "one", spot: pin }, { key: "one", spot: pin }, { key: "none" }]),
  );
  expect(await db.rpc(1, "map_positions", trip.id, ["one", "none", "other"])).toEqual([
    { key: "none", spot: null },
    { key: "one", spot: pin },
  ]);
  await db.query("update itinit_private.map_positions set found_at=now()-interval '31 days'");
  expect(await db.rpc(1, "map_positions", trip.id, ["one"])).toEqual([]);
  const [job] = (await db.query<{ command: string }>("select command from cron.job")).rows;
  await db.change(job!.command);
  expect((await db.query("select from itinit_private.map_positions")).rows).toEqual([]);
  await db.close();
});
