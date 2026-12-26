import { useState } from "react";
import { addDays, type HotelStay, stayOptions, staysFor, type Trip } from "@/lib/model";

function stayBeside(trip: Trip, travelerId: string | undefined, day: string, hotel?: string) {
  const stays = staysFor(trip, travelerId).filter(
    (stay) => stay.activityId === hotel && stayOptions(stay).length === 1,
  );
  return (
    stays.find((stay) => stay.checkOut === day) ?? stays.find((stay) => stay.checkIn === addDays(day, 1))
  );
}

export function useLongerStay(
  trip: Trip,
  travelerId: string | undefined,
  day: string,
  { stay, added }: { stay: HotelStay; added: unknown[] },
) {
  const [separate, setSeparate] = useState(false);
  const [changed, change] = useState<HotelStay>();
  const beside = added.length ? undefined : stayBeside(trip, travelerId, day, stay.activityId);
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
