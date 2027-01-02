import type { SupabaseClient } from "@supabase/supabase-js";
import { createHash } from "node:crypto";
import { z } from "zod";
import { call } from "../cloud/call";
import { isArea, type Spot, spot } from "../model";
import { askGoogle } from "./askGoogle";
import { findMatch, locate } from "./google";
import type { PositionsFound, Sought, Wanted } from "./schema";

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

async function findSpots(db: SupabaseClient, missing: [string, Wanted][]) {
  const chosen: { key: string; placeId: string; onlyArea: boolean }[] = [];
  const sought: { key: string; one: Sought }[] = [];
  for (const [key, one] of missing) {
    if ("placeId" in one) chosen.push({ key, placeId: one.placeId, onlyArea: false });
    else sought.push({ key, one });
  }
  const searched = await askGoogle(db, "search", "Search for a place", sought, ({ one }) => findMatch(one));
  const found: Found[] = [];
  for (const [{ key, one }, placeId] of searched.answers) {
    if (placeId) chosen.push({ key, placeId, onlyArea: "area" in one });
    else found.push({ key, spot: null });
  }
  const located = await askGoogle(db, "place", "Position on the map", chosen, ({ placeId }) =>
    locate(placeId),
  );
  for (const [{ key, onlyArea }, spot] of located.answers)
    found.push({ key, spot: onlyArea && spot && !isArea(spot) ? null : spot });
  return { found, limited: searched.limited || located.limited };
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
  const { found, limited } = await findSpots(db, missing);
  await keepPositions(db, trip, found);
  for (const { key, spot } of found) known.set(key, spot);
  return { positions: wanted.map((one) => known.get(keyOf(one)) ?? null), limited };
}
