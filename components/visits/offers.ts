import {
  type TravelerId,
  type ItemDraft,
  pathFor,
  type PlacedActivity,
  timeOverlaps,
  type Trip,
} from "@/lib/model";

type Offered = Pick<ItemDraft, "holds" | "id" | "itineraryOnly" | "options" | "parentId">;

function canPlanApart(trip: Trip, { holds, id, parentId }: Offered, travelerId?: TravelerId) {
  const time = trip.visits.find((visit) => visit.id === id)?.time;
  if (!time || parentId) return { apart: false };
  const period = trip.separatePlans.find((separatePlans) => timeOverlaps(separatePlans.time, time));
  const path = period && pathFor(period, travelerId);
  return { period, apart: !holds && (!period || (!!path && path.travelerIds.length > 1)) };
}

/** What a traveler can do with a visit, the same in its panel and in its menu. */
export function visitOffers(trip: Trip, item: Offered, travelerId?: TravelerId) {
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

export const forSomeTravelers = (trip: Trip, item?: PlacedActivity) =>
  item?.kind === "idea" && !item.parentId && trip.travelers.length > 1;

/** Lets the person at the screen join an Anytime item or leave it, as long as somebody else still goes. */
export function ownAttendance(trip: Trip, item: PlacedActivity, selfId?: TravelerId) {
  const everyone = trip.travelers.map((person) => person.id);
  if (!selfId || !everyone.includes(selfId) || !forSomeTravelers(trip, item)) return;
  const attending = item.attendeeIds ?? everyone;
  const joins = !attending.includes(selfId);
  const attendeeIds = everyone.filter((id) => (id === selfId ? joins : attending.includes(id)));
  return attendeeIds.length ? { joins, item: { ...item, attendeeIds } } : undefined;
}
