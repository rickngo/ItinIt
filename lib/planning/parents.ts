import {
  agendaItems,
  calendarDays,
  clockFields,
  isPlacedActivity,
  type ItemDraft,
  type PlacedActivity,
  type TimeRange,
  travelClock,
  type Trip,
  zoneToKeep,
} from "../model";
import { moveAlong } from "./clocks";
import { rememberConfirmation } from "./records";

export function moveInside(t: Trip, id: string, before: TimeRange, after: TimeRange) {
  if (before.start.instant === after.start.instant) return;
  const clock = travelClock(t);
  for (const v of t.visits) {
    if (v.parentId !== id) continue;
    rememberConfirmation(v);
    v.time = moveAlong(v.time, { before, after, clock });
  }
}

export const canUnplan = (item: PlacedActivity) =>
  !item.booked && !item.itineraryOnly && !(item.kind === "visit" && item.options);

export function emptyParent(t: Trip, id: string, time: TimeRange, inside: ItemDraft["inside"] = "keep") {
  const { date } = clockFields(time);
  const zone = zoneToKeep(calendarDays(travelClock(t), t), date, time.start.zone);
  const unplanned = new Set(
    inside === "keep"
      ? []
      : agendaItems(t)
          .filter(isPlacedActivity)
          .filter((item) => item.parentId === id && canUnplan(item))
          .map((item) => item.id),
  );
  t.dayIdeas = t.dayIdeas.filter((i) => {
    if (i.placement.kind !== "parent" || i.placement.parentId !== id) return true;
    i.placement = { kind: "day", date, zone };
    return !unplanned.has(i.id);
  });
  t.visits = t.visits.filter((v) => {
    if (v.parentId !== id) return true;
    delete v.parentId;
    return !unplanned.has(v.id);
  });
}
