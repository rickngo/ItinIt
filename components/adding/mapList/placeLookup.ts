import type { Dispatch, SetStateAction } from "react";
import { findMapPlaces, MapLimitError } from "@/lib/cloud";
import { type PlacesFound, placesAtOnce } from "@/lib/map/schema";
import type { Trip } from "@/lib/model";
import { noteProblem } from "@/lib/problems";
import { type MapListImport, type PlaceLookup, without, withPlaces } from "./mapListImport";

function withAnswer(now: MapListImport, { places, limited }: PlacesFound, asked: string[]): MapListImport {
  const found = new Map(places.map(({ placeId, details }) => [placeId, details]));
  return {
    ...withPlaces(now, (place) => {
      const details = place.placeId && found.get(place.placeId);
      return details ? { ...place, details } : place;
    }),
    finding: without(now.finding, asked),
    trouble: limited ? "limit" : now.trouble,
  };
}

export function createPlaceLookup(
  trip: Trip["id"],
  change: Dispatch<SetStateAction<MapListImport>>,
): PlaceLookup {
  const waiting = new Set<string>();
  function release(ids: string[]) {
    for (const id of ids) waiting.delete(id);
    change((now) => ({ ...now, finding: without(now.finding, ids) }));
  }
  function take(ids: string[]) {
    const group = ids.filter((id) => waiting.has(id)).slice(0, placesAtOnce);
    for (const id of group) waiting.delete(id);
    return group;
  }
  return {
    async find(ids) {
      for (const id of ids) waiting.add(id);
      change((now) => ({ ...now, finding: [...now.finding, ...ids], trouble: undefined }));
      let asked: string[] = [];
      try {
        for (asked = take(ids); asked.length; asked = take(ids)) {
          const group = asked;
          const answer = await findMapPlaces(trip, group);
          change((now) => withAnswer(now, answer, group));
          if (answer.limited) return;
        }
      } catch (error) {
        const limited = error instanceof MapLimitError;
        if (!limited) noteProblem("Places of a list", error);
        change((now) => ({ ...now, trouble: limited ? "limit" : "failed" }));
      } finally {
        release([...asked, ...ids.filter((id) => waiting.has(id))]);
      }
    },
    stop() {
      const left = [...waiting];
      release(left);
      return left;
    },
  };
}
