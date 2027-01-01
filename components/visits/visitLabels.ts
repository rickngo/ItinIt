import {
  type TravelerId,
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
import { sure } from "@/lib/sure";

export function whenLabel(trip: Trip, item: ItemDraft, travelerId?: TravelerId) {
  const day = formatDate(sure(item.date), { weekday: "short", month: "short", day: "numeric" });
  if (!item.time) return { day, time: item.parentId ? "Possible stop" : "Anytime" };
  const travel = travelClock(trip, travelerId);
  const zone = zoneForClock(travel, sure(item.date), item.time, item.agendaZone);
  const end =
    item.endTime ??
    clockFields(makeRange(sure(item.date), item.time, null, zone, item.suggestedDuration)).endTime;
  const time = hoursLabel(item.time, end);
  return { day, time: travel.changes.length ? time + " · " + zoneName(zone) : time };
}

export const addTo = (day: string) =>
  "Add to " + (isCalendarDate(day) ? formatDate(day, { weekday: "long" }) : "itinerary");
