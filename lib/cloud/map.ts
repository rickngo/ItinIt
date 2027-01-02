import { z } from "zod";
import {
  mapLimitReached,
  type MapPlace,
  type MapSuggestion,
  placeFound,
  placesAtOnce,
  type PlacesFound,
  placesFound,
  type PositionsFound,
  positionsFound,
  suggestionsFound,
  type Wanted,
} from "../map/schema";
import type { Trip } from "../model";
import { askApp, rpc } from "./client";

export class MapLimitError extends Error {
  constructor() {
    super(mapLimitReached);
    this.name = "MapLimitError";
  }
}

async function ask<T>(path: string, answer: z.ZodType<T>, body: object): Promise<T> {
  const { ok, status, body: answered } = await askApp("/api/map/" + path, "POST", body);
  if (status === 429) throw new MapLimitError();
  if (!ok) throw new Error("The map can’t be reached right now.");
  return answer.parse(answered);
}

export const suggestMapPlaces = (trip: Trip, words: string, session: string): Promise<MapSuggestion[]> =>
  ask("suggestions", suggestionsFound, { trip: trip.id, near: trip.destination, words, session });

export const openMapPlace = (trip: Trip, placeId: string, session: string): Promise<MapPlace> =>
  ask("place", placeFound, { trip: trip.id, placeId, session });

export const findMapPositions = (trip: Trip["id"], wanted: Wanted[]): Promise<PositionsFound> =>
  ask("positions", positionsFound, { trip, wanted });

export async function findMapPlaces(
  trip: Trip["id"],
  placeIds: string[],
  found: (answer: PlacesFound, asked: string[]) => void,
): Promise<void> {
  for (let i = 0; i < placeIds.length; i += placesAtOnce) {
    const asked = placeIds.slice(i, i + placesAtOnce);
    const answer = await ask("places", placesFound, { trip, placeIds: asked });
    found(answer, asked);
    if (answer.limited) return;
  }
}

export async function countMap(trip: Trip["id"]): Promise<void> {
  const allowed = await rpc("itinit_count_map_requests", z.int(), { p_id: trip, p_kind: "map", p_wanted: 1 });
  if (!allowed) throw new MapLimitError();
}
