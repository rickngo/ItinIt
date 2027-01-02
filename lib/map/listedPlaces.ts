import type { SupabaseClient } from "@supabase/supabase-js";
import { askGoogle } from "./askGoogle";
import { findPlace } from "./google";
import { keepPositions } from "./positions";
import type { PlacesFound } from "./schema";

export async function findPlaces(db: SupabaseClient, trip: string, placeIds: string[]): Promise<PlacesFound> {
  const { answers, limited } = await askGoogle(
    db,
    trip,
    "place",
    "Place of a list",
    [...new Set(placeIds)],
    (placeId) => findPlace(placeId),
  );
  await keepPositions(
    db,
    trip,
    answers.map(([key, { spot }]) => ({ key, spot })),
  );
  return {
    places: answers.map(([placeId, { spot: _, ...details }]) => ({ placeId, details })),
    limited,
  };
}
