import {
  asId,
  type SelectedId,
  type TravelerId,
  type VisitId,
  agendaItems,
  clockFields,
  dateOf,
  type AgendaItem,
  isTimed,
  itemTitle,
  makeRange,
  timedPlans,
  timeMinutes,
  timeOverlaps,
  type Trip,
  validateTrip,
  travelClock,
  zoneForClock,
  zoneOf,
  minuteTime,
  rangeLabel,
} from "@/lib/model";
import {
  applyItem,
  moveItem,
  moveSeparatePlans,
  resizeSeparatePlans,
  visitsInSeparatePlans,
  startItem,
} from "@/lib/planning";
import { message } from "../ui/message";
import { quickItem } from "../visits/quickItems";
import { durationLabel } from "./cards/AgendaCard";
import { type DraggedId, QUICK_ITEM } from "./agendaDrag";
import { sure } from "@/lib/sure";

type Change =
  | { id: SelectedId; start?: number; end: number }
  | { id?: DraggedId; day: string; minute: number; parentId?: VisitId };

function carriedConflicts(planned: AgendaItem[], carried: ReadonlySet<string>) {
  const others = new Set<string>(
    planned
      .filter(isTimed)
      .filter((row) => carried.has(row.id))
      .flatMap((row) => row.conflictIds.filter((id) => !carried.has(id))),
  );
  return planned.filter((row) => others.has(row.id)).map(itemTitle);
}

export function placementPreview(trip: Trip, items: AgendaItem[], change: Change, travelerId?: TravelerId) {
  const { id } = change;
  const source = items.find((item) => item.id === id);
  const separatePlansBefore = trip.separatePlans.find((row) => row.id === id);
  try {
    let next = trip;
    let target: string | undefined = id;
    if ("end" in change) {
      const edge = change.start === undefined ? "end" : "start";
      const time = minuteTime(sure(change[edge]));
      if (separatePlansBefore) next = resizeSeparatePlans(trip, separatePlansBefore.id, time, edge);
      else if (edge === "start") next = startItem(trip, sure(source).id, time);
      else if (source && source.kind !== "leg") next = applyItem(trip, { ...source, endTime: time });
    } else if (id === QUICK_ITEM) {
      const item = quickItem(change.day, minuteTime(change.minute), "Quick item", change.parentId);
      next = applyItem(trip, item, travelerId);
      target = next.visits.at(-1)?.id;
    } else if (separatePlansBefore) {
      next = moveSeparatePlans(
        trip,
        separatePlansBefore.id,
        dateOf(change.day),
        minuteTime(change.minute),
        zoneOf(change.day),
      );
    } else if (id) {
      next = moveItem(trip, asId(id), {
        date: dateOf(change.day),
        zone: zoneOf(change.day),
        time: minuteTime(change.minute),
        parentId: change.parentId,
        travelerId,
      });
      if (!source) target = next.visits.at(-1)?.id;
    }
    if (next !== trip) validateTrip(next);
    const separatePlans = next.separatePlans.find((row) => row.id === target);
    const plans = timedPlans(next);
    const plan = plans.find((row) => row.id === target);
    const range =
      (separatePlans ?? plan)?.time ??
      ("minute" in change &&
        makeRange(
          dateOf(change.day),
          minuteTime(change.minute),
          null,
          zoneForClock(
            travelClock(trip, travelerId),
            dateOf(change.day),
            minuteTime(change.minute),
            zoneOf(change.day),
          ),
        ));
    if (!range) return;
    const { time, endTime } = clockFields(range);
    const start = timeMinutes(time);
    const end = timeMinutes(endTime);
    const planned = next === trip ? items : agendaItems(next);
    const onto = planned.filter(isTimed).find((row) => row.id === target);
    const carried = separatePlans && next !== trip ? visitsInSeparatePlans(next, separatePlans) : [];
    const conflicts = separatePlans
      ? carriedConflicts(planned, new Set(carried.map((row) => row.id)))
      : plans.flatMap((row) => {
          if (onto ? !onto.conflictIds.includes(row.id) : !timeOverlaps(range, row.time)) return [];
          const other = planned.find((item) => item.id === row.id);
          if (!other) return [];
          const minutes =
            (Math.min(Date.parse(row.time.end.instant), Date.parse(range.end.instant)) -
              Math.max(Date.parse(row.time.start.instant), Date.parse(range.start.instant))) /
            60000;
          return [itemTitle(other) + " · " + durationLabel(Math.round(minutes))];
        });
    const booked =
      onto?.booked ||
      carried.some((row) => row.bookings.length) ||
      (!!plan && plans.some((row) => row.parentId === plan.id && row.bookings.length));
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
