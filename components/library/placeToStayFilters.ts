import { regionNames, sameName, type SavedActivity } from "@/lib/model";
import type { FacetList } from "../ui/lists/FilterMenu";
import type { LibraryView } from "./libraryMemory";
import { subcategoryChoices } from "./subcategoryChoices";

export function placeToStayFits(
  placeToStay: SavedActivity,
  { placesToStay, query }: Pick<LibraryView, "placesToStay" | "query">,
) {
  const text = [placeToStay.name, placeToStay.region, placeToStay.subRegion, placeToStay.address]
    .join(" ")
    .toLowerCase();
  const allows = (chosen: string[], value?: string) =>
    !chosen.length || chosen.some((choice) => sameName(choice, value));
  return (
    text.includes(query.trim().toLowerCase()) &&
    allows(placesToStay.region, placeToStay.region) &&
    allows(placesToStay.category, placeToStay.subcategory)
  );
}

export function placeToStayFacets(
  saved: SavedActivity[],
  { placesToStay, remember }: LibraryView,
): FacetList {
  const facet = (key: keyof typeof placesToStay, label: string, names: readonly string[]) => ({
    key,
    label,
    choices: names.map((name) => ({ value: name, label: name })),
    chosen: placesToStay[key],
    toggle: (value: string) =>
      remember({
        placesToStay: {
          ...placesToStay,
          [key]: placesToStay[key].includes(value)
            ? placesToStay[key].filter((v) => v !== value)
            : [...placesToStay[key], value],
        },
      }),
  });
  const regions = regionNames({ activities: saved });
  return [
    ...(regions.length ? [facet("region", "Region", regions)] : []),
    facet("category", "Category", subcategoryChoices({ activities: saved }, "stay")),
  ];
}
