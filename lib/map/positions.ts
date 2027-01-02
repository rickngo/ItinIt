import type { SupabaseClient } from "@supabase/supabase-js";
import { createHash } from "node:crypto";
import { z } from "zod";
import { call } from "../cloud/call";
import { type Spot, spot } from "../model";
import { askGoogle } from "./askGoogle";
import { findSpot } from "./google";
import type { PositionsFound, Wanted } from "./schema";

const kept = z.array(z.object({ key: z.string(), spot: spot.nullable() }));

type Found = { key: string; spot: Spot | null };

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
  const { answers, limited } = await askGoogle(db, "Position on the map", missing, ([, one]) =>
    findSpot(one),
  );
  const found = answers.map(([[key], spot]) => ({ key, spot }));
  await keepPositions(db, trip, found);
  for (const { key, spot } of found) known.set(key, spot);
  return { positions: wanted.map((one) => known.get(keyOf(one)) ?? null), limited };
}
