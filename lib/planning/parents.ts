import {
  agendaItems,
  clockFields,
  isPlacedActivity,
  type ItemDraft,
  type PlacedActivity,
  shiftRange,
  type TimeRange,
  travelClock,
  type Trip,
  zoneAtInstant,
} from "../model";
import { rememberConfirmation } from "./records";

export function moveInside(t: Trip, id: string, before: TimeRange, after: TimeRange) {
  const delta = Date.parse(after.start.instant) - Date.parse(before.start.instant);
  const clock = travelClock(t);
  for (const v of t.visits) {
    if (v.parentId !== id || !delta) continue;
    rememberConfirmation(v);
    const shifted = shiftRange(v.time, delta);
    const zone = zoneAtInstant(clock, shifted.start.instant);
    if (zone !== shifted.start.zone) delete shifted.displayDay;
    shifted.start.zone = zone;
    if (!v.route) shifted.end.zone = zone;
    v.time = shifted;
  }
}

/** Whether something inside a parent activity can go back to being unplanned. Bookings, options and quick items would be lost. */
export const canUnplan = (item: PlacedActivity) =>
  !item.booked && !item.itineraryOnly && !(item.kind === "visit" && item.options);

export function emptyParent(t: Trip, id: string, time: TimeRange, inside: ItemDraft["inside"] = "keep") {
  const { date } = clockFields(time);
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
    i.placement = { kind: "day", date };
    return !unplanned.has(i.id);
  });
  t.visits = t.visits.filter((v) => {
    if (v.parentId !== id) return true;
    delete v.parentId;
    return !unplanned.has(v.id);
  });
}
