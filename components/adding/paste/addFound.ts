import { defaultGuests } from "@/lib/stays";
import { type TravelerId, newRow, sameName, type Trip } from "@/lib/model";
import { saveTransport, saveStay } from "@/lib/planning";
import { suggestedStay } from "@/lib/suggestedType";
import { inspectLegs } from "../../transport/inspectLegs";
import { blankItem } from "../../ui/items";
import type { Found, StayFields } from "./found";
import { transportIn } from "./foundChecks";
import { firstOf } from "@/lib/sure";

export const stayType = ({ name, type }: StayFields) => type ?? suggestedStay(name);

export function savedPlaceToStay(trip: Trip, name: string) {
  const called = trip.activities.filter((a) => a.kind === "stay" && sameName(a.name, name));
  return called.length === 1 ? called[0] : undefined;
}

function addStay(trip: Trip, stay: StayFields, person: TravelerId) {
  const { address, checkIn, checkOut, deadline, policyIn, policyOut, reference } = stay;
  const saved = savedPlaceToStay(trip, stay.name);
  const placeToStay = {
    ...blankItem(null, null, "stay"),
    title: stay.name.trim(),
    subcategory: stayType(stay),
    location: address,
    policyIn,
    policyOut,
  };
  const activityId = saved?.id ?? placeToStay.id;
  const guests = defaultGuests(trip, person, checkIn, saved?.policyIn ?? policyIn);
  return saveStay(
    trip,
    {
      ...newRow(trip),
      options: [{ activityId, deadline }],
      primaryActivityId: activityId,
      travelerIds: guests && guests.length < trip.travelers.length ? guests : undefined,
      checkIn,
      checkOut,
      bookings: [{ activityId, reference: reference.trim() || undefined }],
    },
    saved ? [] : [placeToStay],
  );
}

/** The trip with everything that is ticked. */
export function addFound(trip: Trip, found: Found[], person: TravelerId): Trip {
  let next = trip;
  for (const transport of transportIn(found)) {
    if (!firstOf(transport).picked) continue;
    const legs = transport.map((ride) => ride.leg);
    next = saveTransport(
      next,
      undefined,
      inspectLegs(next, legs, person).map((check) => check.plan),
    );
  }
  for (const each of found) if (each.kind === "stay" && each.picked) next = addStay(next, each.stay, person);
  return next;
}
