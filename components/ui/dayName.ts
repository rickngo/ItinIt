import { dateOf, formatDate, zoneOf } from "@/lib/model";
import { zoneName } from "@/lib/timeZones";

/** Says which of the two it is, on a date that comes twice. */
export function dayName(day: string, options?: Intl.DateTimeFormatOptions) {
  const zone = zoneOf(day);
  return formatDate(dateOf(day), options) + (zone ? " · " + zoneName(zone) : "");
}

/** For names read aloud, where the date is written in full. */
export function dayWords(day: string) {
  const zone = zoneOf(day);
  return dateOf(day) + (zone ? " in " + zoneName(zone) : "");
}
