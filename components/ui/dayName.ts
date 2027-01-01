import { dateOf, formatDate, zoneOf } from "@/lib/model";
import { zoneName } from "@/lib/timeZones";

export function dayName(day: string, options?: Intl.DateTimeFormatOptions) {
  const zone = zoneOf(day);
  return formatDate(dateOf(day), options) + (zone ? " · " + zoneName(zone) : "");
}

export function dayWords(day: string) {
  const zone = zoneOf(day);
  return dateOf(day) + (zone ? " in " + zoneName(zone) : "");
}
