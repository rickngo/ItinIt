import {
  clockFields,
  endpointLabel,
  formatDate,
  formatTime,
  type ItemDraft,
  localEndpoint,
  makeRange,
  timeMinutes,
  type TimeRange,
  travelClock,
  type Trip,
  zoneForClock,
} from "@/lib/model";
import { zoneName } from "@/lib/timeZones";
import { rangeLabel } from "../agenda/agendaLayout";

/** When it is, as the panel shows it: the day over its times. */
export function whenLabel(trip: Trip, item: ItemDraft, travelerId?: string) {
  const day = formatDate(item.date!, { weekday: "short", month: "short", day: "numeric" });
  if (!item.time) return { day, time: item.parentId ? "Possible stop" : "Anytime" };
  const travel = travelClock(trip, travelerId);
  const zone = zoneForClock(travel, item.date!, item.time);
  // Something new ends after its usual duration, until somebody chooses another end.
  const end =
    item.endTime ?? clockFields(makeRange(item.date!, item.time, null, zone, item.suggestedDuration)).endTime;
  const time = rangeLabel(timeMinutes(item.time), timeMinutes(end));
  return { day, time: travel.changes.length ? time + " · " + zoneName(zone) : time };
}

/** The window of a separate plan. */
export function splitInterval(time: TimeRange) {
  const start = localEndpoint(time.start);
  const end = localEndpoint(time.end);
  if (start.date !== end.date || start.zone !== end.zone)
    return endpointLabel(time.start) + " – " + endpointLabel(time.end);
  return (
    formatDate(start.date) + " · " + formatTime(start.time) + "–" + formatTime(end.time) + " · " + start.zone
  );
}
