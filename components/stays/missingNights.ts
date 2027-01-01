import { changedNights } from "@/lib/stays";
import { addDays, formatDate, type Stay, type Trip } from "@/lib/model";
import { firstOf, lastOf } from "@/lib/sure";

export function missingNights(trip: Trip, before: Stay, after: Stay) {
  const others = trip.stays.filter((stay) => stay.id !== before.id);
  const having = (stay: Stay): Trip => ({ ...trip, stays: [...others, stay] });
  const lost = Map.groupBy(
    changedNights(having(before), having(after)).filter(({ to }) => to === "No stay yet"),
    ({ person }) => person?.name ?? "",
  );
  const groups = Map.groupBy(lost, ([, nights]) => nights.map(({ day }) => day).join(","));
  return Array.from(groups, ([key, people]) => {
    const days = key.split(",");
    const names = people.map(([name]) => name);
    const who = names.length === trip.travelers.length && names.length > 1 ? "Everyone" : names.join(", ");
    const dates =
      days.length > 2 && addDays(firstOf(days), days.length - 1) === days.at(-1)
        ? formatDate(firstOf(days)) + " – " + formatDate(lastOf(days))
        : days.map((day) => formatDate(day)).join(", ");
    return who ? who + " · " + dates : dates;
  });
}
