import { createHash } from "node:crypto";
import { type AnyId, asId, newRow, type Trip } from "../lib/model";

/** The same name always gives the same ID, so tests can say who or what they mean. */
export function idFor(name: string): AnyId {
  const hash = createHash("md5").update(name).digest("hex");
  return asId(
    [hash.slice(0, 8), hash.slice(8, 12), hash.slice(12, 16), hash.slice(16, 20), hash.slice(20)].join("-"),
  );
}

export const me = idFor("me");

/** A traveler whose ID follows from their name. */
export const traveler = (trip: Trip, name: string, id = idFor(name)) => ({ ...newRow(trip, id), name });
