import {
  clockFields,
  formatDate,
  isCalendarDate,
  type ItemDraft,
  makeRange,
  travelClock,
  type Trip,
  zoneForClock,
  hoursLabel,
} from "@/lib/model";
import { zoneName } from "@/lib/timeZones";

export function whenLabel(trip: Trip, item: ItemDraft, travelerId?: string) {
  const day = formatDate(item.date!, { weekday: "short", month: "short", day: "numeric" });
  if (!item.time) return { day, time: item.parentId ? "Possible stop" : "Anytime" };
  const travel = travelClock(trip, travelerId);
  const zone = zoneForClock(travel, item.date!, item.time, item.agendaZone);
  const end =
    item.endTime ?? clockFields(makeRange(item.date!, item.time, null, zone, item.suggestedDuration)).endTime;
  const time = hoursLabel(item.time, end);
  return { day, time: travel.changes.length ? time + " · " + zoneName(zone) : time };
}

export const addTo = (day: string) =>
  "Add to " + (isCalendarDate(day) ? formatDate(day, { weekday: "long" }) : "itinerary");
