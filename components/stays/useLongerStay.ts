import { useState } from "react";
import {
  type TravelerId,
  type ActivityId,
  addDays,
  type Stay,
  staysFor,
  type Trip,
  leadPlaceToStay,
} from "@/lib/model";

function stayBeside(trip: Trip, travelerId: TravelerId | undefined, day: string, placeToStay: ActivityId) {
  const stays = staysFor(trip, travelerId).filter(
    (stay) => stay.primaryActivityId === placeToStay && stay.options.length === 1,
  );
  return (
    stays.find((stay) => stay.checkOut === day) ?? stays.find((stay) => stay.checkIn === addDays(day, 1))
  );
}

export function useLongerStay(
  trip: Trip,
  travelerId: TravelerId | undefined,
  day: string,
  { stay, added }: { stay: Stay; added: unknown[] },
) {
  const [separate, setSeparate] = useState(false);
  const [changed, change] = useState<Stay>();
  const beside = added.length ? undefined : stayBeside(trip, travelerId, day, leadPlaceToStay(stay));
  if (!beside) return {};
  const longer =
    beside.checkOut === day
      ? { checkOut: stay.checkOut }
      : { checkIn: stay.checkIn, checkOut: beside.checkOut };
  return {
    choice: { separate, setSeparate },
    longer: separate ? undefined : changed?.id === beside.id ? changed : { ...beside, ...longer },
    change,
  };
}
