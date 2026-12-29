import { afterAll, beforeAll, expect, test } from "vitest";
import { z } from "zod";
import { decodeTrip } from "../../lib/model";
import { tripSchema } from "../../lib/model/schema";
import { joinPlans, personalEdit, reverseEdit } from "../../lib/planning";
import { row, rpc, database, uid } from "../cloudFixture";
import { everyDetail } from "../everyDetail";
import { copyTrip } from "../trips";

const owner = 25;
let db: Awaited<ReturnType<typeof database>>;
beforeAll(async () => {
  db = await database();
});
afterAll(() => db.close());

type Shape = { properties?: Record<string, Shape>; items?: Shape; anyOf?: Shape[]; oneOf?: Shape[] };

/** The names of all details a trip can have, such as "stays.options.quote.amount". */
function known(shape: Shape, name = ""): string[] {
  const own = Object.entries(shape.properties ?? {}).flatMap(([key, value]) => [
    name + key,
    ...known(value, name + key + "."),
  ]);
  const others = [shape.items, ...(shape.anyOf ?? []), ...(shape.oneOf ?? [])];
  return [...own, ...others.flatMap((other) => (other ? known(other, name) : []))];
}

function filledIn(value: unknown, name = ""): string[] {
  if (Array.isArray(value)) return value.flatMap((entry) => filledIn(entry, name));
  if (!value || typeof value !== "object") return [];
  return Object.entries(value).flatMap(([key, inner]) => [name + key, ...filledIn(inner, name + key + ".")]);
}

test("every detail of a trip comes back from the database as it was saved", async () => {
  const trip = everyDetail("member-" + uid(owner));
  const shape = z.toJSONSchema(tripSchema, { unrepresentable: "any" }) as Shape;
  expect([...new Set(filledIn(trip))].sort()).toEqual([...new Set(known(shape))].sort());
  const saved = await rpc(owner, "save_trip", trip, null);
  expect(saved.trip).toEqual(trip);
  expect(decodeTrip(saved.trip)).toEqual(trip);
});

test("joining the others on a visit they had without you can be undone once it is saved", async () => {
  const { trip, revision } = await rpc(
    owner,
    "save_trip",
    copyTrip(everyDetail("member-" + uid(owner))),
    null,
  );
  const [separatePlans] = trip.separatePlans;
  const [first, second] = separatePlans!.paths;
  const [skips] = trip.visits.find((v) => v.pathId === first!.id)!.attendance!.exclude;
  const next = joinPlans(trip, skips!, { [separatePlans!.id]: second!.id });
  await rpc(owner, "save_trip", next, revision);
  const { trip: saved } = await row(owner, trip.id);
  const back = reverseEdit(personalEdit(trip, next)!, saved);
  expect(back.separatePlans[0]!.paths).toEqual(separatePlans!.paths);
});
