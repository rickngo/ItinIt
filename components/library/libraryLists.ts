import { type SavedActivity, stayOptions, staysFor, type Trip } from "@/lib/model";
import { compare } from "./activityRows";
import type { LibraryRow } from "./LibraryEntry";

export type HotelFilters = Record<"region" | "category", string[]>;

export function hotelFits(hotel: SavedActivity, regionName: string, query: string, filters: HotelFilters) {
  const text = [hotel.name, regionName, hotel.subRegion, hotel.address].join(" ").toLowerCase();
  const allows = (chosen: string[], value?: string | null) => !chosen.length || chosen.includes(value ?? "");
  return (
    text.includes(query.trim().toLowerCase()) &&
    allows(filters.region, hotel.regionId) &&
    allows(filters.category, hotel.subcategory)
  );
}

export function libraryLists({
  trip,
  items,
  travelerId,
  full,
  order,
  descending,
  fits,
}: {
  trip: Trip;
  items: SavedActivity[];
  travelerId: string;
  full: boolean;
  order: (row: LibraryRow) => string | number;
  descending: boolean;
  fits: (row: LibraryRow) => boolean;
}) {
  const everyStay = staysFor(trip, travelerId);
  const describe = (a: SavedActivity) => {
    const stays = everyStay.filter((stay) => stayOptions(stay).some((o) => o.activityId === a.id));
    const visited = trip.visits.some(({ plan }) =>
      plan.kind === "activity" ? plan.activityId === a.id : plan.candidateActivityIds.includes(a.id),
    );
    const ideas = trip.dayIdeas.filter((idea) => idea.activityId === a.id);
    // The sidebar lists what is planned for a day without a time on its own.
    const days = full
      ? []
      : ideas.flatMap(({ id, placement }) => (placement.kind === "day" ? [{ id, day: placement.date }] : []));
    const scheduled = stays.length > 0 || visited || ideas.length > days.length;
    const regionName = trip.regions.find((r) => r.id === a.regionId)?.name || "";
    return { row: { a, stays, scheduled, regionName }, days };
  };
  const shown = items.map(describe).filter(({ row }) => fits(row));
  const sorted = shown.toSorted((x, y) => (descending ? -1 : 1) * compare(order(x.row), order(y.row)));
  return {
    shown: shown.map(({ row }) => row),
    unplanned: sorted.filter(({ row, days }) => !row.scheduled && !days.length).map(({ row }) => row),
    anytime: sorted
      .flatMap(({ row, days }) => days.map((day) => ({ row, ...day })))
      .sort((a, b) => a.day.localeCompare(b.day)),
    scheduled: sorted.filter(({ row }) => row.scheduled).map(({ row }) => row),
  };
}
