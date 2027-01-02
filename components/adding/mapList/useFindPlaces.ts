import type { Dispatch, SetStateAction } from "react";
import type { Trip } from "@/lib/model";
import { type FoundPlace, type MapListImport, type PlaceLookup, without } from "./mapListImport";
import { createPlaceLookup } from "./placeLookup";

function ask(lookup: PlaceLookup, places: FoundPlace[], finding: string[]) {
  const wanted = places.flatMap(({ placeId, details }) =>
    placeId && !details && !finding.includes(placeId) ? [placeId] : [],
  );
  if (wanted.length) void lookup.find(wanted);
}

export function useFindPlaces(
  trip: Trip,
  { finding, lookup }: MapListImport,
  change: Dispatch<SetStateAction<MapListImport>>,
) {
  function start() {
    const lookup = createPlaceLookup(trip.id, change);
    change((now) => ({ ...now, lookup }));
    return lookup;
  }
  return {
    find: (places: FoundPlace[]) => ask(lookup ?? start(), places, finding),
    findInstead(places: FoundPlace[]) {
      const left = lookup?.stop() ?? [];
      ask(start(), places, without(finding, left));
    },
    stop: () => void lookup?.stop(),
  };
}
