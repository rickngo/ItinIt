import type { Dispatch, SetStateAction } from "react";
import { findMapPlaces, MapLimitError } from "@/lib/cloud";
import type { PlacesFound } from "@/lib/map/schema";
import type { Trip } from "@/lib/model";
import { noteProblem } from "@/lib/problems";
import { attempt } from "../../ui/attempt";
import { type FoundPlace, type MapListImport, withPlaces } from "./mapListImport";

const without = (ids: string[], gone: string[]) => ids.filter((id) => !gone.includes(id));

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

export function useFindPlaces(
  trip: Trip,
  { finding }: MapListImport,
  change: Dispatch<SetStateAction<MapListImport>>,
) {
  return async (places: FoundPlace[]) => {
    const wanted = places.flatMap(({ placeId, details }) =>
      placeId && !details && !finding.includes(placeId) ? [placeId] : [],
    );
    if (!wanted.length) return;
    change((now) => ({ ...now, finding: [...now.finding, ...wanted], trouble: undefined }));
    await attempt(
      () =>
        findMapPlaces(trip.id, wanted, (answer, asked) => change((now) => withAnswer(now, answer, asked))),
      {
        failed: (error) => {
          const limited = error instanceof MapLimitError;
          if (!limited) noteProblem("Places of a list", error);
          change((now) => ({ ...now, trouble: limited ? "limit" : "failed" }));
        },
        done: () => change((now) => ({ ...now, finding: without(now.finding, wanted) })),
      },
    );
  };
}
