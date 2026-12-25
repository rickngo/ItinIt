import {
  clockFields,
  formatDate,
  isCalendarDate,
  type ItemDraft,
  makeRange,
  timeMinutes,
  travelClock,
  type Trip,
  zoneForClock,
} from "@/lib/model";
import { zoneName } from "@/lib/timeZones";
import { rangeLabel } from "../agenda/agendaLayout";

export function whenLabel(trip: Trip, item: ItemDraft, travelerId?: string) {
  const day = formatDate(item.date!, { weekday: "short", month: "short", day: "numeric" });
  if (!item.time) return { day, time: item.parentId ? "Possible stop" : "Anytime" };
  const travel = travelClock(trip, travelerId);
  const zone = zoneForClock(travel, item.date!, item.time);
  const end =
    item.endTime ?? clockFields(makeRange(item.date!, item.time, null, zone, item.suggestedDuration)).endTime;
  const time = rangeLabel(timeMinutes(item.time), timeMinutes(end));
  return { day, time: travel.changes.length ? time + " · " + zoneName(zone) : time };
}

export const addTo = (day: string) =>
  "Add to " + (isCalendarDate(day) ? formatDate(day, { weekday: "long" }) : "itinerary");
