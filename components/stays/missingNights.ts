import { nightInfo } from "@/lib/accommodation";
import { addDays, formatDate, type HotelStay, type Trip, tripDays } from "@/lib/model";

/** The nights that a changed stay leaves without one, for each group of travelers. */
export function missingNights(trip: Trip, before: HotelStay, after: HotelStay) {
  const people = trip.travelers.length ? trip.travelers : [{ id: "", name: "" }];
  const groups = new Map<string, string[]>();
  for (const person of people) {
    if (before.travelerIds && !before.travelerIds.includes(person.id)) continue;
    const missing = tripDays({ startDate: before.checkIn, endDate: addDays(before.checkOut, -1) }).filter(
      (day) => {
        if (day === trip.endDate) return false;
        const covered = [...trip.stays.filter((s) => s.id !== before.id), after].some(
          (s) =>
            (!s.travelerIds || s.travelerIds.includes(person.id)) && s.checkIn <= day && s.checkOut > day,
        );
        return !covered && nightInfo(trip, day, person.id).status === "Needs accommodation";
      },
    );
    if (!missing.length) continue;
    const key = missing.join(",");
    groups.set(key, [...(groups.get(key) ?? []), person.name]);
  }
  return Array.from(groups, ([key, names]) => {
    const days = key.split(",");
    const who = names.length === people.length && people.length > 1 ? "Everyone" : names.join(", ");
    const dates =
      days.length > 2 && addDays(days[0]!, days.length - 1) === days.at(-1)
        ? formatDate(days[0]!) + " – " + formatDate(days.at(-1)!)
        : days.map((day) => formatDate(day)).join(", ");
    return who ? who + " · " + dates : dates;
  });
}
