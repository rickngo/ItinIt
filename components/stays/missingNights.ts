import { nightInfo } from "@/lib/stays";
import { addDays, formatDate, type Stay, type Trip, tripDays } from "@/lib/model";
import { firstOf, lastOf } from "@/lib/sure";

export function missingNights(trip: Trip, before: Stay, after: Stay) {
  const people = trip.travelers.length ? trip.travelers : [{ id: undefined, name: "" }];
  const groups = new Map<string, string[]>();
  for (const person of people) {
    if (before.travelerIds && person.id && !before.travelerIds.includes(person.id)) continue;
    const missing = tripDays({ startDate: before.checkIn, endDate: addDays(before.checkOut, -1) }).filter(
      (day) => {
        if (day === trip.endDate) return false;
        const covered = [...trip.stays.filter((s) => s.id !== before.id), after].some(
          (s) =>
            (!s.travelerIds || !person.id || s.travelerIds.includes(person.id)) &&
            s.checkIn <= day &&
            s.checkOut > day,
        );
        return !covered && nightInfo(trip, day, person.id).status === "No stay yet";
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
      days.length > 2 && addDays(firstOf(days), days.length - 1) === days.at(-1)
        ? formatDate(firstOf(days)) + " – " + formatDate(lastOf(days))
        : days.map((day) => formatDate(day)).join(", ");
    return who ? who + " · " + dates : dates;
  });
}
