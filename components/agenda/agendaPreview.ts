import {
  agendaItems,
  clockFields,
  type AgendaItem,
  isTimed,
  itemTitle,
  makeRange,
  timeMinutes,
  timeOverlaps,
  type Trip,
  validateTrip,
  travelClock,
  zoneForClock,
} from "@/lib/model";
import { applyItem, moveEntry, resizeSplit, startEntry } from "@/lib/planning";
import { message } from "../ui/message";
import { minuteTime, rangeLabel } from "./agendaLayout";
import { quickItem } from "../visits/quickItems";
import { durationLabel } from "./AgendaCard";
import { QUICK_ITEM } from "./agendaDrag";

type Change =
  | { id: string; start?: number; end: number }
  | { id?: string; day: string; minute: number; parentId?: string };

// Project the same edit that will be committed, once per snapped position.
// This keeps path membership, shifted children and flight clocks in sync.
export function placementPreview(trip: Trip, items: AgendaItem[], change: Change, travelerId?: string) {
  const { id } = change;
  const source = items.find((item) => item.id === id);
  try {
    let next = trip;
    let target = id;
    if ("end" in change) {
      next =
        change.start !== undefined
          ? startEntry(trip, change.id, minuteTime(change.start))
          : source
            ? applyItem(trip, { ...source, endTime: minuteTime(change.end) })
            : resizeSplit(trip, change.id, minuteTime(change.end));
    } else if (id === QUICK_ITEM) {
      const item = quickItem(change.day, minuteTime(change.minute), "Quick item", change.parentId);
      next = applyItem(trip, item, travelerId);
      target = next.visits.at(-1)?.id;
    } else if (id) {
      next = moveEntry(
        trip,
        id,
        change.day,
        minuteTime(change.minute),
        change.parentId,
        undefined,
        travelerId,
      );
      if (!source) target = next.visits.at(-1)?.id;
    }
    if (next !== trip) validateTrip(next);
    const split = next.splits.find((row) => row.id === target);
    const visit = next.visits.find((row) => row.id === target);
    const range =
      (split ?? visit)?.time ??
      ("minute" in change &&
        makeRange(
          change.day,
          minuteTime(change.minute),
          null,
          zoneForClock(travelClock(trip, travelerId), change.day, minuteTime(change.minute)),
        ));
    if (!range) return;
    const { time, endTime } = clockFields(range);
    const start = timeMinutes(time);
    const end = timeMinutes(endTime);
    const planned = next === trip ? items : agendaItems(next);
    const entry = planned.filter(isTimed).find((row) => row.id === target);
    const conflicts = split
      ? []
      : next.visits.flatMap((row) => {
          if (entry ? !entry.conflictIds.includes(row.id) : !timeOverlaps(range, row.time)) return [];
          const other = planned.find((item) => item.id === row.id);
          if (!other) return [];
          const minutes =
            (Math.min(Date.parse(row.time.end.instant), Date.parse(range.end.instant)) -
              Math.max(Date.parse(row.time.start.instant), Date.parse(range.start.instant))) /
            60000;
          return [itemTitle(other) + " · " + durationLabel(Math.round(minutes))];
        });
    const booked =
      entry?.booked ||
      (visit?.holds && next.visits.some((v) => v.parentId === visit.id && v.bookings.length));
    return {
      range: rangeLabel(start, end),
      status: conflicts.length ? "Overlaps " + conflicts.join(", ") : "Fits",
      booked,
      conflict: conflicts.length > 0,
    };
  } catch (error) {
    return { range: "", status: message(error, "Check placement"), conflict: true };
  }
}
