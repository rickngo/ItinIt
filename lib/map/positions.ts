import type { SupabaseClient } from "@supabase/supabase-js";
import { createHash } from "node:crypto";
import { z } from "zod";
import { answerOf } from "../cloud/call";
import { isArea, type Spot, spot } from "../model";
import { askGoogle } from "./askGoogle";
import { findMatch, locate } from "./google";
import type { PositionsFound, Wanted } from "./schema";

const kept = z.array(z.object({ key: z.string(), spot: spot.nullable() }));

type Found = { key: string; spot: Spot | null };

const fingerprint = (text: string) => createHash("sha256").update(text.toLowerCase()).digest("base64url");

function keyOf(wanted: Wanted) {
  if ("placeId" in wanted) return wanted.placeId;
  return "words" in wanted ? "typed " + fingerprint(wanted.words) : "area " + fingerprint(wanted.area);
}

export async function keepPositions(db: SupabaseClient, trip: string, found: Found[]) {
  if (found.length) await answerOf(db, "itinit_keep_map_positions", { p_id: trip, p_found: found });
}

async function keptPositions(db: SupabaseClient, trip: string, keys: string[]) {
  const data = await answerOf(db, "itinit_map_positions", { p_id: trip, p_keys: keys });
  return new Map(kept.parse(data).map(({ key, spot }) => [key, spot]));
}

async function findMatches(db: SupabaseClient, trip: string, missing: [string, Wanted][]) {
  const sought = missing.flatMap(([key, one]) => ("placeId" in one ? [] : [{ key, one }]));
  const { answers, ...state } = await askGoogle(db, trip, "search", "Search for a place", sought, ({ one }) =>
    findMatch(one),
  );
  return {
    matches: answers.map(([{ key, one }, placeId]) => ({ key, placeId, onlyArea: "area" in one })),
    ...state,
  };
}

async function findSpots(db: SupabaseClient, trip: string, missing: [string, Wanted][]) {
  const { matches, limited, failed } = await findMatches(db, trip, missing);
  const matched = [...new Set(matches.flatMap(({ placeId }) => placeId ?? []))];
  const spots = matched.length ? await keptPositions(db, trip, matched) : new Map<string, Spot | null>();
  const chosen = missing.flatMap(([, one]) => ("placeId" in one ? one.placeId : []));
  const unknown = [...new Set([...chosen, ...matched])].filter((placeId) => !spots.has(placeId));
  const located = await askGoogle(db, trip, "place", "Position on the map", unknown, locate);
  for (const [placeId, spot] of located.answers) spots.set(placeId, spot);
  const found = new Map<string, Spot | null>(located.answers);
  for (const { key, placeId, onlyArea } of matches) {
    const spot = placeId ? spots.get(placeId) : null;
    if (spot !== undefined) found.set(key, onlyArea && spot && !isArea(spot) ? null : spot);
  }
  return { found, limited: limited || located.limited, failed: failed || located.failed };
}

export async function findPositions(
  db: SupabaseClient,
  trip: string,
  wanted: Wanted[],
): Promise<PositionsFound> {
  const byKey = new Map(wanted.map((one) => [keyOf(one), one]));
  const known = await keptPositions(db, trip, [...byKey.keys()]);
  const missing = [...byKey].filter(([key]) => !known.has(key));
  const { found, limited, failed } = await findSpots(db, trip, missing);
  await keepPositions(
    db,
    trip,
    [...found].map(([key, spot]) => ({ key, spot })),
  );
  return {
    positions: wanted.map((one) => known.get(keyOf(one)) ?? found.get(keyOf(one)) ?? null),
    limited,
    ...(failed && { failed }),
  };
}
