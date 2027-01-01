import type { Trip } from "@/lib/model";
import { savedActivities, staysFor, type TravelerId } from "@/lib/model";
import { useStored } from "../ui/hooks/useStored";
import { groupRows, hasMultipleRegions } from "./activityRows";
import type { LibraryView } from "./libraryMemory";
import { placeToStayFits } from "./placeToStayFilters";
import { type PlaceToStayRow, sortPlacesToStay, staysAt } from "./placeToStayRows";
import { useFolding } from "./useFolding";

export function usePlaceToStayGroups(
  trip: Trip,
  travelerId: TravelerId | undefined,
  library: LibraryView,
  viewer: string,
) {
  const { filtered, placeToStayOrder, placesToStayDescending, placesToStay: filters, query } = library;
  const stored = useStored("itinit.group.placesToStay." + viewer);
  const preferred = stored.value !== "";
  const placesToStay = savedActivities(trip).filter((a) => a.kind === "stay");
  const stays = staysFor(trip, travelerId);
  const rows = placesToStay
    .filter((placeToStay) => placeToStayFits(placeToStay, library))
    .map((a): PlaceToStayRow => ({ a, regionName: a.region ?? "", stays: staysAt(stays, a.id) }));
  const grouped = preferred && hasMultipleRegions(rows.map((row) => row.a));
  const groups = groupRows(rows, grouped ? "region" : "", (row) => row.regionName).map((group) => ({
    ...group,
    items: sortPlacesToStay(group.items, placeToStayOrder, placesToStayDescending),
  }));
  return {
    ...useFolding(groups, filtered, [query.trim(), filters]),
    placesToStay,
    shown: rows.length,
    groups,
    grouped,
    canGroup: hasMultipleRegions(placesToStay),
    preferred,
    group: stored.save,
    failed: stored.failed,
  };
}
