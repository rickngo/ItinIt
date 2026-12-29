import { regionNames, sameName, type SavedActivity } from "@/lib/model";
import type { FacetList } from "../ui/lists/FilterMenu";
import { subcategories } from "../ui/marks/itemIcons";
import type { LibraryView } from "./libraryMemory";

export function hotelFits(hotel: SavedActivity, { hotels, query }: Pick<LibraryView, "hotels" | "query">) {
  const text = [hotel.name, hotel.region, hotel.subRegion, hotel.address].join(" ").toLowerCase();
  const allows = (chosen: string[], value?: string) =>
    !chosen.length || chosen.some((choice) => sameName(choice, value));
  return (
    text.includes(query.trim().toLowerCase()) &&
    allows(hotels.region, hotel.region) &&
    allows(hotels.category, hotel.subcategory)
  );
}

export function hotelFacets(saved: SavedActivity[], { hotels, remember }: LibraryView): FacetList {
  const facet = (key: keyof typeof hotels, label: string, names: readonly string[]) => ({
    key,
    label,
    choices: names.map((name) => ({ value: name, label: name })),
    chosen: hotels[key],
    toggle: (value: string) =>
      remember({
        hotels: {
          ...hotels,
          [key]: hotels[key].includes(value)
            ? hotels[key].filter((v) => v !== value)
            : [...hotels[key], value],
        },
      }),
  });
  const regions = regionNames({ activities: saved });
  return [
    ...(regions.length ? [facet("region", "Region", regions)] : []),
    facet("category", "Category", subcategories.hotel),
  ];
}
