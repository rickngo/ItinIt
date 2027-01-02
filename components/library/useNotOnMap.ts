import { mapConfigured } from "@/lib/map/key";
import type { Trip } from "@/lib/model";
import { lookupsFor } from "../map/lookups";
import { useSpots } from "../map/useSpots";
import { type Values, valuesToItem } from "./activityValues";

export function useNotOnMap(trip: Trip, values: Values) {
  const { spots } = useSpots(trip, [lookupsFor(valuesToItem(values))], false);
  return mapConfigured && !!values.location.trim() && spots[0] === null;
}
