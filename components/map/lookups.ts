import type { Wanted } from "@/lib/map/schema";
import type { ItemDraft, Spot } from "@/lib/model";

export type Lookups = { spot?: Spot; wanted: Wanted[]; near?: boolean };

type Placeable = Pick<ItemDraft, "title" | "location" | "region" | "subRegion" | "placeId" | "spot">;

const longest = 300;
const named = (...parts: (string | undefined)[]) =>
  [...new Set(parts.map((part) => part?.trim()).filter(Boolean))].join(", ").slice(0, longest);

export function lookupsFor({ title, location, region, subRegion, placeId, spot }: Placeable): Lookups {
  if (spot) return { spot, wanted: [] };
  const wanted: Wanted[] = [];
  if (placeId) wanted.push({ placeId });
  else if (location.trim()) wanted.push({ words: named(title, location, region) });
  if (subRegion?.trim()) wanted.push({ area: named(subRegion, region) });
  return { wanted };
}

export const keyOf = (wanted: Wanted) => JSON.stringify(wanted);
