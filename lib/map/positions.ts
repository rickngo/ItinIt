import type { SupabaseClient } from "@supabase/supabase-js";
import { createHash } from "node:crypto";
import { z } from "zod";
import { call } from "../cloud/call";
import { noteProblem } from "../problems";
import { type Spot, spot } from "../model";
import { findSpot, GoogleLimit } from "./google";
import type { PositionsFound, Wanted } from "./schema";

const atOnce = 8;
const kept = z.array(z.object({ key: z.string(), spot: spot.nullable() }));

type Found = { key: string; spot: Spot | null };

export type MapRequestKind = "map" | "suggestions" | "place";

export async function allowed(db: SupabaseClient, kind: MapRequestKind, wanted = 1): Promise<number> {
  const { data, error } = await call(db, "itinit_count_map_requests", { p_kind: kind, p_wanted: wanted });
  if (error) throw error;
  return z.int().parse(data);
}

const fingerprint = (text: string) => createHash("sha256").update(text.toLowerCase()).digest("base64url");

function keyOf(wanted: Wanted) {
  if ("placeId" in wanted) return wanted.placeId;
  return "words" in wanted ? "typed " + fingerprint(wanted.words) : "area " + fingerprint(wanted.area);
}

export async function keepPositions(db: SupabaseClient, trip: string, found: Found[]) {
  if (!found.length) return;
  const { error } = await call(db, "itinit_keep_map_positions", {
    p_id: trip,
    p_found: found,
  });
  if (error) throw error;
}

export async function findPositions(
  db: SupabaseClient,
  trip: string,
  wanted: Wanted[],
): Promise<PositionsFound> {
  const byKey = new Map(wanted.map((one) => [keyOf(one), one]));
  const { data, error } = await call(db, "itinit_map_positions", { p_id: trip, p_keys: [...byKey.keys()] });
  if (error) throw error;
  const known = new Map(kept.parse(data).map(({ key, spot }) => [key, spot] as const));
  const missing = [...byKey].filter(([key]) => !known.has(key));
  const granted = missing.length ? await allowed(db, "place", missing.length) : 0;
  let limited = granted < missing.length;
  const asked = missing.slice(0, granted);
  const found: Found[] = [];
  for (let i = 0; i < asked.length && !limited; i += atOnce) {
    const answers = await Promise.allSettled(asked.slice(i, i + atOnce).map(([, one]) => findSpot(one)));
    for (const [n, answer] of answers.entries()) {
      const key = asked[i + n]?.[0];
      if (answer.status === "fulfilled" && key) found.push({ key, spot: answer.value });
      else if (answer.status === "rejected" && answer.reason instanceof GoogleLimit) limited = true;
      else if (answer.status === "rejected") noteProblem("Position on the map", answer.reason);
    }
  }
  await keepPositions(db, trip, found);
  for (const { key, spot } of found) known.set(key, spot);
  return { positions: wanted.map((one) => known.get(keyOf(one)) ?? null), limited };
}
