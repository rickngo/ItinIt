import { type TravelerId, type SavedActivity, staysFor, type Trip } from "@/lib/model";
import { compare } from "./activityRows";
import { staysAt } from "./placeToStayRows";
import type { LibraryRow } from "./SidebarRow";

/** Saved activities and places to stay by what is planned with them. */
export function sidebarLists({
  trip,
  items,
  travelerId,
  order,
  descending,
}: {
  trip: Trip;
  items: SavedActivity[];
  travelerId: TravelerId;
  order: (activity: SavedActivity) => string | number;
  descending: boolean;
}) {
  const everyStay = staysFor(trip, travelerId);
  const described = items.map((a) => {
    const stays = staysAt(everyStay, a.id);
    const visited = trip.visits.some(({ plan }) =>
      plan.kind === "activity" ? plan.activityId === a.id : plan.candidateActivityIds.includes(a.id),
    );
    const ideas = trip.dayIdeas.filter((idea) => idea.activityId === a.id);
    const days = ideas.flatMap(({ id, placement }) =>
      placement.kind === "day" ? [{ id, day: placement.date }] : [],
    );
    const scheduled = stays.length > 0 || visited || ideas.length > days.length;
    const row: LibraryRow = { a, stays, scheduled, regionName: a.region ?? "" };
    return { row, days };
  });
  const sorted = described.sort((x, y) => (descending ? -1 : 1) * compare(order(x.row.a), order(y.row.a)));
  return {
    unplanned: sorted.filter(({ row, days }) => !row.scheduled && !days.length).map(({ row }) => row),
    anytime: sorted
      .flatMap(({ row, days }) => days.map((day) => ({ row, ...day })))
      .sort((a, b) => a.day.localeCompare(b.day)),
    scheduled: sorted.filter(({ row }) => row.scheduled).map(({ row }) => row),
  };
}
