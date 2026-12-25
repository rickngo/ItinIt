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
import { applyItem, moveEntry, moveSplit, resizeSplit, splitVisits, startEntry } from "@/lib/planning";
import { message } from "../ui/message";
import { minuteTime, rangeLabel } from "./agendaLayout";
import { quickItem } from "../visits/quickItems";
import { durationLabel } from "./cards/AgendaCard";
import { QUICK_ITEM } from "./agendaDrag";

type Change =
  | { id: string; start?: number; end: number }
  | { id?: string; day: string; minute: number; parentId?: string };

function carriedConflicts(planned: AgendaItem[], carried: Set<string>) {
  const others = new Set(
    planned
      .filter(isTimed)
      .filter((row) => carried.has(row.id))
      .flatMap((row) => row.conflictIds.filter((id) => !carried.has(id))),
  );
  return planned.filter((row) => others.has(row.id)).map(itemTitle);
}

export function placementPreview(trip: Trip, items: AgendaItem[], change: Change, travelerId?: string) {
  const { id } = change;
  const source = items.find((item) => item.id === id);
  try {
    let next = trip;
    let target = id;
    if ("end" in change) {
      const edge = change.start === undefined ? "end" : "start";
      const time = minuteTime(change[edge]!);
      if (!source) next = resizeSplit(trip, change.id, time, edge);
      else if (edge === "start") next = startEntry(trip, change.id, time);
      else next = applyItem(trip, { ...source, endTime: time });
    } else if (id === QUICK_ITEM) {
      const item = quickItem(change.day, minuteTime(change.minute), "Quick item", change.parentId);
      next = applyItem(trip, item, travelerId);
      target = next.visits.at(-1)?.id;
    } else if (trip.splits.some((row) => row.id === id)) {
      next = moveSplit(trip, id!, change.day, minuteTime(change.minute));
    } else if (id) {
      next = moveEntry(trip, id, {
        date: change.day,
        time: minuteTime(change.minute),
        parentId: change.parentId,
        travelerId,
      });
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
    const carried = split && next !== trip ? splitVisits(next, split) : [];
    const conflicts = split
      ? carriedConflicts(planned, new Set(carried.map((row) => row.id)))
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
      carried.some((row) => row.bookings.length) ||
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
