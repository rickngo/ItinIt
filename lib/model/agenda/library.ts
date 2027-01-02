import type { ActivityItem, SavedActivity } from "../schema";

const placeOf = ({ address, region, subRegion, placeId, spot }: SavedActivity) => ({
  location: address || "",
  region: region ?? "",
  subRegion,
  placeId,
  spot,
});

export function libraryItem(a: SavedActivity): ActivityItem {
  return {
    id: a.id,
    activityId: a.id,
    kind: "activity",
    title: a.name,
    policyIn: a.policyIn,
    policyOut: a.policyOut,
    nightlyPrice: a.nightlyPrice,
    cancellationPolicy: a.cancellationPolicy,
    category: a.kind,
    subcategory: a.subcategory,
    suggestedDuration: a.suggestedDuration,
    itineraryOnly: a.itineraryOnly,
    ...placeOf(a),
    notes: a.notes || "",
    activityNotes: a.notes || "",
    url: a.website || "",
    date: null,
    time: null,
    endTime: null,
    booked: false,
  };
}
