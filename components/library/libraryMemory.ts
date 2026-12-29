import { type Memory, useMemory } from "../ui/hooks/memory";
import type { ActivityView } from "./activityRows";
import type { HotelOrder } from "./hotelRows";

export type SavedSection = "activity" | "hotel";
export type LibrarySection = SavedSection | "transport";
type HotelFilters = Record<"region" | "category", string[]>;

export type LibraryMemory = {
  activities: ActivityView;
  hotelOrder: HotelOrder;
  hotelsDescending: boolean;
  query: string;
  hotels: HotelFilters;
  view: "list" | "cards";
  sortOrder: "az" | "za";
};

const initial: LibraryMemory = {
  activities: {},
  hotelOrder: "name",
  hotelsDescending: false,
  query: "",
  hotels: { region: [], category: [] },
  view: "list",
  sortOrder: "az",
};

/** The sidebar and the page of a section share what was searched, filtered and sorted. */
export function useLibraryView(memory: Memory<LibraryMemory>, tripId: string, section: SavedSection | "all") {
  const [view, remember] = useMemory(memory, tripId + "/" + section, initial);
  const { activities, hotels, query } = view;
  return {
    ...view,
    remember,
    search: (query: string) => remember({ query }),
    clear: () => remember({ query: "", hotels: initial.hotels, activities: { ...activities, filters: {} } }),
    filtered: Boolean(
      query.trim() ||
      hotels.region.length ||
      hotels.category.length ||
      Object.values(activities.filters ?? {}).some((chosen) => chosen.length),
    ),
  };
}
export type LibraryView = ReturnType<typeof useLibraryView>;
