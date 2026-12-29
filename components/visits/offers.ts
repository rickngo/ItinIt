import { type ItemDraft, pathFor, timeOverlaps, type Trip } from "@/lib/model";

type Offered = Pick<ItemDraft, "holds" | "id" | "itineraryOnly" | "options" | "parentId">;

function canPlanApart(trip: Trip, { holds, id, parentId }: Offered, travelerId: string) {
  const time = trip.visits.find((visit) => visit.id === id)?.time;
  if (!time || parentId) return { apart: false };
  const period = trip.separatePlans.find((separatePlans) => timeOverlaps(separatePlans.time, time));
  const path = period && pathFor(period, travelerId);
  return { period, apart: !holds && (!period || (!!path && path.travelerIds.length > 1)) };
}

/** What a traveler can do with a visit, the same in its panel and in its menu. */
export function visitOffers(trip: Trip, item: Offered, travelerId: string) {
  const quick = !!item.itineraryOnly;
  const { period, apart } = canPlanApart(trip, item, travelerId);
  return {
    /** The separate plans the visit falls in. */
    period,
    planSeparately: apart && !quick,
    addOptions: !item.holds && !item.options && !quick,
    keepQuick: quick,
    removal: quick ? "Delete" : "Remove from itinerary",
  };
}
