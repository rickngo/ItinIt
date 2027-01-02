import type { Wanted } from "@/lib/map/schema";
import type { ItemDraft, Spot } from "@/lib/model";

export type Lookups = { spot?: Spot; wanted: Wanted[]; aboutArea?: boolean; near?: boolean };

type Placeable = Pick<ItemDraft, "title" | "location" | "region" | "subRegion" | "placeId" | "spot">;

const longest = 300;
const named = (...parts: (string | undefined)[]) =>
  [...new Set(parts.map((part) => part?.trim()).filter(Boolean))].join(", ").slice(0, longest);

const endsInLetter = /\p{Script=Latin}$/u;
const startsWithLetter = /^\p{Script=Latin}/u;

export function mentions(name: string, place = "") {
  const words = plain(place);
  if (!words) return false;
  const [first = "", ...rest] = name.toLowerCase().split(words);
  let before = first;
  for (const after of rest) {
    if (!endsInLetter.test(before) && !startsWithLetter.test(after)) return true;
    before = after;
  }
  return false;
}

const hasNumber = /\p{Nd}/u;

const plain = (text = "") => text.trim().toLowerCase();

function isExact(address: string, ...areas: (string | undefined)[]) {
  const known = new Set(["", ...areas.map(plain)]);
  return !address.split(",").every((part) => known.has(plain(part)));
}

export function lookupsFor({ title, location, region, subRegion, placeId, spot }: Placeable): Lookups {
  if (spot) return { spot, wanted: [] };
  const wanted: Wanted[] = [];
  if (placeId) wanted.push({ placeId });
  else if (isExact(location, region, subRegion)) {
    wanted.push({ words: named(title, location, region) });
    if (hasNumber.test(location)) wanted.push({ words: named(location, region) });
  }
  if (subRegion && mentions(title, subRegion)) wanted.push({ area: named(subRegion, region) });
  return { wanted, aboutArea: mentions(title, subRegion) || mentions(title, location) };
}

export const keyOf = (wanted: Wanted) => JSON.stringify(wanted);
