import {
  calendarDays,
  clockFields,
  type ItemDraft,
  type TimeRange,
  travelClock,
  type Trip,
  zoneToKeep,
} from "../model";
import { moveAlong } from "./clocks";
import { canUnplanVisit, rememberConfirmation } from "./records";

export function moveInside(t: Trip, id: string, before: TimeRange, after: TimeRange) {
  if (before.start.instant === after.start.instant) return;
  const clock = travelClock(t);
  for (const v of t.visits) {
    if (v.parentId !== id) continue;
    rememberConfirmation(v);
    v.time = moveAlong(v.time, { before, after, clock });
  }
}

export function emptyParent(t: Trip, id: string, time: TimeRange, inside: ItemDraft["inside"] = "keep") {
  const { date } = clockFields(time);
  const zone = zoneToKeep(calendarDays(travelClock(t), t), date, time.start.zone);
  const quick = new Set(t.activities.filter((a) => a.itineraryOnly).map((a) => a.id));
  t.dayIdeas = t.dayIdeas.filter((i) => {
    if (i.placement.kind !== "parent" || i.placement.parentId !== id) return true;
    i.placement = { kind: "day", date, zone };
    return inside === "keep" || quick.has(i.activityId);
  });
  t.visits = t.visits.filter((v) => {
    if (v.parentId !== id) return true;
    delete v.parentId;
    return inside === "keep" || !canUnplanVisit(t, v);
  });
}
