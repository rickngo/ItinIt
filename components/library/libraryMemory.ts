import type { TripId } from "@/lib/model";
import { type Memory, useMemory } from "../ui/hooks/memory";
import type { ActivityView } from "./activityRows";
import type { PlaceToStayOrder } from "./placeToStayRows";

export type SavedSection = "activity" | "stay";
export type LibrarySection = SavedSection | "transport";
type PlaceToStayFilters = Record<"region" | "category", string[]>;

export type LibraryMemory = {
  activities: ActivityView;
  placeToStayOrder: PlaceToStayOrder;
  placesToStayDescending: boolean;
  query: string;
  placesToStay: PlaceToStayFilters;
  view: "list" | "cards";
  sortOrder: "az" | "za";
};

const initial: LibraryMemory = {
  activities: {},
  placeToStayOrder: "name",
  placesToStayDescending: false,
  query: "",
  placesToStay: { region: [], category: [] },
  view: "list",
  sortOrder: "az",
};

/** The sidebar and the page of a section share what was searched, filtered and sorted. */
export function useLibraryView(memory: Memory<LibraryMemory>, tripId: TripId, section: SavedSection | "all") {
  const [view, remember] = useMemory(memory, tripId + "/" + section, initial);
  const { activities, placesToStay, query } = view;
  return {
    ...view,
    remember,
    search: (query: string) => remember({ query }),
    clear: () =>
      remember({ query: "", placesToStay: initial.placesToStay, activities: { ...activities, filters: {} } }),
    filtered: Boolean(
      query.trim() ||
      placesToStay.region.length ||
      placesToStay.category.length ||
      Object.values(activities.filters ?? {}).some((chosen) => chosen.length),
    ),
  };
}
export type LibraryView = ReturnType<typeof useLibraryView>;
