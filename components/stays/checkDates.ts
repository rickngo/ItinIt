import { nightCount } from "@/lib/stays";
import { addDays, formatDate, type Stay, type Trip } from "@/lib/model";

export const latestCheckOut = (trip: Trip) => addDays(trip.endDate, 1);

type Dates = Pick<Stay, "checkIn" | "checkOut">;

export function moveCheckIn<Stay extends Dates>(stay: Stay, day: string, nights?: number): Stay {
  const follows = nights !== undefined || !stay.checkOut || day >= stay.checkOut;
  return { ...stay, checkIn: day, checkOut: day && follows ? addDays(day, nights ?? 1) : stay.checkOut };
}

export const nightsOf = (stay: Dates) =>
  stay.checkIn && stay.checkOut > stay.checkIn ? nightCount(stay) : undefined;

export function wrongDates(trip: Trip, { checkIn, checkOut }: Dates) {
  if (!checkIn || checkIn < trip.startDate || checkIn > trip.endDate)
    return { field: "checkIn", problem: "Choose a check-in during the trip." };
  const latest = latestCheckOut(trip);
  if (!checkOut || checkOut <= checkIn || checkOut > latest)
    return {
      field: "checkOut",
      problem: "Choose a checkout after check-in, by " + formatDate(latest) + " at the latest.",
    };
}
