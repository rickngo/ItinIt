import { nameKey, sameName } from "./names";
import type { Category, Trip } from "./schema";

export function areaLabel(region?: string, subRegion?: string) {
  return [region, subRegion].filter(Boolean).join(" · ");
}

const byName = (names: string[]) =>
  [...new Map(names.map((name) => [nameKey(name), name] as const).reverse()).values()].toSorted((a, b) =>
    a.localeCompare(b),
  );

export function regionNames(trip: Pick<Trip, "activities">) {
  return byName(trip.activities.flatMap((a) => a.region ?? []));
}

export function subRegionNames(trip: Trip, region: string) {
  return byName(
    trip.activities.flatMap((a) => (a.subRegion && sameName(a.region, region) ? a.subRegion : [])),
  );
}

export function subcategoryNames({ activities }: Pick<Trip, "activities">, kind: Category) {
  return byName(activities.flatMap((a) => (a.kind === kind && a.subcategory) || []));
}

export function leavesSubRegion(trip: Trip, subRegion: string, from: string, to: string) {
  if (!subRegion.trim() || !from.trim() || sameName(from, to)) return false;
  return !subRegionNames(trip, to).some((name) => sameName(name, subRegion));
}
