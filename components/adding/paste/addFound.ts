import { defaultGuests } from "@/lib/accommodation";
import { newRow, sameName, type Trip } from "@/lib/model";
import { saveJourney, saveStay } from "@/lib/planning";
import { suggestedStay } from "@/lib/suggestedType";
import { inspectLegs } from "../../transport/inspectLegs";
import { blankItem } from "../../ui/items";
import type { Found, StayFields } from "./found";
import { journeysIn } from "./foundChecks";

export const stayType = ({ name, type }: StayFields) => type ?? suggestedStay(name);

export function savedHotel(trip: Trip, name: string) {
  const called = trip.activities.filter((a) => a.kind === "hotel" && sameName(a.name, name));
  return called.length === 1 ? called[0] : undefined;
}

function addStay(trip: Trip, stay: StayFields, person: string) {
  const { address, checkIn, checkOut, deadline, policyIn, policyOut, reference } = stay;
  const saved = savedHotel(trip, stay.name);
  const hotel = {
    ...blankItem(null, null, "hotel"),
    title: stay.name.trim(),
    subcategory: stayType(stay),
    location: address,
    policyIn,
    policyOut,
  };
  const activityId = saved?.id ?? hotel.id;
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
    saved ? [] : [hotel],
  );
}

/** The trip with everything that is ticked. */
export function addFound(trip: Trip, found: Found[], person: string): Trip {
  let next = trip;
  for (const journey of journeysIn(found)) {
    if (!journey[0]!.picked) continue;
    const legs = journey.map((part) => part.leg);
    next = saveJourney(
      next,
      undefined,
      inspectLegs(next, legs, person).map((check) => check.plan),
    );
  }
  for (const each of found) if (each.kind === "stay" && each.picked) next = addStay(next, each.stay, person);
  return next;
}
